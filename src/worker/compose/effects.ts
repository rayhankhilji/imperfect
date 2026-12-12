// Pixel effects for image layers. Pure JS on RGBA (workerd-safe, typed arrays only).
import type { Effect } from "../../shared/studio";
import { hex, type Img, type RGB } from "../photo/treat";

const clamp = (v: number, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function xorshift(seed: number) {
  let s = (seed | 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}

function lumaPlane(img: Img): Float32Array {
  const n = img.width * img.height, d = img.data, l = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) l[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
  return l;
}

/** Percentile auto-levels so every treatment uses the full tonal range. Returns [lo, hi]. */
function levels(l: Float32Array, loP = 0.015, hiP = 0.985): [number, number] {
  const hist = new Uint32Array(256);
  for (let i = 0; i < l.length; i++) hist[Math.min(255, (l[i] * 255) | 0)]++;
  let acc = 0, lo = 0, hi = 255;
  const a = l.length * loP, b = l.length * hiP;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= a) { lo = i; break; } }
  acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= b) { hi = i; break; } }
  if (hi - lo < 24) { lo = Math.max(0, lo - 12); hi = Math.min(255, hi + 12); }
  return [lo / 255, hi / 255];
}

/** Luma, auto-levelled to 0..1, with a gentle S-curve for punch. */
function tone(img: Img, contrast = 0.35): Float32Array {
  const l = lumaPlane(img), [lo, hi] = levels(l), inv = 1 / Math.max(1e-3, hi - lo);
  for (let i = 0; i < l.length; i++) {
    const t = clamp((l[i] - lo) * inv, 0, 1), s = t * t * (3 - 2 * t);
    l[i] = t + (s - t) * contrast;
  }
  return l;
}

function out(img: Img): Img { return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data.length) }; }

function lut(stops: string[]): Uint8Array {
  const cols = stops.map(hex), t = new Uint8Array(256 * 3), n = cols.length - 1;
  for (let i = 0; i < 256; i++) {
    const p = (i / 255) * n, k = Math.min(n - 1, p | 0), c = mixc(cols[k], cols[k + 1], p - k);
    t[i * 3] = c[0]; t[i * 3 + 1] = c[1]; t[i * 3 + 2] = c[2];
  }
  return t;
}

export function gradientMap(img: Img, stops: string[]): Img {
  if (stops.length < 2) stops = [stops[0] ?? "#000000", "#ffffff"];
  const l = tone(img), t = lut(stops), o = out(img), d = o.data;
  for (let i = 0; i < l.length; i++) {
    const k = ((l[i] * 255 + 0.5) | 0) * 3, p = i * 4;
    d[p] = t[k]; d[p + 1] = t[k + 1]; d[p + 2] = t[k + 2]; d[p + 3] = 255;
  }
  return o;
}

export const duotone = (img: Img, c: [string, string]) => gradientMap(img, [c[0], c[1]]);
export const tritone = (img: Img, c: [string, string, string]) => gradientMap(img, [c[0], c[1], c[2]]);

function boxBlurPlane(src: Float32Array, w: number, h: number, r: number): Float32Array {
  r = Math.max(0, Math.round(r));
  if (r < 1) return src;
  let a = src, b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    // horizontal
    for (let y = 0; y < h; y++) {
      const row = y * w; let acc = 0;
      for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[row + x] = acc / (2 * r + 1);
        acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    // vertical
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = acc / (2 * r + 1);
        acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a === src ? src : a;
}

/** Fast 3-pass box blur on RGB (approximates gaussian). */
export function blur(img: Img, radius: number): Img {
  const { width: w, height: h } = img, r = Math.max(0, radius);
  if (r < 0.5) return img;
  const o = out(img);
  const plane = new Float32Array(w * h);
  for (let k = 0; k < 3; k++) {
    for (let i = 0, p = k; i < plane.length; i++, p += 4) plane[i] = img.data[p];
    const bl = boxBlurPlane(plane.slice(), w, h, r / 1.7);
    for (let i = 0, p = k; i < plane.length; i++, p += 4) o.data[p] = bl[i];
  }
  for (let p = 3; p < o.data.length; p += 4) o.data[p] = 255;
  return o;
}

/** Floyd–Steinberg to two colours. scale = size of one dither pixel. */
export function dither(img: Img, colors: [string, string], scale = 2): Img {
  const s = Math.max(1, Math.round(scale)), { width: W, height: H } = img;
  const w = Math.max(1, Math.ceil(W / s)), h = Math.max(1, Math.ceil(H / s));
  // box-downsample luma to the dither grid
  const l0 = tone(img, 0.5), l = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0, n = 0;
    for (let yy = y * s; yy < Math.min(H, y * s + s); yy++) for (let xx = x * s; xx < Math.min(W, x * s + s); xx++) { a += l0[yy * W + xx]; n++; }
    l[y * w + x] = a / Math.max(1, n);
  }
  const bits = new Uint8Array(w * h), err = new Float32Array(l);
  for (let y = 0; y < h; y++) {
    const ltr = (y & 1) === 0;
    for (let xi = 0; xi < w; xi++) {
      const x = ltr ? xi : w - 1 - xi, i = y * w + x, v = err[i], q = v >= 0.5 ? 1 : 0, e = v - q, dx = ltr ? 1 : -1;
      bits[i] = q;
      if (x + dx >= 0 && x + dx < w) err[i + dx] += e * 7 / 16;
      if (y + 1 < h) {
        if (x - dx >= 0 && x - dx < w) err[i + w - dx] += e * 3 / 16;
        err[i + w] += e * 5 / 16;
        if (x + dx >= 0 && x + dx < w) err[i + w + dx] += e * 1 / 16;
      }
    }
  }
  const A = hex(colors[0]), B = hex(colors[1]), o = out(img), d = o.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = bits[((y / s) | 0) * w + ((x / s) | 0)] ? B : A, p = (y * W + x) * 4;
    d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
  }
  return o;
}

