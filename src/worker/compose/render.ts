// Compositor: Comp (layer stack) -> SVG (all text outlined) -> PNG via resvg. Runs in workerd and Node.
import type { Comp, CompAssets, Layer, ShapeName } from "../../shared/studio";
import { rasterize } from "../render/raster";
import { loadFont, textPath, type Font } from "../render/text";
import { ascii as asciiGrid, decode, encodePng, resizeTo, type Img } from "../photo/treat";
import { applyEffect, grain as grainFx } from "./effects";
import jpeg from "jpeg-js";
import { dedupeAttrs, esc, f, lum, markInner, pathBounds } from "../kit/util";

export type FetchAsset = (path: string) => Promise<ArrayBuffer>;
export interface CompResult { svg: string; png: Uint8Array; ms: number; warnings: string[] }

// ───────── small helpers ─────────
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const col = (c: unknown, d = "#000000") => (typeof c === "string" && /^[#\w(),.%\s-]+$/.test(c) ? c : d);
const onColor = (bg: string) => { try { return lum(bg) > 0.42 ? "#0B0B0B" : "#FFFFFF"; } catch { return "#FFFFFF"; } };

function b64(u8: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000) as unknown as number[]);
  return btoa(s);
}

function wrapLayer(l: { x: number; y: number; w: number; h: number; rotate?: number; opacity?: number }, inner: string): string {
  const attrs: string[] = [];
  if (l.rotate) attrs.push(`transform="rotate(${f(l.rotate)} ${f(l.x + l.w / 2)} ${f(l.y + l.h / 2)})"`);
  if (l.opacity != null && l.opacity < 1) attrs.push(`opacity="${f(Math.max(0, l.opacity))}"`);
  return attrs.length ? `<g ${attrs.join(" ")}>${inner}</g>` : inner;
}

const paint = (fill: string | undefined, stroke?: string, sw?: number) =>
  `fill="${fill ? col(fill) : "none"}"` + (stroke ? ` stroke="${col(stroke)}" stroke-width="${f(num(sw, 2))}" stroke-linejoin="round"` : "");

// ───────── shapes ─────────
function poly(pts: [number, number][]) { return pts.map((p) => `${f(p[0])},${f(p[1])}`).join(" "); }

function blobPath(x: number, y: number, w: number, h: number): string {
  const R = [1, 0.84, 0.97, 0.8, 0.95, 0.86, 1, 0.82, 0.93, 0.88];
  const n = R.length, cx = x + w / 2, cy = y + h / 2;
  const P = R.map((r, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * (w / 2) * r, cy + Math.sin(a) * (h / 2) * r] as [number, number]; });
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < n; i++) { // closed Catmull-Rom -> cubic Bezier
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + "Z";
}

