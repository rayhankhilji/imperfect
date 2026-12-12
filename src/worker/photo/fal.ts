// fal.ai text-to-image over plain REST (queue API). workerd-safe: fetch only.

// FLUX.2 [pro]: Black Forest Labs' current flagship photoreal model on fal. Zero-config
// (no steps/guidance knobs), jpeg/png output, custom width/height. Input schema (fal docs):
// prompt, image_size (enum | {width,height}), seed, safety_tolerance ("1".."5"),
// enable_safety_checker, output_format ("jpeg"|"png"), sync_mode. Output: {images:[{url,width,height}], seed}.
export const FAL_MODEL = "fal-ai/flux-2-pro";

export type Aspect = "16:9" | "4:3" | "3:4" | "1:1";
export interface FalImage { prompt: string; url: string; width: number; height: number }

const SIZES: Record<Aspect, { width: number; height: number }> = {
  "16:9": { width: 1600, height: 896 }, // multiples of 16
  "4:3": { width: 1472, height: 1104 },
  "3:4": { width: 1104, height: 1472 },
  "1:1": { width: 1280, height: 1280 },
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); rej(new Error("aborted")); }, { once: true });
  });

async function one(prompt: string, key: string, aspect: Aspect, signal?: AbortSignal): Promise<FalImage> {
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
  const sub = await fetch(`https://queue.fal.run/${FAL_MODEL}`, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      prompt,
      image_size: SIZES[aspect],
      output_format: "jpeg",
      safety_tolerance: "3",
      enable_safety_checker: true,
    }),
  });
  if (!sub.ok) throw new Error(`fal submit ${sub.status}: ${(await sub.text()).slice(0, 200)}`);
  const job = (await sub.json()) as { request_id: string; status_url?: string; response_url?: string };
  const base = `https://queue.fal.run/${FAL_MODEL}/requests/${job.request_id}`;
  const statusUrl = job.status_url ?? `${base}/status`;
  const responseUrl = job.response_url ?? base;

  const deadline = Date.now() + 90_000;
  let delay = 600;
  for (;;) {
    if (Date.now() > deadline) throw new Error("fal timeout");
    const st = await fetch(statusUrl, { headers: { Authorization: `Key ${key}` }, signal });
    if (!st.ok) throw new Error(`fal status ${st.status}`);
    const s = (await st.json()) as { status: string };
    if (s.status === "COMPLETED") break;
    if (s.status !== "IN_QUEUE" && s.status !== "IN_PROGRESS") throw new Error(`fal status ${s.status}`);
    await sleep(delay, signal);
    delay = Math.min(delay * 1.3, 2000);
  }
  const res = await fetch(responseUrl, { headers: { Authorization: `Key ${key}` }, signal });
  if (!res.ok) throw new Error(`fal result ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = (await res.json()) as { images?: { url: string; width?: number; height?: number }[] };
  const im = out.images?.[0];
  if (!im?.url) throw new Error("fal: no image (maybe filtered)");
  return { prompt, url: im.url, width: im.width ?? SIZES[aspect].width, height: im.height ?? SIZES[aspect].height };
}

export async function generateImages(
  prompts: string[],
  opts: { key: string; aspect: Aspect; signal?: AbortSignal },
): Promise<FalImage[]> {
  const settled = await Promise.allSettled(prompts.map((p) => one(p, opts.key, opts.aspect, opts.signal)));
  const ok: FalImage[] = [];
  for (const r of settled) {
    if (r.status === "fulfilled") ok.push(r.value);
    else console.warn("[fal] prompt failed:", String(r.reason));
  }
  return ok;
}
