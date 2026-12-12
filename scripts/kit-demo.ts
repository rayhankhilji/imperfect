// Local visual test: npx tsx scripts/kit-demo.ts [a|b] [outDir]
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import jpeg from "jpeg-js";
import UPNG from "upng-js";
import { Resvg } from "@cf-wasm/resvg/node";
import { produceKit } from "../src/worker/kit/produce";
import type { KitInput, T, TextFn } from "../src/worker/kit/types";

const variant = process.argv[2] ?? "a";
const out = process.argv[3] ?? `/tmp/claude-0/s/657422640221/scratchpad/kit/out-${variant}`;
fs.mkdirSync(out, { recursive: true });
const PH = "/tmp/claude-0/s/657422640221/scratchpad/kit/ph";

function font(id: string, weight: number) {
  const b = fs.readFileSync(`public/fonts/${id}-${weight}.ttf`);
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
function textFn(fnt: any, tracking: number): TextFn {
  return (text, size, o) => {
    const t = o?.tracking ?? tracking;
    const upm = fnt.unitsPerEm;
    let x = 0, d = "";
    const gl = Array.from(text).map((ch) => fnt.charToGlyph(ch));
    gl.forEach((g: any, i: number) => {
      d += g.getPath(x, 0, size).toPathData(2);
      let adv = (g.advanceWidth / upm) * size + t * size;
      if (gl[i + 1]) adv += (fnt.getKerningValue(g, gl[i + 1]) / upm) * size;
      x += adv;
    });
    const width = x - t * size;
    const os2 = fnt.tables.os2;
    return {
      d,
      width,
      ascent: (fnt.ascender / upm) * size,
      descent: (-fnt.descender / upm) * size,
      capHeight: ((os2.sCapHeight ?? fnt.ascender * 0.7) / upm) * size,
      xHeight: ((os2.sxHeight ?? fnt.ascender * 0.5) / upm) * size,
    };
  };
}

// ---- sample mark: isometric hexagon from 4 parallel bands
type Pt = [number, number];
function clip(poly: Pt[], n: Pt, c: number, keepLess: boolean): Pt[] {
  const out: Pt[] = [];
  const side = (p: Pt) => (keepLess ? n[0] * p[0] + n[1] * p[1] - c : c - (n[0] * p[0] + n[1] * p[1]));
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const sa = side(a), sb = side(b);
    if (sa <= 0) out.push(a);
    if (sa * sb < 0) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function hexMark(bands: number, fill: number) {
  const R = 104, cx = 120, cy = 120;
  const hex: Pt[] = [0, 1, 2, 3, 4, 5].map((i) => { const a = ((90 + 60 * i) * Math.PI) / 180; return [cx + R * Math.cos(a), cy - R * Math.sin(a)] as Pt; });
  const n: Pt = [Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)];
  const proj = hex.map((p) => n[0] * p[0] + n[1] * p[1]);
  const lo = Math.min(...proj), hi = Math.max(...proj), step = (hi - lo) / bands;
  let d = "";
  for (let i = 0; i < bands; i++) {
    const a = lo + i * step, b = a + step * fill;
    let poly = clip(hex, n, b, true); poly = clip(poly, n, a, false);
    if (poly.length > 2) d += "M" + poly.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + "Z";
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><path d="${d}" fill="currentColor"/></svg>`;
}
function gridSvg() {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="0.6">`;
  for (let o = -240; o <= 480; o += 12) {
    s += `<line x1="0" y1="${o}" x2="240" y2="${o - 138.56}"/><line x1="0" y1="${o - 240 + 138.56 + 0}" x2="240" y2="${o - 240 + 138.56 + 138.56}"/>`;
  }
  for (let x = 0; x <= 240; x += 12) s += `<line x1="${x}" y1="0" x2="${x}" y2="240"/>`;
  s += `<rect x="0.3" y="0.3" width="239.4" height="239.4"/><line x1="120" y1="0" x2="120" y2="240"/><line x1="0" y1="120" x2="240" y2="120"/></svg>`;
  return s;
}

// ---- photos
function dataUrl(mime: string, b: Uint8Array) { return `data:${mime};base64,${Buffer.from(b).toString("base64")}`; }
function makePhoto(file: string) {
  const src = jpeg.decode(fs.readFileSync(path.join(PH, file)), { useTArray: true });
  const W = 1400, H = Math.round((src.height * W) / src.width);
  const rgba = Buffer.alloc(W * H * 4);
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor((x * src.width) / W), sy = Math.floor((y * src.height) / H);
    const i = (sy * src.width + sx) * 4, o = (y * W + x) * 4;
    const l = 0.299 * src.data[i] + 0.587 * src.data[i + 1] + 0.114 * src.data[i + 2];
    const g = (Math.random() - 0.5) * 18;
    for (let c = 0; c < 3; c++) rgba[o + c] = Math.max(0, Math.min(255, l * 0.45 + src.data[i + c] * 0.55 + g));
    rgba[o + 3] = 255; gray[y * W + x] = l;
  }
  const treated = dataUrl("image/jpeg", jpeg.encode({ data: rgba, width: W, height: H }, 78).data);
  // dither at 1/3 res
  const dw = 420, dh = Math.round((H * dw) / W);
  const g2 = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) g2[y * dw + x] = gray[Math.floor((y * H) / dh) * W + Math.floor((x * W) / dw)];
  const ink = [0x14, 0x14, 0x14], paper = [0xf2, 0xf1, 0xec];
  const px = new Uint8Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const i = y * dw + x, old = g2[i], nw = old < 128 ? 0 : 255, err = old - nw;
    if (x + 1 < dw) g2[i + 1] += (err * 7) / 16;
    if (y + 1 < dh) { if (x > 0) g2[i + dw - 1] += (err * 3) / 16; g2[i + dw] += (err * 5) / 16; if (x + 1 < dw) g2[i + dw + 1] += err / 16; }
    const c = nw ? paper : ink;
    px.set([c[0], c[1], c[2], 255], i * 4);
  }
  const dither = dataUrl("image/png", new Uint8Array(UPNG.encode([px.buffer], dw, dh, 0)));
  // ascii
  const ramp = " .:-=+*#%@";
  const cols = 56, rows = 30;
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) { let ln = ""; for (let c = 0; c < cols; c++) { const v = gray[Math.floor(((r + 0.5) / rows) * H) * W + Math.floor(((c + 0.5) / cols) * W)]; ln += ramp[Math.floor(((255 - v) / 256) * ramp.length)]; } lines.push(ln); }
  return { treated, dither, ascii: { lines } };
}