export function shapeSvg(shape: ShapeName, x: number, y: number, w: number, h: number, fill: string, stroke?: string, sw?: number): string {
  const P = paint(fill, stroke, sw), cx = x + w / 2, cy = y + h / 2, m = Math.min(w, h);
  switch (shape) {
    case "circle": return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(w / 2)}" ry="${f(h / 2)}" ${P}/>`;
    case "semicircle": return `<path d="M${f(x)} ${f(y + h)}A${f(w / 2)} ${f(h)} 0 0 1 ${f(x + w)} ${f(y + h)}Z" ${P}/>`;
    case "quarter": return `<path d="M${f(x)} ${f(y + h)}L${f(x + w)} ${f(y + h)}A${f(w)} ${f(h)} 0 0 0 ${f(x)} ${f(y)}Z" ${P}/>`;
    case "pill": return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(m / 2)}" ${P}/>`;
    case "arch": { const rx = w / 2, ry = Math.min(rx, h); return `<path d="M${f(x)} ${f(y + h)}L${f(x)} ${f(y + ry)}A${f(rx)} ${f(ry)} 0 0 1 ${f(x + w)} ${f(y + ry)}L${f(x + w)} ${f(y + h)}Z" ${P}/>`; }
    case "hexagon": return `<polygon points="${poly([[x + w * 0.25, y], [x + w * 0.75, y], [x + w, cy], [x + w * 0.75, y + h], [x + w * 0.25, y + h], [x, cy]])}" ${P}/>`;
    case "triangle": return `<polygon points="${poly([[cx, y], [x + w, y + h], [x, y + h]])}" ${P}/>`;
    case "ring": {
      const t = 0.24, rx = w / 2, ry = h / 2, ix = rx * (1 - t * 2 * (m / w)), iy = ry * (1 - t * 2 * (m / h));
      const e = (rx_: number, ry_: number) => `M${f(cx - rx_)} ${f(cy)}A${f(rx_)} ${f(ry_)} 0 1 0 ${f(cx + rx_)} ${f(cy)}A${f(rx_)} ${f(ry_)} 0 1 0 ${f(cx - rx_)} ${f(cy)}Z`;
      return `<path d="${e(rx, ry)}${e(ix, iy)}" fill-rule="evenodd" ${P.replace(/^fill="[^"]*"/, `fill="${col(fill)}"`)}/>`;
    }
    case "star": {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.44 : 1; pts.push([cx + Math.cos(a) * (w / 2) * r, cy + Math.sin(a) * (h / 2) * r]); }
      return `<polygon points="${poly(pts)}" ${P}/>`;
    }
    case "asterisk": {
      const bw = m * 0.27, r = bw * 0.18;
      return [0, 60, 120].map((a) => `<rect x="${f(cx - bw / 2)}" y="${f(cy - m / 2)}" width="${f(bw)}" height="${f(m)}" rx="${f(r)}" fill="${col(fill)}" transform="rotate(${a} ${f(cx)} ${f(cy)})"/>`).join("");
    }
    case "blob": return `<path d="${blobPath(x, y, w, h)}" ${P}/>`;
    case "squircle": {
      const pts: [number, number][] = [], n = 5;
      for (let i = 0; i < 96; i++) { const t = (i / 96) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pts.push([cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (w / 2), cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (h / 2)]); }
      return `<polygon points="${poly(pts)}" ${P}/>`;
    }
    default: return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${P}/>`;
  }
}

// ───────── vector fitting (logos, icons) ─────────
interface Vec { inner: string; bx: number; by: number; bw: number; bh: number }
const vecCache = new Map<string, Vec>();

function parseVec(svg: string, color: string): Vec {
  const open = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  let bx = 0, by = 0, bw = 100, bh = 100;
  const vb = open.match(/viewBox="([^"]+)"/i)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) [bx, by, bw, bh] = vb;
  else {
    const w = parseFloat(open.match(/\bwidth="([\d.]+)/i)?.[1] ?? ""), h = parseFloat(open.match(/\bheight="([\d.]+)/i)?.[1] ?? "");
    if (w > 0 && h > 0) { bw = w; bh = h; }
  }
  // Tight ink bounds when it is safe to compute (only untransformed paths): lets marks fill their box properly.
  const body = svg.slice(open.length);
  if (!/transform=|<(circle|rect|ellipse|polygon|polyline|line|text|use|image)\b/i.test(body)) {
    const ds = [...body.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
    if (ds.length) {
      try {
        const b = pathBounds(ds.join(" "));
        if (b && b.w > 0 && b.h > 0 && b.w <= bw * 1.5 && b.h <= bh * 1.5) { bx = b.x; by = b.y; bw = b.w; bh = b.h; }
      } catch { /* viewBox */ }
    }
  }
  return { inner: `<g fill="${col(color)}">${markInner(svg, col(color))}</g>`, bx, by, bw, bh };
}

function vec(svg: string, color: string): Vec {
  const k = color + "|" + svg;
  let v = vecCache.get(k);
  if (!v) { v = parseVec(svg, color); if (vecCache.size > 64) vecCache.clear(); vecCache.set(k, v); }
  return v;
}

/** Fit a vec into a box preserving aspect (centred or aligned). Returns svg + occupied rect. */
function fitVec(v: Vec, x: number, y: number, w: number, h: number, align: "center" | "left" = "center") {
  const s = Math.min(w / v.bw, h / v.bh), dw = v.bw * s, dh = v.bh * s;
  const ox = align === "left" ? x : x + (w - dw) / 2, oy = y + (h - dh) / 2;
  return { svg: `<g transform="translate(${f(ox - v.bx * s)} ${f(oy - v.by * s)}) scale(${s.toFixed(5)})">${v.inner}</g>`, x: ox, y: oy, w: dw, h: dh, s };
}

// ───────── images ─────────
interface Ctx {
  comp: Comp; assets: CompAssets; fetchAsset: FetchAsset; warnings: string[];
  decoded: Map<string, Img>; fonts: Map<string, Font>; uid: number; u: number;
}

function getImg(ctx: Ctx, src: string): Img | null {
  let im = ctx.decoded.get(src);
  if (im) return im;
  const bytes = ctx.assets.images[src];
  if (!bytes) { ctx.warnings.push(`image not found: ${src}`); return null; }
  try { im = decode(bytes); ctx.decoded.set(src, im); return im; } catch (e) { ctx.warnings.push(`image decode failed: ${src}: ${(e as Error).message}`); return null; }
}

function crop(img: Img, x0: number, y0: number, cw: number, ch: number): Img {
  const X = Math.max(0, Math.round(x0)), Y = Math.max(0, Math.round(y0));
  const W = Math.max(1, Math.min(img.width - X, Math.round(cw))), H = Math.max(1, Math.min(img.height - Y, Math.round(ch)));
  if (X === 0 && Y === 0 && W === img.width && H === img.height) return img;
  const o = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) o.set(img.data.subarray(((Y + y) * img.width + X) * 4, ((Y + y) * img.width + X + W) * 4), y * W * 4);
  return { width: W, height: H, data: o };
}

/** Cover/contain the source into w×h at focus. Returns pixels + where they sit inside the box. */
function fitImage(src: Img, w: number, h: number, fit: "cover" | "contain", focus: [number, number]): { img: Img; dx: number; dy: number } {
  const W = Math.max(1, Math.min(2400, Math.round(w))), H = Math.max(1, Math.min(2400, Math.round(h)));
  const fx = Math.min(1, Math.max(0, focus[0])), fy = Math.min(1, Math.max(0, focus[1]));
  if (fit === "contain") {
    const s = Math.min(W / src.width, H / src.height), nw = Math.max(1, Math.round(src.width * s)), nh = Math.max(1, Math.round(src.height * s));
    return { img: resizeTo(src, nw, nh), dx: (W - nw) * 0.5, dy: (H - nh) * 0.5 };
  }
  const s = Math.max(W / src.width, H / src.height), cw = W / s, ch = H / s;
  const c = crop(src, (src.width - cw) * fx, (src.height - ch) * fy, cw, ch);
  return { img: c.width === W && c.height === H ? c : resizeTo(c, W, H), dx: 0, dy: 0 };
}

const FLAT = new Set(["dither", "halftone", "threshold", "posterize"]);
function encodeImg(img: Img, flat: boolean): string {
  if (flat) return "data:image/png;base64," + b64(encodePng(img, 2));
  return "data:image/jpeg;base64," + b64(jpeg.encode({ data: img.data as unknown as Uint8Array, width: img.width, height: img.height }, 90).data);
}

function clipRound(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): { def: string; attr: string } {
  if (!(r > 0)) return { def: "", attr: "" };
  const id = `c${ctx.uid++}`;
  return { def: `<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(r, Math.min(w, h) / 2))}"/></clipPath>`, attr: ` clip-path="url(#${id})"` };
}

