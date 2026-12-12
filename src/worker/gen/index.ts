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

export async function symbolCandidates(
  env: Env,
  prompts: string[],
): Promise<{ prompt: string; png: Uint8Array; svg: string | null; model: string }[]> {
  const out = await Promise.all(
    prompts.map(async (prompt) => {
      const [g] = await generate(env, "symbol", prompt, { aspect: "1:1", n: 1 });
      if (!g) return null;
      const svg = await vectorizeLogo(env, g.bytes);
      return { prompt, png: g.bytes, svg, model: g.model };
    }),
  );
  return out.filter((x): x is NonNullable<typeof x> => !!x);
}
