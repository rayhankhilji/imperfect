// Pure-JS image treatments on RGBA pixels. workerd-safe (typed arrays only; upng-js / jpeg-js).
// @ts-ignore no bundled types for upng-js (or add `declare module "upng-js";`)
import UPNG from "upng-js";
import jpeg from "jpeg-js";
import { zlibSync } from "fflate";

export interface Img { width: number; height: number; data: Uint8ClampedArray }
export interface Palette { ink: string; paper: string; fog: string; accent: string }
export type RGB = [number, number, number];

// ---------- codec ----------
export function decode(bytes: Uint8Array): Img {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const png = UPNG.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    const rgba = new Uint8Array(UPNG.toRGBA8(png)[0]);
    return { width: png.width, height: png.height, data: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const j = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 512 });
    return { width: j.width, height: j.height, data: new Uint8ClampedArray(j.data.buffer, j.data.byteOffset, j.data.byteLength) };
  }
  throw new Error("decode: unsupported format (need PNG or JPEG; ask fal for png/jpeg)");
}

const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b: Uint8Array): number { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type: string, data: Uint8Array): Uint8Array {
  const o = new Uint8Array(12 + data.length), v = new DataView(o.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i);
  o.set(data, 8);
  v.setUint32(8 + data.length, crc32(o.subarray(4, 8 + data.length)));
  return o;
}

/** Fast opaque RGB PNG (Sub filter + fflate deflate). ~10x faster than UPNG lossless. */
export function encodePng(img: Img, level: 1 | 2 | 3 | 4 | 5 | 6 = 3): Uint8Array {
  const { width: w, height: h, data: d } = img, stride = w * 3 + 1, raw = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    let o = y * stride, p = y * w * 4;
    raw[o++] = 1; // Sub
    raw[o] = d[p]; raw[o + 1] = d[p + 1]; raw[o + 2] = d[p + 2];
    for (let x = 1; x < w; x++) {
      o += 3; p += 4;
      raw[o] = d[p] - d[p - 4]; raw[o + 1] = d[p + 1] - d[p - 3]; raw[o + 2] = d[p + 2] - d[p - 2];
    }
  }
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer);
  v.setUint32(0, w); v.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw, { level })), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0; for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** Bilinear resize; for downscales >2x does a box pre-pass by integer factor for quality. */
export function resize(img: Img, maxW: number): Img {
  if (img.width <= maxW) return img;
  const nw = maxW, nh = Math.max(1, Math.round((img.height * maxW) / img.width));
  return resizeTo(img, nw, nh);
}

export function resizeTo(img: Img, nw: number, nh: number): Img {
  let src = img;
  // box prepass
  while (src.width >= nw * 2 && src.height >= nh * 2) {
    const w2 = src.width >> 1, h2 = src.height >> 1;
    const o = new Uint8ClampedArray(w2 * h2 * 4);
    const s = src.data, sw = src.width;
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const a = ((2 * y) * sw + 2 * x) * 4, b = a + 4, c = a + sw * 4, d = c + 4, i = (y * w2 + x) * 4;
      o[i] = (s[a] + s[b] + s[c] + s[d] + 2) >> 2; o[i + 1] = (s[a + 1] + s[b + 1] + s[c + 1] + s[d + 1] + 2) >> 2;
      o[i + 2] = (s[a + 2] + s[b + 2] + s[c + 2] + s[d + 2] + 2) >> 2; o[i + 3] = 255;
    }
    src = { width: w2, height: h2, data: o };
  }
  const out = new Uint8ClampedArray(nw * nh * 4), s = src.data, sw = src.width, sh = src.height;
  const xr = sw / nw, yr = sh / nh;
  for (let y = 0; y < nh; y++) {
    const fy = Math.max(0, (y + 0.5) * yr - 0.5), y0 = Math.min(sh - 1, fy | 0), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < nw; x++) {
      const fx = Math.max(0, (x + 0.5) * xr - 0.5), x0 = Math.min(sw - 1, fx | 0), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, c = (y1 * sw + x0) * 4, d = (y1 * sw + x1) * 4, i = (y * nw + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = s[a + k] + (s[b + k] - s[a + k]) * tx, bot = s[c + k] + (s[d + k] - s[c + k]) * tx;
        out[i + k] = top + (bot - top) * ty;
      }
      out[i + 3] = 255;
    }
  }
  return { width: nw, height: nh, data: out };
}