function imageLayer(ctx: Ctx, l: Extract<Layer, { kind: "image" }>): string {
  const src = getImg(ctx, l.src);
  if (!src) return `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" fill="#808080" opacity="0.2"/>`;
  const { img, dx, dy } = fitImage(src, l.w, l.h, l.fit ?? "cover", l.focus ?? [0.5, 0.5]);
  const fx = applyEffect(img, l.effect);
  const flat = !!l.effect && FLAT.has(l.effect.type);
  const uri = encodeImg(fx, flat);
  const clip = clipRound(ctx, l.x, l.y, l.w, l.h, num(l.radius));
  const sx = l.w / Math.max(1, Math.round(l.w)), sy = l.h / Math.max(1, Math.round(l.h)); // keep box exact when rounding
  const el = `<image x="${f(l.x + dx * sx)}" y="${f(l.y + dy * sy)}" width="${f(fx.width * sx)}" height="${f(fx.height * sy)}" preserveAspectRatio="none"${flat ? ' image-rendering="optimizeSpeed"' : ""} href="${uri}"/>`;
  return clip.def ? `<defs>${clip.def}</defs><g${clip.attr}>${el}</g>` : el;
}

// ───────── fonts / text ─────────
async function getFontFor(ctx: Ctx, spec: string, weight?: number): Promise<Font> {
  const F = ctx.assets.fonts;
  const id = spec === "display" ? F.display : spec === "text" ? F.text : spec === "mono" ? F.mono : spec;
  const w = weight ?? (spec === "display" ? F.displayWeight : spec === "mono" ? 500 : spec === "text" ? 500 : 700);
  const key = `${id}@${w}`;
  let font = ctx.fonts.get(key);
  if (font) return font;
  try { font = await loadFont(id, w, ctx.fetchAsset); }
  catch (e) {
    ctx.warnings.push(`font ${id}@${w} failed (${(e as Error).message}); using inter-tight`);
    font = await loadFont("inter-tight", w, ctx.fetchAsset);
  }
  ctx.fonts.set(key, font);
  return font;
}