export function threshold(img: Img, colors: [string, string], at = 0.5): Img {
  const l = tone(img, 0.2), A = hex(colors[0]), B = hex(colors[1]), o = out(img), d = o.data;
  for (let i = 0; i < l.length; i++) {
    const c = l[i] >= at ? B : A, p = i * 4;
    d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
  }
  return o;
}

/** Rotated round-dot screen: dot radius follows darkness; crisp (1px AA edge). */
export function halftone(img: Img, color: string, bg: string, cell = 10, angle = 30): Img {
  const { width: w, height: h } = img, cs = Math.max(3, cell);
  const fg = hex(color), bgc = hex(bg), o = out(img), d = o.data;
  const l = boxBlurPlane(tone(img, 0.4), w, h, cs * 0.3);
  const a = (angle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // rotate into screen space
    const u = x * ca + y * sa, v = -x * sa + y * ca;
    const cu = (Math.floor(u / cs) + 0.5) * cs, cv = (Math.floor(v / cs) + 0.5) * cs;
    // back to image space to sample tone at the cell centre
    const sx = cu * ca - cv * sa, sy = cu * sa + cv * ca;
    const ix = sx < 0 ? 0 : sx >= w ? w - 1 : sx | 0, iy = sy < 0 ? 0 : sy >= h ? h - 1 : sy | 0;
    const dark = 1 - l[iy * w + ix];
    const r = cs * 0.72 * Math.sqrt(dark); // sqrt: area ~ darkness; 0.72 lets heavy darks merge
    const dist = Math.hypot(u - cu, v - cv);
    const cov = clamp(r - dist + 0.5, 0, 1);
    const p = (y * w + x) * 4;
    d[p] = bgc[0] + (fg[0] - bgc[0]) * cov; d[p + 1] = bgc[1] + (fg[1] - bgc[1]) * cov; d[p + 2] = bgc[2] + (fg[2] - bgc[2]) * cov; d[p + 3] = 255;
  }
  return o;
}

export function posterize(img: Img, levelsN: number, colors?: string[]): Img {
  const n = Math.max(2, Math.min(8, Math.round(levelsN))), o = out(img), d = o.data, s = img.data;
  const pal = colors && colors.length ? colors.map(hex) : null;
  for (let p = 0; p < s.length; p += 4) {
    let r: number, g: number, b: number;
    if (pal) {
      // nearest palette colour (perceptual-ish weights)
      let best = 0, bd = Infinity;
      for (let k = 0; k < pal.length; k++) {
        const dr = s[p] - pal[k][0], dg = s[p + 1] - pal[k][1], db = s[p + 2] - pal[k][2];
        const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (dd < bd) { bd = dd; best = k; }
      }
      [r, g, b] = pal[best];
    } else {
      const q = (v: number) => Math.round((v / 255) * (n - 1)) * (255 / (n - 1));
      r = q(s[p]); g = q(s[p + 1]); b = q(s[p + 2]);
    }
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
  }
  return o;
}

/** Film grain: luminance-weighted (strongest in mids), slightly clumped, gaussian-ish. */
export function grain(img: Img, amount: number, seed = 7): Img {
  const { width: w, height: h } = img, o = out(img), d = o.data, s = img.data, rnd = xorshift(seed * 2654435761);
  const n = new Float32Array(w * h);
  for (let i = 0; i < n.length; i++) n[i] = rnd() + rnd() + rnd() - 1.5;
  const amp = Math.max(0, amount) * 90;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4;
    const g = (n[i] * 0.65 + (x > 0 ? n[i - 1] : 0) * 0.35) * amp;
    const lum = (s[p] * 0.3 + s[p + 1] * 0.59 + s[p + 2] * 0.11) / 255, wgt = 0.35 + 1.3 * (1 - Math.abs(lum - 0.5) * 1.6 > 0 ? 1 - Math.abs(lum - 0.5) * 1.6 : 0);
    d[p] = s[p] + g * wgt; d[p + 1] = s[p + 1] + g * wgt; d[p + 2] = s[p + 2] + g * wgt; d[p + 3] = 255;
  }
  return o;
}

export function applyEffect(img: Img, e: Effect | undefined): Img {
  if (!e) return img;
  switch (e.type) {
    case "dither": return dither(img, e.colors, e.scale ?? 2);
    case "duotone": return duotone(img, e.colors);
    case "tritone": return tritone(img, e.colors);
    case "gradientMap": return gradientMap(img, e.colors);
    case "halftone": return halftone(img, e.color, e.bg, e.cell ?? 10, e.angle ?? 30);
    case "posterize": return posterize(img, e.levels, e.colors);
    case "threshold": return threshold(img, e.colors, e.at ?? 0.5);
    case "grain": return grain(img, e.amount);
    case "blur": return blur(img, e.radius);
    default: return img;
  }
}