/** nearest-neighbour upscale to exact size */
function upscaleNearest(img: Img, nw: number, nh: number): Img {
  const out = new Uint8ClampedArray(nw * nh * 4), s = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height);
  const o = new Uint32Array(out.buffer);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y * img.height) / nh)) * img.width;
    for (let x = 0; x < nw; x++) o[y * nw + x] = s[sy + Math.min(img.width - 1, Math.floor((x * img.width) / nw))];
  }
  return { width: nw, height: nh, data: out };
}

// ---------- helpers ----------
export function hex(h: string): RGB {
  let s = h.replace("#", "");
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function xorshift(seed: number) {
  let s = (seed | 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}

function cloneImg(img: Img): Img { return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }; }

/** Contrast curve: smoothstep blend. strength 0 = linear. */
function curve(t: number, strength: number) { const s = t * t * (3 - 2 * t); return mix(t, s, strength); }

// ---------- grain ----------
/** Film grain: monochrome, slightly clumped (soft 2-tap smoothing), midtone-weighted, gaussian-ish. */
export function grain(img: Img, amount = 0.06, seed = 1): Img {
  const { width: w, height: h } = img, d = img.data, out = new Uint8ClampedArray(d);
  const rnd = xorshift(seed * 2654435761);
  const n = new Float32Array(w * h);
  for (let i = 0; i < n.length; i++) n[i] = rnd() + rnd() + rnd() - 1.5; // ~gaussian, sd ~0.5
  // clump: grain crystals span ~1.5px
  const m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = x > 0 ? n[i - 1] : n[i], u = y > 0 ? n[i - w] : n[i];
    m[i] = 0.62 * n[i] + 0.19 * l + 0.19 * u;
  }
  const k = amount * 255 * 2.2;
  for (let i = 0, p = 0; i < m.length; i++, p += 4) {
    const l = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
    const wgt = 0.3 + 0.7 * 4 * l * (1 - l); // strongest in midtones, still present in shadows/highs
    const v = m[i] * k * wgt;
    out[p] = d[p] + v; out[p + 1] = d[p + 1] + v; out[p + 2] = d[p + 2] + v; out[p + 3] = 255;
  }
  return { width: w, height: h, data: out };
}

// ---------- tone mapping ----------
function lumaPlane(img: Img): Float32Array {
  const d = img.data, o = new Float32Array(img.width * img.height);
  for (let i = 0, p = 0; i < o.length; i++, p += 4) o[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
  return o;
}

/** Percentile levels so grading uses the full range. */
function levels(l: Float32Array, lo = 0.01, hi = 0.99): [number, number] {
  const hist = new Uint32Array(256);
  for (let i = 0; i < l.length; i++) hist[(l[i] * 255) | 0]++;
  let acc = 0, a = 0, b = 255;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= l.length * lo) { a = i; break; } }
  acc = 0;
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= l.length * (1 - hi)) { b = i; break; } }
  if (b - a < 20) { a = 0; b = 255; }
  return [a / 255, b / 255];
}

function applyLut(img: Img, lut: Uint8ClampedArray, contrast: number, autoLevel: boolean): Img {
  const l = lumaPlane(img), out = new Uint8ClampedArray(img.data.length);
  const [a, b] = autoLevel ? levels(l) : [0, 1];
  const inv = 1 / (b - a);
  for (let i = 0, p = 0; i < l.length; i++, p += 4) {
    const t = curve(clamp01((l[i] - a) * inv), contrast), j = ((t * 255 + 0.5) | 0) * 3;
    out[p] = lut[j]; out[p + 1] = lut[j + 1]; out[p + 2] = lut[j + 2]; out[p + 3] = 255;
  }
  return { width: img.width, height: img.height, data: out };
}