interface Line { text: string; width: number; x: number; baseline: number; d: string }
interface TextBlock { svg: string; bounds: { x: number; y: number; w: number; h: number } }

function layoutText(font: Font, l: Extract<Layer, { kind: "text" }>, ctx: Ctx): TextBlock & { size: number } {
  const tr = num(l.tracking, 0);
  const rawLines = String(l.text ?? "").split("\n");
  let size = Math.max(1, num(l.size, 48));
  const widthAt = (s: number) => Math.max(...rawLines.map((t) => textPath(font, t, s, { tracking: tr }).width));
  // fit-to-box unless the type is allowed to bleed
  if (!l.bleed && l.w > 0) {
    const mw = widthAt(size);
    const avail = l.w - (l.box ? l.box.pad * 2 : 0);
    if (mw > avail && avail > 0) size = Math.max(size * 0.35, size * (avail / mw));
  }
  const m = textPath(font, "H", size);
  const cap = m.capHeight || size * 0.7;
  const pad = l.box ? num(l.box.pad, 8) : 0;
  const pitch = Math.max(size * num(l.lineHeight, 1.05), l.box ? cap + size * 0.24 + pad * 2 + 4 * ctx.u : 0);
  const lines: Line[] = rawLines.map((t, i) => {
    const baseline = l.y + cap + (l.box ? pad : 0) + i * pitch;
    const tp = textPath(font, t, size, { tracking: tr });
    const al = l.align ?? "left";
    const x = al === "center" ? l.x + (l.w - tp.width) / 2 : al === "right" ? l.x + l.w - tp.width - (l.box ? pad : 0) : l.x + (l.box ? pad : 0);
    return { text: t, width: tp.width, x, baseline, d: textPath(font, t, size, { tracking: tr, x, y: baseline }).d };
  });
  let out = "";
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const fill = col(l.color, "#000000");
  for (const ln of lines) {
    const desc = /[gjpqyQ,;()]/.test(ln.text);
    let top = ln.baseline - cap, bot = ln.baseline + (desc ? size * 0.2 : 0);
    if (l.box && ln.text.trim()) {
      const bx = ln.x - pad, bw = ln.width + pad * 2;
      top = ln.baseline - cap - pad; bot = ln.baseline + pad + size * 0.1;
      out += `<rect x="${f(bx)}" y="${f(top)}" width="${f(bw)}" height="${f(bot - top)}" rx="${f(num(l.box.radius, 0))}" fill="${col(l.box.fill)}"/>`;
      minX = Math.min(minX, bx); maxX = Math.max(maxX, bx + bw);
    } else if (ln.text.trim()) { minX = Math.min(minX, ln.x); maxX = Math.max(maxX, ln.x + ln.width); }
    if (ln.text.trim()) { minY = Math.min(minY, top); maxY = Math.max(maxY, bot); }
    if (ln.d) out += `<path d="${ln.d}" fill="${fill}"/>`;
  }
  if (!Number.isFinite(minX)) { minX = l.x; maxX = l.x + l.w; minY = l.y; maxY = l.y + size; }
  return { svg: out, bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY }, size };
}

async function textLayer(ctx: Ctx, l: Extract<Layer, { kind: "text" }>): Promise<string> {
  const font = await getFontFor(ctx, l.font || "display", l.weight);
  const blk = layoutText(font, l, ctx);
  let out = blk.svg;
  if (l.frame) out += await selectionFrame(ctx, blk.bounds, col(l.frame, "#0D99FF"));
  return out;
}

