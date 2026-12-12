// Job -> ordered fal endpoints (primary + fallbacks) with per-model param mappers.
import type { GenImage } from "../../shared/studio";

export type Job = GenImage["job"];
export type Aspect = "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | "3:2" | "2:3";

export interface Route {
  /** t2i endpoint id; "/edit" is appended when refs are present. */
  endpoint: string;
  build(prompt: string, aspect: Aspect, refs: string[] | undefined): Record<string, unknown>;
  /** per-attempt timeout */
  timeoutMs: number;
}

// Pixel sizes (multiples of 16, 0.9-1.5MP) for models that take explicit width/height.
export const PX: Record<Aspect, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "4:3": { width: 1280, height: 960 },
  "3:4": { width: 960, height: 1280 },
  "16:9": { width: 1536, height: 864 },
  "9:16": { width: 864, height: 1536 },
  "3:2": { width: 1536, height: 1024 },
  "2:3": { width: 1024, height: 1536 },
};

const withRefs = (o: Record<string, unknown>, refs?: string[]) =>
  refs?.length ? { ...o, image_urls: refs } : o;

const nano = (resolution: "1K" | "2K", thinking: "minimal" | "medium" = "minimal", timeoutMs = 170_000): Route => ({
  endpoint: "google/nano-banana-3",
  timeoutMs,
  build: (prompt, aspect, refs) =>
    withRefs({ prompt, aspect_ratio: aspect, resolution, thinking_level: thinking, num_images: 1, output_format: "png" }, refs),
});

const gpt = (quality: "low" | "medium" | "high", timeoutMs = 150_000): Route => ({
  endpoint: "openai/gpt-image-2",
  timeoutMs,
  build: (prompt, aspect, refs) =>
    withRefs({ prompt, image_size: PX[aspect], quality, num_images: 1, output_format: "png" }, refs),
});

const seedream = (): Route => ({
  endpoint: "bytedance/seedream/v5.5/text-to-image",
  timeoutMs: 120_000,
  build: (prompt, aspect, refs) =>
    withRefs({ prompt, image_size: PX[aspect], num_images: 1, output_format: "png" }, refs),
});

const flux = (): Route => ({
  endpoint: "fal-ai/flux-2-pro",
  timeoutMs: 100_000,
  build: (prompt, aspect, refs) =>
    withRefs({ prompt, image_size: PX[aspect], output_format: "png", safety_tolerance: "3", enable_safety_checker: true }, refs),
});

// FLUX.2 dev: the stylised hero art. Takes a structured JSON prompt with exact hex colours.
const flux2dev = (): Route => ({
  endpoint: "fal-ai/flux-2",
  timeoutMs: 120_000,
  build: (prompt, aspect, refs) =>
    withRefs({ prompt, image_size: PX[aspect], num_inference_steps: 36, guidance_scale: 3, output_format: "png", enable_safety_checker: true }, refs),
});

export const ROUTES: Record<Job, Route[]> = {
  hero: [flux2dev(), nano("2K"), gpt("high"), seedream()],
  texture: [nano("1K"), gpt("medium"), seedream()],
  abstract: [nano("1K"), gpt("medium"), seedream()],
  lifestyle: [nano("1K"), flux(), gpt("medium")],
  product: [nano("1K"), flux(), gpt("medium")],
  landscape: [nano("2K"), flux(), gpt("medium")],
  symbol: [gpt("medium", 120_000), nano("1K", "minimal", 120_000), seedream()],
  icon: [gpt("medium", 120_000), nano("1K", "minimal", 120_000), seedream()],
};

/** Endpoint actually called: the t2i id, or its /edit sibling when refs are supplied. */
export function endpointFor(r: Route, hasRefs: boolean): string {
  if (!hasRefs) return r.endpoint;
  return r.endpoint.endsWith("/text-to-image") ? r.endpoint.replace(/\/text-to-image$/, "/edit") : `${r.endpoint}/edit`;
}

/** How to write prompts for the primary model of each job. */
const NANO = [
  "Model: nano-banana-3. Write 1-3 natural-language paragraphs, like a photo brief: subject, setting, light, lens/film feel, colour palette in words (and hex if you have it).",
  "Describe the scene positively; a single closing sentence like \"No text, no logos, no watermark\" is honoured.",
  "Strong at photoreal light, depth and layered compositions; ask for \"shot on medium format, fine grain\" for tactile realism.",
  "Weak at: exact flat colour fills, perfectly symmetrical geometry, and long text; keep any lettering to one quoted word or omit it.",
  "For edits (refs), say what stays (\"same composition, same subject\") before what changes (\"dusk light, warmer\").",
];
const GPT = [
  "Model: gpt-image-2. Very literal: write a plain-language spec in short declarative sentences, one idea each.",
  "Flat colour works: say \"solid flat #1E60FE fill, no gradient, no shadow, no texture\" and \"plain pure white background (#FFFFFF)\".",
  "Honours negatives (\"no text, no letters, no outline, no extra elements\"); state them as a final list.",
  "Strong at crisp geometry, layouts, centred single objects and correct quoted text; keep a symbol bold with generous margin (about 20% around).",
  "Weak at: loose painterly atmosphere (looks tidy/CG) and very busy scenes. Do not use tag soup.",
];
export const PROMPT_GUIDE: Record<Job, string> = {
  hero: NANO.join("\n") + "\nFor a hero behind a logo: leave calm negative space on one side or centre, low contrast detail, no focal object competing with the mark.",
  texture: NANO.join("\n") + "\nFor textures: say \"seamless-feeling, edge-to-edge, flat top-down macro, no horizon, no vignette\" and name the material precisely.",
  abstract: NANO.join("\n") + "\nFor abstract art: name 2-3 shapes/forms, the gradient direction, and the finish (matte paper, frosted glass, grain).",
  lifestyle: NANO.join("\n") + "\nFor lifestyle: name the person/situation, lens (35mm, f/2), natural light direction, candid framing; avoid brand text on clothing.",
  product: NANO.join("\n") + "\nFor product: one object, studio or in-situ surface named, soft key light direction, shadow type, 3/4 angle; \"no label text\" unless you want it.",
  landscape: NANO.join("\n") + "\nFor landscape: time of day, weather, foreground/midground/background layers, lens and colour grade.",
  symbol: GPT.join("\n") + "\nFor logo symbols: \"A bold flat vector-style logo symbol of <idea>, single solid colour <hex>, perfectly centred on a plain white background, simple geometric shapes, no gradient, no shadow, no text.\" Ask for ONE symbol, not a sheet.",
  icon: GPT.join("\n") + "\nFor icons: \"single flat icon of <thing>, uniform stroke/fill weight, one colour <hex>, centred on pure white, no text\"; reuse the same style sentence for every icon in a set.",
};