function gradientLut(stops: { t: number; c: RGB }[]): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1].t) k++;
    const s0 = stops[k], s1 = stops[k + 1], u = clamp01((t - s0.t) / (s1.t - s0.t));
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = mix(s0.c[c], s1.c[c], u);
  }
  return lut;
}

export function duotone(img: Img, darkHex: string, lightHex: string, opts: { contrast?: number; autoLevel?: boolean } = {}): Img {
  const lut = gradientLut([{ t: 0, c: hex(darkHex) }, { t: 1, c: hex(lightHex) }]);
  return applyLut(img, lut, opts.contrast ?? 0.5, opts.autoLevel ?? true);
}

export function tritone(img: Img, inkHex: string, accentHex: string, paperHex: string, opts: { contrast?: number; autoLevel?: boolean; accentPos?: number } = {}): Img {
  const p = opts.accentPos ?? 0.5;
  const lut = gradientLut([{ t: 0, c: hex(inkHex) }, { t: p, c: hex(accentHex) }, { t: 1, c: hex(paperHex) }]);
  return applyLut(img, lut, opts.contrast ?? 0.4, opts.autoLevel ?? true);
}

// ---------- dither ----------
const BAYER8 = (() => {
  const m = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let v = 0, xx = x, yy = y;
    for (let b = 0; b < 3; b++) { v = (v << 2) | (((xx ^ yy) & 1) << 1) | (yy & 1); xx >>= 1; yy >>= 1; }
    m[y * 8 + x] = v;
  }
  return m;
})();

const SRGB2LIN = (() => { const t = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; t[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } return t; })();

/** 1-bit dither in two brand colours. scale>1: dither at 1/scale resolution then nearest-upscale (crisp chunky pixels). */
export function dither(img: Img, inkHex: string, paperHex: string, opts: { scale?: number; mode?: "fs" | "bayer"; contrast?: number; lift?: number } = {}): Img {
  const scale = Math.max(1, opts.scale ?? 2), mode = opts.mode ?? "fs";
  const w = Math.max(1, Math.round(img.width / scale)), h = Math.max(1, Math.round(img.height / scale));
  const small = scale > 1 ? resizeTo(img, w, h) : img;
  // gamma-correct luminance, auto-levelled and given a gentle curve so the pattern has body
  const lum = new Float32Array(w * h), d = small.data;
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) lum[i] = 0.2126 * SRGB2LIN[d[p]] + 0.7152 * SRGB2LIN[d[p + 1]] + 0.0722 * SRGB2LIN[d[p + 2]];
  const [a, b] = levels(lum, 0.005, 0.995), inv = 1 / Math.max(1e-4, b - a), cs = opts.contrast ?? 0.35;
  for (let i = 0; i < lum.length; i++) lum[i] = curve(Math.pow(clamp01((lum[i] - a) * inv), opts.lift ?? 0.62), cs);
  const bits = new Uint8Array(w * h);
  if (mode === "bayer") {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bits[y * w + x] = lum[y * w + x] > (BAYER8[(y & 7) * 8 + (x & 7)] + 0.5) / 64 ? 1 : 0;
  } else {
    // serpentine Floyd-Steinberg
    for (let y = 0; y < h; y++) {
      const ltr = (y & 1) === 0, dx = ltr ? 1 : -1;
      for (let xi = 0; xi < w; xi++) {
        const x = ltr ? xi : w - 1 - xi, i = y * w + x, old = lum[i], nv = old > 0.5 ? 1 : 0, e = old - nv;
        bits[i] = nv;
        if (x + dx >= 0 && x + dx < w) lum[i + dx] += e * 0.4375;
        if (y + 1 < h) {
          if (x - dx >= 0 && x - dx < w) lum[i + w - dx] += e * 0.1875;
          lum[i + w] += e * 0.3125;
          if (x + dx >= 0 && x + dx < w) lum[i + w + dx] += e * 0.0625;
        }
      }
    }
  }
  const ink = hex(inkHex), paper = hex(paperHex);
  const px = new Uint32Array(w * h);
  const cI = (255 << 24) | (ink[2] << 16) | (ink[1] << 8) | ink[0], cP = (255 << 24) | (paper[2] << 16) | (paper[1] << 8) | paper[0];
  for (let i = 0; i < px.length; i++) px[i] = bits[i] ? cP : cI;
  const res: Img = { width: w, height: h, data: new Uint8ClampedArray(px.buffer) };
  return scale > 1 ? upscaleNearest(res, img.width, img.height) : res;
}