/** Figma-style selection: thin stroke, four square white handles, dimension pill underneath. */
async function selectionFrame(ctx: Ctx, b: { x: number; y: number; w: number; h: number }, color: string): Promise<string> {
  const u = ctx.u, p = 7 * u, x = b.x - p, y = b.y - p, w = b.w + p * 2, h = b.h + p * 2, hs = 9 * u, sw = 1.6 * u;
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="none" stroke="${color}" stroke-width="${f(sw)}"/>`;
  for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    s += `<rect x="${f(hx - hs / 2)}" y="${f(hy - hs / 2)}" width="${f(hs)}" height="${f(hs)}" fill="#FFFFFF" stroke="${color}" stroke-width="${f(sw)}"/>`;
  }
  const mono = await getFontFor(ctx, "mono", 600);
  const label = `${Math.round(b.w + p * 2)} × ${Math.round(b.h + p * 2)}`, fs = 11.5 * u;
  const tp = textPath(mono, label, fs), pw = tp.width + 14 * u, ph = 19 * u, px = x + w / 2 - pw / 2, py = y + h + 10 * u;
  s += `<rect x="${f(px)}" y="${f(py)}" width="${f(pw)}" height="${f(ph)}" rx="${f(4 * u)}" fill="${color}"/>`;
  s += `<path d="${textPath(mono, label, fs, { x: px + 7 * u, y: py + ph / 2 + tp.capHeight / 2 }).d}" fill="${onColor(color)}"/>`;
  return s;
}

// ───────── cursor ─────────
async function cursorLayer(ctx: Ctx, l: Extract<Layer, { kind: "cursor" }>): Promise<string> {
  const s = Math.max(l.w, l.h, 12) / 20, c = col(l.color, "#0D99FF");
  const id = `sh${ctx.uid++}`;
  const font = await getFontFor(ctx, "text", 600);
  const fs = 12.5 * s, label = String(l.label ?? ""), tp = textPath(font, label, fs, { tracking: 0.01 });
  const ph = 25 * s, pw = tp.width + 20 * s, px = 11 * s, py = 15 * s;
  const arrow = "M0 0L0 17.4L4.3 13.5L7.1 20L10.2 18.7L7.5 12.3L13.3 12.2Z";
  const body =
    `<g filter="url(#${id})" transform="translate(${f(l.x)} ${f(l.y)})">` +
    `<g transform="scale(${f(s)})"><path d="${arrow}" fill="${c}" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round"/></g>` +
    (label ? `<rect x="${f(px)}" y="${f(py)}" width="${f(pw)}" height="${f(ph)}" rx="${f(ph / 2)}" fill="${c}" stroke="#FFFFFF" stroke-width="${f(1.2 * s)}"/>` +
      `<path d="${textPath(font, label, fs, { tracking: 0.01, x: px + 10 * s, y: py + ph / 2 + tp.capHeight / 2 }).d}" fill="${onColor(c)}"/>` : "") +
    `</g>`;
  const defs = `<defs><filter id="${id}" x="-30%" y="-30%" width="180%" height="190%"><feGaussianBlur in="SourceAlpha" stdDeviation="${f(2.2 * s)}"/><feOffset dx="0" dy="${f(2.5 * s)}" result="b"/><feFlood flood-color="#000" flood-opacity="0.32"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  return defs + body;
}

// ───────── swatches ─────────
async function swatchesLayer(ctx: Ctx, l: Extract<Layer, { kind: "swatches" }>): Promise<string> {
  const cols = (l.colors ?? []).map((c) => col(c)), n = cols.length;
  if (!n) return "";
  const dir = l.direction ?? "row";
  const nc = dir === "row" ? n : dir === "column" ? 1 : Math.ceil(Math.sqrt(n));
  const nr = dir === "row" ? 1 : Math.ceil(n / nc), cw = l.w / nc, ch = l.h / nr;
  const mono = l.labels ? await getFontFor(ctx, "mono", 500) : null;
  let s = "";
  cols.forEach((c, i) => {
    const x = l.x + (i % nc) * cw, y = l.y + Math.floor(i / nc) * ch;
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(cw + 0.5)}" height="${f(ch + 0.5)}" fill="${c}"/>`;
    if (mono) {
      const fs = Math.max(9, Math.min(cw, ch) * 0.1), t = c.toUpperCase();
      s += `<path d="${textPath(mono, t, fs, { x: x + fs * 0.9, y: y + ch - fs * 0.9, tracking: 0.04 }).d}" fill="${onColor(c)}"/>`;
    }
  });
  return s;
}