const A = {
  ink: ["#141414", "Ink", 17.5], paper: ["#F2F1EC", "Paper", 17.5], fog: ["#D9D7CF", "Fog", 1.3], accent: ["#2F4BFF", "Signal blue", 5.6],
} as const;
const B = {
  ink: ["#1B1612", "Espresso", 16.8], paper: ["#F6F0E6", "Linen", 16.8], fog: ["#E0D6C6", "Sand", 1.4], accent: ["#E8590C", "Kiln orange", 3.2],
} as const;

const pal = variant === "a" ? A : B;
const type = variant === "a"
  ? { display: "inter-tight", text: "inter-tight", mono: "jetbrains-mono", tracking: -0.03, weight: 600 }
  : { display: "newsreader", text: "newsreader", mono: "jetbrains-mono", tracking: -0.015, weight: 500 };
const textWeight = 400;
const T_: T = {
  display: textFn(font(type.display, type.weight), type.tracking),
  text: textFn(font(type.text, textWeight), 0),
  mono: textFn(font("jetbrains-mono", 500), 0),
};
const nPhotos = Number(process.argv[4] ?? (variant === "a" ? 2 : 2));
const photos = [makePhoto("Fronalpstock_big.jpg"), makePhoto("Hopetoun_falls.jpg")].slice(0, nPhotos);
if (photos[0] && variant === "a") photos[0].ascii = photos[0].ascii;
const k = (x: readonly [string, string, number]) => ({ hex: x[0], name: x[1], contrast: x[2] });

const input: KitInput = {
  T: T_,
  name: variant === "a" ? "Northbound" : "Kiln & Co",
  wordmarkText: variant === "a" ? "northbound" : "Kiln",
  palette: { ink: k(pal.ink), paper: k(pal.paper), fog: k(pal.fog), accent: k(pal.accent) },
  type,
  mark: { svg: hexMark(4, 0.62), smallSvg: hexMark(3, 0.66), gridSvg: gridSvg(), name: "Four bands", system: "Isometric grid at 30 degrees. One hexagon cut by four parallel bands, equal pitch." },
  photos,
  oneLiner: variant === "a" ? "Route planning for small freight teams that run their own trucks." : "A ceramics studio that fires small runs of tableware by hand.",
  url: variant === "a" ? "northbound.example" : "kiln.example",
  brief: { direction: "Quiet precision", moodWords: ["calm", "exact", "warm"] },
  points: variant === "a" ? ["Plan a day of routes in one view.", "Keep drivers and dispatch on the same list.", "Export every route as a plain file."] : undefined,
  bigNumber: variant === "a" ? { value: "4", label: "bands make the mark" } : undefined,
};

const rasterize = async (svg: string, o: { width: number; background?: string }) => {
  const r = await Resvg.async(svg, { fitTo: { mode: "width", value: o.width }, background: o.background } as any);
  const png = r.render().asPng();
  return png;
};

const t0 = Date.now();
const { files } = await produceKit(input, rasterize, (f) => process.stdout.write(`${((Date.now() - t0) / 1000).toFixed(1)}s ${f.path}\n`));
for (const f of files) {
  const p = path.join(out, f.path);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, f.data);
}
const { buildZip } = await import("../src/worker/kit/zip");
const z = buildZip(files);
fs.writeFileSync(path.join(out, "brand-kit.zip"), z);
console.log("zip bytes", z.length, "files", files.length);
