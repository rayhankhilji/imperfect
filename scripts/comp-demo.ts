// Visual test for the compositor: npx tsx scripts/comp-demo.ts [outDir]
import fs from "node:fs";
import { renderComp } from "../src/worker/compose";
import type { Comp, CompAssets } from "../src/shared/studio";

const out = process.argv[2] ?? "/tmp/claude-0/s/657422640221/scratchpad/comp";
fs.mkdirSync(out, { recursive: true });
const PH = "/tmp/claude-0/s/657422640221/scratchpad/kit/ph";

const fetchAsset = async (p: string) => { const b = fs.readFileSync("public" + p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

// test brand "Afront": a rounded arch-A symbol (one path, currentColor)
const symbolSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor"><path fill-rule="evenodd" d="M50 4C58 4 63 8 67 16L94 74C98 83 92 94 82 94L70 94C64 94 60 91 57 85L50 70L43 85C40 91 36 94 30 94L18 94C8 94 2 83 6 74L33 16C37 8 42 4 50 4ZM50 36L40 58L60 58Z"/></svg>`;
const _oldWm = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80" fill="currentColor"><path d="M0 80L28 0L44 0L72 80L56 80L50 62L22 62L16 80ZM26 50L46 50L36 20ZM84 80L84 24L98 24L98 34C102 27 109 22 118 22L118 38C108 38 98 42 98 56L98 80ZM130 52C130 34 142 22 160 22C178 22 190 34 190 52C190 70 178 82 160 82C142 82 130 70 130 52ZM146 52C146 62 151 68 160 68C169 68 174 62 174 52C174 42 169 36 160 36C151 36 146 42 146 52ZM204 80L204 24L218 24L218 32C222 26 229 22 238 22C252 22 260 31 260 46L260 80L246 80L246 48C246 41 242 37 235 37C226 37 218 42 218 56L218 80Z"/></svg>`;

import opentype from "opentype.js";
import { wordmarkSvg as wm } from "../src/worker/render/text";
const fb = fs.readFileSync("public/fonts/bricolage-grotesque-700.ttf");
const wordmarkSvg = wm(opentype.parse(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength)), "Afront", { tracking: -0.02, padding: 0 }).svg;
const assets: CompAssets = {
  images: {
    alps: new Uint8Array(fs.readFileSync(`${PH}/Fronalpstock_big.jpg`)),
    falls: new Uint8Array(fs.readFileSync(`${PH}/Hopetoun_falls.jpg`)),
  },
  logo: { symbolSvg, wordmarkSvg },
  fonts: { display: "bricolage-grotesque", text: "space-grotesk", mono: "space-mono", displayWeight: 700 },
};

const comps: Comp[] = [
  // 1. hero lockup over a duotone landscape
  {
    id: "c1", name: "Hero lockup", w: 1600, h: 1000, bg: "#0A1A3A", grain: 0.08,
    layers: [
      { kind: "image", src: "alps", x: 0, y: 0, w: 1600, h: 1000, focus: [0.5, 0.5], effect: { type: "duotone", colors: ["#0A1030", "#8FB8FF"] } },
      { kind: "rect", x: 0, y: 560, w: 1600, h: 440, fill: "#0A1030", opacity: 0.18 },
      { kind: "logo", variant: "lockup", x: 400, y: 380, w: 800, h: 190, color: "#FFFFFF" },
      { kind: "text", x: 400, y: 640, w: 800, h: 40, text: "THE SKY IS A WORKING SPACE", font: "text", weight: 500, size: 22, tracking: 0.32, color: "#FFFFFF", align: "center", opacity: 0.85 },
      { kind: "text", x: 56, y: 936, w: 500, h: 20, text: "Identity system 2026", font: "mono", size: 15, color: "#FFFFFF", opacity: 0.8 },
      { kind: "text", x: 1044, y: 936, w: 500, h: 20, text: "afront.com", font: "mono", size: 15, color: "#FFFFFF", align: "right", opacity: 0.8 },
    ],
  },
  // 2. fal-style vertical giant type poster
  {
    id: "c2", name: "Poster", w: 1080, h: 1350, bg: "#D7FF3A",
    layers: [
      { kind: "image", src: "falls", x: 380, y: 0, w: 700, h: 1350, focus: [0.5, 0.4], effect: { type: "dither", colors: ["#0B0B0B", "#D7FF3A"], scale: 3 } },
      { kind: "text", x: -430, y: 460, w: 1300, h: 400, text: "AFRONT", font: "anton", size: 400, color: "#0B0B0B", rotate: -90, bleed: true, tracking: -0.01, lineHeight: 1 },
      { kind: "shape", shape: "circle", x: 640, y: 120, w: 300, h: 300, fill: "#2B3CFF" },
      { kind: "shape", shape: "asterisk", x: 700, y: 180, w: 180, h: 180, fill: "#D7FF3A" },
      { kind: "text", x: 60, y: 60, w: 400, h: 40, text: "VOL. 03\nSKY / WORK", font: "mono", weight: 700, size: 22, color: "#0B0B0B", lineHeight: 1.3 },
      { kind: "logo", variant: "symbol", x: 60, y: 1190, w: 100, h: 100, color: "#0B0B0B" },
      { kind: "text", x: 640, y: 1210, w: 380, h: 60, text: "Build above\nthe weather.", font: "display", size: 40, color: "#0B0B0B", align: "right", lineHeight: 1.05, box: { fill: "#FFFFFF", pad: 10, radius: 0 } },
    ],
  },
  // 3. Figma-style collage: boxed words, shapes, cursors, selection frames
  {
    id: "c3", name: "Collage", w: 1600, h: 1000, bg: "#F2EFE9",
    layers: [
      { kind: "shape", shape: "arch", x: 90, y: 120, w: 420, h: 640, fill: "#7C5CFF" },
      { kind: "image", src: "falls", x: 530, y: 90, w: 520, h: 380, radius: 28, focus: [0.5, 0.35], effect: { type: "halftone", color: "#111111", bg: "#FF6B3D", cell: 9, angle: 25 } },
      { kind: "shape", shape: "semicircle", x: 1080, y: 90, w: 420, h: 210, fill: "#FFD23F" },
      { kind: "shape", shape: "star", x: 1190, y: 330, w: 180, h: 180, fill: "#111111" },
      { kind: "shape", shape: "pill", x: 530, y: 520, w: 420, h: 110, fill: "#111111" },
      { kind: "logo", variant: "symbol", x: 120, y: 160, w: 360, h: 330, color: "#FFFFFF" },
      { kind: "text", x: 110, y: 560, w: 700, h: 120, text: "Design at the", font: "display", size: 96, color: "#111111", box: { fill: "#FFFFFF", pad: 14, radius: 0 }, frame: "#0D99FF" },
      { kind: "text", x: 150, y: 710, w: 760, h: 120, text: "speed of sky", font: "display", size: 96, color: "#FFFFFF", box: { fill: "#FF3D8B", pad: 14, radius: 0 } },
      { kind: "text", x: 566, y: 553, w: 380, h: 40, text: "Always in beta", font: "text", weight: 600, size: 30, color: "#FFD23F" },
      { kind: "cursor", x: 960, y: 640, w: 26, h: 26, label: "Maya", color: "#0D99FF" },
      { kind: "cursor", x: 420, y: 820, w: 26, h: 26, label: "Jun", color: "#FF3D8B" },
      { kind: "cursor", x: 1280, y: 800, w: 26, h: 26, label: "Aroha", color: "#00B96B" },
      { kind: "shape", shape: "blob", x: 1060, y: 600, w: 440, h: 340, fill: "#00B96B" },
      { kind: "text", x: 1100, y: 700, w: 360, h: 140, text: "Hello,\nsky.", font: "display", size: 110, color: "#111111", lineHeight: 0.95 },
      { kind: "shape", shape: "ring", x: 700, y: 760, w: 150, h: 150, fill: "#7C5CFF" },
      { kind: "shape", shape: "hexagon", x: 880, y: 770, w: 130, h: 130, fill: "#0D99FF" },
    ],
  },
  // 4. dithered contact sheet + ascii + swatches + type specimen
  {
    id: "c4", name: "Contact sheet", w: 1600, h: 1000, bg: "#0B0B0B",
    layers: [
      { kind: "image", src: "alps", x: 40, y: 40, w: 520, h: 430, focus: [0.3, 0.5], effect: { type: "dither", colors: ["#0B0B0B", "#F4F1EA"], scale: 2 } },
      { kind: "image", src: "falls", x: 580, y: 40, w: 520, h: 430, focus: [0.5, 0.5], effect: { type: "dither", colors: ["#0B0B0B", "#3DFFB5"], scale: 3 } },
      { kind: "image", src: "alps", x: 1120, y: 40, w: 440, h: 430, focus: [0.7, 0.4], effect: { type: "threshold", colors: ["#FF3D3D", "#F4F1EA"], at: 0.5 } },
      { kind: "image", src: "falls", x: 40, y: 490, w: 520, h: 470, focus: [0.5, 0.5], effect: { type: "gradientMap", colors: ["#1B0B3A", "#FF3D8B", "#FFD23F"] } },
      { kind: "ascii", src: "alps", x: 580, y: 490, w: 520, h: 470, cols: 64, color: "#3DFFB5", bg: "#0F1A14" },
      { kind: "swatches", x: 1120, y: 490, w: 440, h: 220, colors: ["#0B0B0B", "#F4F1EA", "#3DFFB5", "#FF3D8B", "#FFD23F", "#2B3CFF"], direction: "grid", labels: true },
      { kind: "text", x: 1120, y: 740, w: 440, h: 100, text: "Aa Gg\nSky Work", font: "display", size: 74, color: "#F4F1EA", lineHeight: 0.95 },
      { kind: "text", x: 1120, y: 925, w: 440, h: 20, text: "BRICOLAGE GROTESQUE 700 / SPACE MONO", font: "mono", size: 13, color: "#9A978F", tracking: 0.05 },
      { kind: "pattern", tile: "symbol", x: 580, y: 490, w: 0, h: 0, color: "#3DFFB5", size: 24 },
    ],
  },
  // 5. social square: halftone image + bold colour block + symbol pattern
  {
    id: "c5", name: "Social square", w: 1080, h: 1080, bg: "#2B3CFF",
    layers: [
            { kind: "image", src: "alps", x: 0, y: 0, w: 1080, h: 640, focus: [0.62, 0.5], effect: { type: "halftone", color: "#0B0B0B", bg: "#FFD23F", cell: 12, angle: 45 } },
      { kind: "rect", x: 0, y: 640, w: 1080, h: 440, fill: "#2B3CFF" },
      { kind: "pattern", tile: "symbol", x: 560, y: 640, w: 520, h: 440, color: "#5566FF", size: 64, gap: 28 },
      { kind: "shape", shape: "quarter", x: 760, y: 440, w: 320, h: 320, fill: "#FF3D8B" },
      { kind: "logo", variant: "lockup", x: 70, y: 700, w: 400, h: 100, color: "#FFFFFF" },
      { kind: "text", x: 70, y: 850, w: 940, h: 200, text: "New heights,\nsame desk.", font: "display", size: 104, color: "#FFFFFF", lineHeight: 0.98, tracking: -0.02 },
      { kind: "text", x: 760, y: 70, w: 250, h: 30, text: "OUT NOW", font: "mono", weight: 700, size: 20, color: "#0B0B0B", box: { fill: "#FFFFFF", pad: 10, radius: 99 }, align: "center" },
    ],
  },
];

for (const c of comps) {
  const r = await renderComp(c, assets, fetchAsset);
  fs.writeFileSync(`${out}/${c.id}-${c.name.toLowerCase().replace(/\W+/g, "-")}.png`, r.png);
  fs.writeFileSync(`${out}/${c.id}.svg`, r.svg);
  console.log(c.id, c.name, `${r.ms}ms`, `svg ${(r.svg.length / 1024) | 0}KB`, r.warnings.length ? r.warnings : "");
}