// ───────── ascii ─────────
const glyphCache = new WeakMap<Font, Map<string, string>>();
async function asciiLayer(ctx: Ctx, l: Extract<Layer, { kind: "ascii" }>): Promise<string> {
  const src = getImg(ctx, l.src);
  const bg = l.bg ? `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" fill="${col(l.bg)}"/>` : "";
  if (!src) return bg;
  const font = await getFontFor(ctx, "mono", 500);
  const cols = Math.max(8, Math.min(150, Math.round(l.cols || 80)));
  const adv = (font.charToGlyph("M").advanceWidth ?? font.unitsPerEm * 0.6) / font.unitsPerEm; // em per cell
  const cw = l.w / cols, fs = cw / adv, rowPitch = fs * 1.02;
  const rows = Math.max(1, Math.round(l.h / rowPitch));
  const iw = Math.min(900, cols * 6), ih = Math.round(rows * (iw / cols) / 0.55); // treat.ascii assumes 0.55 cell aspect
  const fitted = fitImage(src, iw, ih, "cover", [0.5, 0.5]).img;
  // treat.ascii maps dark -> dense; flip when the glyph colour is lighter than the background
  const base = l.bg ?? ctx.comp.bg, flip = lum(col(l.color, "#ffffff")) > lum(col(base, "#000000"));
  const g = asciiGrid(fitted, cols, flip ? "@%#*+=-:. " : " .:-=+*#%@");
  let cache = glyphCache.get(font); if (!cache) glyphCache.set(font, (cache = new Map()));
  const defs = new Map<string, string>();
  let uses = "";
  const rh = (rows * rowPitch) / g.rows;
  g.lines.forEach((ln, r) => {
    const y = l.y + r * rh + rh * 0.5 + fs * 0.33;
    for (let c = 0; c < ln.length; c++) {
      const ch = ln[c]; if (ch === " ") continue;
      if (!defs.has(ch)) {
        const key = `${ch}@${fs.toFixed(2)}`;
        let d = cache!.get(key);
        if (d == null) { d = font.charToGlyph(ch).getPath(0, 0, fs).toPathData(2); cache!.set(key, d); }
        defs.set(ch, `g${ctx.uid}_${defs.size}`);
        defs.set("d:" + ch, d);
      }
      uses += `<use href="#${defs.get(ch)}" x="${f(l.x + c * cw)}" y="${f(y)}"/>`;
    }
  });
  const dd = [...defs.entries()].filter(([k]) => !k.startsWith("d:")).map(([ch, id]) => `<path id="${id}" d="${defs.get("d:" + ch)}"/>`).join("");
  ctx.uid++;
  return bg + `<defs>${dd}</defs><g fill="${col(l.color, "#ffffff")}">${uses}</g>`;
}

// ───────── pattern ─────────
function patternLayer(ctx: Ctx, l: Extract<Layer, { kind: "pattern" }>): string {
  const id = `p${ctx.uid++}`, c = col(l.color, "#ffffff"), sz = Math.max(2, num(l.size, 24)), gap = num(l.gap, sz * 0.6), pitch = sz + gap;
  let tile = "", tw = pitch, th = pitch;
  if (l.tile === "dots") tile = `<circle cx="${f(pitch / 2)}" cy="${f(pitch / 2)}" r="${f(sz / 2)}" fill="${c}"/>`;
  else if (l.tile === "lines") { tile = `<rect x="0" y="0" width="${f(pitch)}" height="${f(sz * 0.22)}" fill="${c}"/>`; }
  else if (l.tile === "grid") { const t = Math.max(1, sz * 0.04); tile = `<path d="M0 ${f(t / 2)}H${f(pitch)}M${f(t / 2)} 0V${f(pitch)}" stroke="${c}" stroke-width="${f(t)}" fill="none"/>`; }
  else {
    const sym = ctx.assets.logo.symbolSvg, v = vec(sym, c);
    th = pitch * 2;
    const a = fitVec(v, gap / 2, gap / 2, sz, sz), b = fitVec(v, pitch / 2 + gap / 2, pitch + gap / 2, sz, sz);
    const b2 = fitVec(v, gap / 2 - pitch / 2, pitch + gap / 2, sz, sz);
    tile = a.svg + b.svg + b2.svg; tw = pitch;
  }
  return `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" x="${f(l.x)}" y="${f(l.y)}" width="${f(tw)}" height="${f(th)}">${tile}</pattern></defs>` +
    `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" fill="url(#${id})"/>`;
}

