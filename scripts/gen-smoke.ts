// npx tsx scripts/gen-smoke.ts  (needs FAL_KEY in .dev.vars or env). Spends ~5 images.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { generate, vectorizeLogo } from "../src/worker/gen/index";
import { sanitizeSvg } from "../src/worker/render/sanitize";
import { rasterize } from "../src/worker/render/raster";

const OUT = "/tmp/claude-0/s/657422640221/scratchpad/gen";
mkdirSync(OUT, { recursive: true });
let key = process.env.FAL_KEY;
if (!key) { try { key = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^FAL_KEY=(.*)$/m)?.[1]?.replace(/^["']|["']$/g, ""); } catch {} }
if (!key) { console.log("no FAL_KEY"); process.exit(0); }
const env = { FAL_KEY: key } as any;
const T = (l: string, t: number) => console.log(`[time] ${l}: ${((Date.now() - t) / 1000).toFixed(1)}s`);
const only = process.argv[2];

let t = Date.now();
if (!only || only === "hero") {
  const [hero] = await generate(env, "hero", "A calm abstract landscape of soft alpine ridgelines fading into pale blue mist at dawn, shot on medium format film, fine grain, generous calm negative space in the centre. No text, no logos.", { aspect: "16:9" });
  T("hero", t);
  if (hero) { writeFileSync(`${OUT}/hero.png`, hero.bytes); console.log("hero", hero.model, hero.w, hero.h); } else console.log("hero FAILED");
}

t = Date.now();
const [sym] = await generate(env, "symbol", "A bold flat vector-style logo symbol of a rounded letter A formed from one continuous ribbon, single solid colour #1E60FE, perfectly centred on a plain pure white background, simple geometric shapes, no gradient, no shadow, no text.", { aspect: "1:1" });
T("symbol", t);
if (!sym) { console.log("symbol FAILED"); process.exit(1); }
writeFileSync(`${OUT}/symbol.png`, sym.bytes); console.log("symbol", sym.model, sym.w, sym.h);

t = Date.now();
const svg = await vectorizeLogo(env, sym.bytes);
T("vectorize(upload bytes)", t);
if (!svg) console.log("vectorize FAILED"); else {
  writeFileSync(`${OUT}/symbol.svg`, svg);
  const clean = sanitizeSvg(svg);
  console.log("svg bytes", svg.length, "survives sanitize:", clean.includes("<path") && clean.length > svg.length * 0.8, "paths:", (svg.match(/<path/g) || []).length);
  const colored = svg.replace(/currentColor/g, "#1E60FE");
  writeFileSync(`${OUT}/symbol-norm.png`, await rasterize(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#fff"/><rect x="24" y="24" width="192" height="192" fill="none" stroke="#f0a" stroke-width=".5"/>${colored.replace(/<svg[^>]*>|<\/svg>/g, "")}</svg>`, { width: 600 }));
}

// (c) /edit with refs: data URI first, then uploaded URL
const b64 = Buffer.from(sym.bytes).toString("base64");
t = Date.now();
const [e1] = await generate(env, "symbol", "Same image, but recolour the symbol warm orange #FF7A1A. Keep composition identical.", { aspect: "1:1", refs: [`data:image/png;base64,${b64}`] });
T("edit(data URI)", t);
console.log("edit data-URI:", e1 ? `OK ${e1.model}` : "FAILED (see warnings)");
if (e1) writeFileSync(`${OUT}/edit-datauri.png`, e1.bytes);
if (!e1) {
  const { falUpload } = await import("../src/worker/gen/fal");
  const url = await falUpload(key, sym.bytes);
  t = Date.now();
  const [e2] = await generate(env, "symbol", "Same image, but recolour the symbol warm orange #FF7A1A. Keep composition identical.", { aspect: "1:1", refs: [url] });
  T("edit(uploaded URL)", t);
  console.log("edit uploaded-URL:", e2 ? `OK ${e2.model}` : "FAILED");
  if (e2) writeFileSync(`${OUT}/edit-url.png`, e2.bytes);
}
