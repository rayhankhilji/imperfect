// Smart image generation router over fal.ai. workerd-safe: fetch only.
import type { Env } from "../env";
import { falRun, falUpload } from "./fal";
import { ROUTES, endpointFor, type Aspect, type Job } from "./router";
import { normalizeLogoSvg } from "./svg";

export { normalizeLogoSvg } from "./svg";
export { ROUTES, PROMPT_GUIDE } from "./router";
export type { Aspect, Job } from "./router";

export interface GenResult { url: string; bytes: Uint8Array; model: string; w: number; h: number }

interface FalImg { images?: { url: string; width?: number; height?: number }[] }

async function download(url: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}: ${url.slice(0, 80)}`);
  return new Uint8Array(await r.arrayBuffer());
}

function pngSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b.length > 24) {
    const v = new DataView(b.buffer, b.byteOffset);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  return null;
}

async function one(env: Env, job: Job, prompt: string, aspect: Aspect, refs?: string[]): Promise<GenResult | null> {
  const hasRefs = !!refs?.length;
  const errs: string[] = [];
  for (const route of ROUTES[job]) {
    const endpoint = endpointFor(route, hasRefs);
    try {
      const out = await falRun<FalImg>(env.FAL_KEY, endpoint, route.build(prompt, aspect, refs), { timeoutMs: route.timeoutMs });
      const im = out.images?.[0];
      if (!im?.url) throw new Error("no image returned (filtered?)");
      const bytes = await download(im.url);
      const sz = pngSize(bytes);
      return { url: im.url, bytes, model: endpoint, w: im.width ?? sz?.w ?? 0, h: im.height ?? sz?.h ?? 0 };
    } catch (e) {
      errs.push(String((e as Error).message ?? e));
      console.warn(`[gen] ${endpoint} failed: ${errs[errs.length - 1]}`);
    }
  }
  console.warn(`[gen] all models failed for job ${job}: ${errs.join(" | ")}`);
  return null;
}

/** Generate up to n (<=4) images in parallel; each falls back independently. Never throws. */
export async function generate(
  env: Env,
  job: Job,
  prompt: string,
  opts: { aspect: Aspect; refs?: string[]; n?: number },
): Promise<GenResult[]> {
  const n = Math.max(1, Math.min(4, opts.n ?? 1));
  const res = await Promise.all(
    Array.from({ length: n }, () => one(env, job, prompt, opts.aspect, opts.refs).catch(() => null)),
  );
  return res.filter((r): r is GenResult => !!r);
}

function toDataUri(bytes: Uint8Array, mime = "image/png"): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
}

/** Raster -> clean 240x240 currentColor SVG via recraft/vectorize. null on failure. */
export async function vectorizeLogo(env: Env, image: Uint8Array | string): Promise<string | null> {
  try {
    let url: string;
    if (typeof image === "string") url = image;
    else {
      const mime = image[0] === 0xff ? "image/jpeg" : "image/png";
      url = await falUpload(env.FAL_KEY, image, mime).catch(() => toDataUri(image, mime));
    }
    const out = await falRun<{ image?: { url: string } }>(env.FAL_KEY, "fal-ai/recraft/vectorize", { image_url: url }, { timeoutMs: 90_000 });
    if (!out.image?.url) throw new Error("no svg returned");
    const r = await fetch(out.image.url);
    if (!r.ok) throw new Error(`svg download ${r.status}`);
    return normalizeLogoSvg(await r.text());
  } catch (e) {
    console.warn(`[gen] vectorizeLogo failed: ${(e as Error).message}`);
    return null;
  }
}

/** Text -> native SVG symbol via recraft v4.1 (one solid colour on white), normalised to a 240 currentColor viewBox. */
async function vectorSymbol(env: Env, prompt: string): Promise<string | null> {
  try {
    const out = await falRun<{ images?: { url: string }[] }>(
      env.FAL_KEY,
      "fal-ai/recraft/v4.1/text-to-vector",
      { prompt, image_size: "square_hd", colors: [{ r: 20, g: 20, b: 20 }], background_color: { r: 255, g: 255, b: 255 } },
      { timeoutMs: 120_000 },
    );
    const u = out.images?.[0]?.url;
    if (!u) return null;
    const r = await fetch(u);
    return r.ok ? normalizeLogoSvg(await r.text()) : null;
  } catch (e) {
    console.warn(`[gen] vectorSymbol failed: ${(e as Error).message}`);
    return null;
  }
}

/** One result per prompt, same order (null when both routes fail): vector first, raster+vectorise as the fallback. */
export async function symbolCandidates(env: Env, prompts: string[]): Promise<{ prompt: string; svg: string | null; model: string }[]> {
  return Promise.all(
    prompts.map(async (prompt) => {
      const svg = await vectorSymbol(env, prompt);
      if (svg) return { prompt, svg, model: "recraft-v4.1-vector" };
      const [g] = await generate(env, "symbol", `${prompt} Flat solid black shape on a pure white background, centred, no text.`, { aspect: "1:1", n: 1 }).catch(() => []);
      return { prompt, svg: g ? await vectorizeLogo(env, g.bytes) : null, model: g?.model ?? "none" };
    }),
  );
}