// ───────── logo ─────────
function logoLayer(ctx: Ctx, l: Extract<Layer, { kind: "logo" }>): string {
  const c = col(l.color, "#ffffff"), L = ctx.assets.logo;
  if (l.variant === "symbol") return fitVec(vec(L.symbolSvg, c), l.x, l.y, l.w, l.h).svg;
  if (l.variant === "wordmark") return fitVec(vec(L.wordmarkSvg || L.symbolSvg, c), l.x, l.y, l.w, l.h).svg;
  if (L.lockupSvg) return fitVec(vec(L.lockupSvg, c), l.x, l.y, l.w, l.h).svg;
  // build a lockup: symbol left, wordmark right, wordmark optically ~44% of the symbol height
  const S = vec(L.symbolSvg, c), W = vec(L.wordmarkSvg, c);
  const hs = 1, sw_ = (S.bw / S.bh) * hs, hw = 0.46, ww = (W.bw / W.bh) * hw, gap = 0.3;
  const total = sw_ + gap + ww, s = Math.min(l.w / total, l.h / hs);
  const ox = l.x + (l.w - total * s) / 2, oy = l.y + (l.h - hs * s) / 2;
  const a = fitVec(S, ox, oy, sw_ * s, hs * s), b = fitVec(W, ox + (sw_ + gap) * s, oy + ((hs - hw) / 2) * s, ww * s, hw * s, "left");
  return a.svg + b.svg;
}

function iconLayer(ctx: Ctx, l: Extract<Layer, { kind: "icon" }>): string {
  const svg = ctx.assets.icons?.[l.src];
  if (!svg) { ctx.warnings.push(`icon not found: ${l.src}`); return ""; }
  return fitVec(vec(svg, col(l.color, "#000000")), l.x, l.y, l.w, l.h).svg;
}

// ───────── main ─────────
export async function renderComp(comp: Comp, assets: CompAssets, fetchAsset: FetchAsset): Promise<CompResult> {
  const t0 = Date.now();
  const ctx: Ctx = { comp, assets, fetchAsset, warnings: [], decoded: new Map(), fonts: new Map(), uid: 1, u: Math.min(1.5, Math.max(0.75, comp.w / 1600)) };
  let body = `<rect x="0" y="0" width="${f(comp.w)}" height="${f(comp.h)}" fill="${col(comp.bg, "#FFFFFF")}"/>`;
  for (const raw of comp.layers) {
    const l = { ...raw, x: num(raw.x), y: num(raw.y), w: num(raw.w), h: num(raw.h) } as Layer;
    try {
      let s = "";
      switch (l.kind) {
        case "image": s = imageLayer(ctx, l); break;
        case "rect": s = `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="${f(Math.min(num(l.radius), Math.min(l.w, l.h) / 2))}" ${paint(l.fill, l.stroke, l.strokeWidth)}/>`; break;
        case "shape": s = shapeSvg(l.shape, l.x, l.y, l.w, l.h, l.fill, l.stroke, l.strokeWidth); break;
        case "text": s = await textLayer(ctx, l); break;
        case "logo": s = logoLayer(ctx, l); break;
        case "cursor": s = await cursorLayer(ctx, l); break;
        case "swatches": s = await swatchesLayer(ctx, l); break;
        case "ascii": s = await asciiLayer(ctx, l); break;
        case "pattern": s = patternLayer(ctx, l); break;
        case "icon": s = iconLayer(ctx, l); break;
        default: ctx.warnings.push(`unknown layer kind: ${(raw as any).kind}`);
      }
      // cursors are positioned by their tip, so never rotate them around the box
      body += l.kind === "cursor" ? (l.opacity != null && l.opacity < 1 ? `<g opacity="${f(l.opacity)}">${s}</g>` : s) : wrapLayer(l, s);
    } catch (e) { ctx.warnings.push(`layer ${l.kind} failed: ${(e as Error).message}`); }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${f(comp.w)}" height="${f(comp.h)}" viewBox="0 0 ${f(comp.w)} ${f(comp.h)}">${dedupeAttrs(body)}</svg>`;
  let png = await rasterize(svg, { width: comp.w });
  if (comp.grain && comp.grain > 0) {
    const im = decode(png);
    png = encodePng(grainFx(im, comp.grain, 11), 3);
  }
  return { svg, png, ms: Date.now() - t0, warnings: ctx.warnings };
}