// ---------- ascii ----------
export interface Ascii { cols: number; rows: number; lines: string[] }
const RAMP = " .:-=+*#%@";

/** Luminance -> character ramp (ink on paper: dark areas get dense glyphs). */
export function ascii(img: Img, cols = 96, ramp = RAMP): Ascii {
  const cellAspect = 0.55; // width/height of a mono cell
  const cw = img.width / cols, ch = cw / cellAspect;
  const rows = Math.max(1, Math.round(img.height / ch));
  const l = lumaPlane(img), lines: string[] = [];
  const [lo, hi] = levels(l, 0.02, 0.98), inv = 1 / Math.max(1e-3, hi - lo);
  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor(r * ch), y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((r + 1) * ch)));
    let line = "";
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c * cw), x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((c + 1) * cw)));
      let s = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += l[y * img.width + x]; n++; }
      const v = 1 - curve(clamp01((s / n - lo) * inv), 0.3); // dark -> dense
      line += ramp[Math.min(ramp.length - 1, (v * ramp.length) | 0)];
    }
    lines.push(line);
  }
  return { cols, rows, lines };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** cell = glyph advance width in px. JetBrains Mono advance is 0.6em; row height = cell/0.55. */
export function asciiSvg(a: Ascii, o: { ink: string; paper: string; cell: number }): string {
  const cw = o.cell, rh = cw / 0.55, fs = cw / 0.6, W = Math.round(a.cols * cw), H = Math.round(a.rows * rh);
  const rows = a.lines.map((ln, i) => `<text x="0" y="${(i * rh + rh * 0.78).toFixed(2)}" xml:space="preserve">${esc(ln)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${o.paper}"/><g font-family="'JetBrains Mono', monospace" font-size="${fs.toFixed(2)}" fill="${o.ink}" xml:space="preserve">${rows}</g></svg>`;
}

// ---------- develop ----------
/** Subtle brand grade: blend the photo toward a (ink -> muted accent -> paper) tritone, then film grain. */
export function develop(raw: Img, pal: Palette, opts: { grade?: number; grain?: number; seed?: number; ditherScale?: number } = {}): { treated: Uint8Array; dither: Uint8Array } {
  const grade = opts.grade ?? 0.62;
  const ink = hex(pal.ink), paper = hex(pal.paper), acc = hex(pal.accent), fog = hex(pal.fog);
  // muted midtone: mostly the fog/neutral midpoint with a touch of accent so it tints, not paints
  const mid: RGB = [0, 1, 2].map((k) => mix(mix(ink[k], paper[k], 0.5) * 0.5 + fog[k] * 0.5, acc[k], 0.22)) as RGB;
  const lut = gradientLut([{ t: 0, c: ink }, { t: 0.5, c: mid }, { t: 1, c: paper }]);
  const g = applyLut(raw, lut, 0.3, true);
  const out = new Uint8ClampedArray(raw.data.length), a = raw.data, b = g.data;
  for (let i = 0; i < out.length; i += 4) {
    const l = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]; // pull source chroma down so brand colours lead
    for (let k = 0; k < 3; k++) out[i + k] = mix(mix(a[i + k], l, 0.45), b[i + k], grade);
    out[i + 3] = 255;
  }
  const treated = grain({ width: raw.width, height: raw.height, data: out }, opts.grain ?? 0.055, opts.seed ?? 7);
  const dith = dither(raw, pal.ink, pal.paper, { scale: opts.ditherScale ?? 2 });
  return { treated: encodePng(treated), dither: encodePng(dith) };
}
