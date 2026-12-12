// Smart image generation router over fal.ai. workerd-safe: fetch only.
import type { Env } from "../env";
import { falRun, falUpload } from "./fal";
import { ROUTES, endpointFor, PX, type Aspect, type Job } from "./router";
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

/** Workers AI on this Cloudflare account: FLUX.1 schnell, then Leonardo Lucid Origin. */
export async function viaWorkersAI(env: Env, prompt: string, aspect: Aspect): Promise<GenResult | null> {
  if (!env.AI) return null;
  const { width, height } = PX[aspect];
  for (const [model, extra] of [["@cf/leonardo/lucid-origin", { width, height, steps: 30, guidance: 4.5 }], ["@cf/black-forest-labs/flux-1-schnell", { steps: 8 }]] as const) {
    try {
      const out: any = await env.AI.run(model, { prompt: prompt.slice(0, 2000), ...extra });
      const b64 = out?.image ?? out?.result?.image;
      if (!b64) throw new Error("no image");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const sz = pngSize(bytes);
      return { url: "", bytes, model, w: sz?.w ?? width, h: sz?.h ?? height };
    } catch (e) {
      console.warn(`[gen] ${model} failed: ${String((e as Error).message ?? e)}`);
    }
  }
  return null;
}

/** FLUX on our own Modal endpoint (modal/images.py). Text-to-image only; null if not configured or it fails. */
async function viaModal(env: Env, prompt: string, aspect: Aspect): Promise<GenResult | null> {
  if (!env.MODAL_IMAGE_URL || !env.MODAL_IMAGE_KEY) return null;
  try {
    const { width, height } = PX[aspect];
    const r = await fetch(env.MODAL_IMAGE_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: env.MODAL_IMAGE_KEY, prompt, width, height }), signal: AbortSignal.timeout(240_000) });
    if (!r.ok) throw new Error(`modal ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    const sz = pngSize(bytes);
    return { url: "", bytes, model: "modal/flux", w: sz?.w ?? width, h: sz?.h ?? height };
  } catch (e) {
    console.warn(`[gen] modal failed: ${String((e as Error).message ?? e)}`);
    return null;
  }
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
  // fal is out (credits, outage): fall back to our own FLUX on Modal
  if (job !== "symbol" && job !== "icon") {
    const m = (await viaWorkersAI(env, prompt, aspect)) ?? (await viaModal(env, prompt, aspect));
    if (m) return m;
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

/** Place the brand's real logo (PNG url) onto a believable object via image-edit models. null on failure. */
export async function mockup(env: Env, scene: string, logoPngUrl: string, aspect: Aspect): Promise<GenResult | null> {
  const prompt = `Photograph of ${scene}. Print the exact logo from the reference image on it, flat and undistorted, in its own colours; do not redraw or change the logo; no other text.`;
  const attempts: { endpoint: string; input: Record<string, unknown>; timeoutMs: number }[] = [
    { endpoint: "google/nano-banana-3/edit", timeoutMs: 170_000, input: { prompt, image_urls: [logoPngUrl], aspect_ratio: aspect, resolution: "1K", thinking_level: "minimal", num_images: 1, output_format: "png" } },
    { endpoint: "openai/gpt-image-2/edit", timeoutMs: 150_000, input: { prompt, image_urls: [logoPngUrl], image_size: PX[aspect], quality: "medium", num_images: 1, output_format: "png" } },
  ];
  for (const a of attempts) {
    try {
      const out = await falRun<FalImg>(env.FAL_KEY, a.endpoint, a.input, { timeoutMs: a.timeoutMs });
      const im = out.images?.[0];
      if (!im?.url) throw new Error("no image returned (filtered?)");
      const bytes = await download(im.url);
      const sz = pngSize(bytes);
      return { url: im.url, bytes, model: a.endpoint, w: im.width ?? sz?.w ?? 0, h: im.height ?? sz?.h ?? 0 };
    } catch (e) {
      console.warn(`[gen] mockup ${a.endpoint} failed: ${String((e as Error).message ?? e)}`);
    }
  }
  return null;
}
