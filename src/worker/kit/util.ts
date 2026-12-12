import type { Box, KitInput, T, TextFn } from "./types";

export const f = (n: number) => String(Math.round(n * 100) / 100);
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- colour ----------
export function rgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function lum(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export const ratio = (a: string, b: string) => (Math.round(contrast(a, b) * 10) / 10).toFixed(1);
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

// ---------- path bounds ----------
export function pathBounds(d: string): Box | null {
  const tok = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
  if (!tok) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  let i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = "";
  const num = () => parseFloat(tok[i++]);
  const quad = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => {
    for (let s = 1; s <= 10; s++) {
      const t = s / 10, u = 1 - t;
      add(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2);
    }
  };
  const cubic = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    for (let s = 1; s <= 12; s++) {
      const t = s / 12, u = 1 - t;
      add(
        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      );
    }
  };
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === "Z") { cx = sx; cy = sy; continue; }
    if (C === "M" || C === "L") {
      let x = num(), y = num();
      if (rel) { x += cx; y += cy; }
      cx = x; cy = y; add(x, y);
      if (C === "M") { sx = x; sy = y; cmd = rel ? "l" : "L"; }
    } else if (C === "H") { let x = num(); if (rel) x += cx; cx = x; add(cx, cy); }
    else if (C === "V") { let y = num(); if (rel) y += cy; cy = y; add(cx, cy); }
    else if (C === "Q") {
      let x1 = num(), y1 = num(), x = num(), y = num();
      if (rel) { x1 += cx; y1 += cy; x += cx; y += cy; }
      quad(cx, cy, x1, y1, x, y); cx = x; cy = y;
    } else if (C === "C") {
      let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
      if (rel) { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
      cubic(cx, cy, x1, y1, x2, y2, x, y); cx = x; cy = y;
    } else { i++; } // unsupported command: skip token
  }
  if (!isFinite(minX)) return null;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// ---------- kit context ----------
export interface Kit {
  input: KitInput;
  T: T;
  /** tight bbox of the mark's drawn geometry, in 240-unit space */
  mb: Box;
  mbSmall: Box;
  c: { ink: string; paper: string; fog: string; accent: string };
  uid: (p?: string) => string;
}
export const FULL: Box = { x: 0, y: 0, w: 240, h: 240 };
export function makeKit(input: KitInput, boxes?: { mb?: Box; mbSmall?: Box }): Kit {
  let n = 0;
  return {
    input,
    T: input.T,
    mb: boxes?.mb ?? FULL,
    mbSmall: boxes?.mbSmall ?? boxes?.mb ?? FULL,
    c: {
      ink: input.palette.ink.hex,
      paper: input.palette.paper.hex,
      fog: input.palette.fog.hex,
      accent: input.palette.accent.hex,
    },
    uid: (p = "u") => `${p}${++n}`,
  };
}

// ---------- svg ----------
export function svgDoc(w: number, h: number, body: string, opts: { bg?: string; viewBox?: string } = {}): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${f(w)}" height="${f(h)}" viewBox="${opts.viewBox ?? `0 0 ${f(w)} ${f(h)}`}">` +
    (opts.bg ? `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="${opts.bg}"/>` : "") +
    dedupeAttrs(body) +
    `</svg>`
  );
}

/** resvg rejects a tag with a repeated attribute: keep the first of each. */
export function dedupeAttrs(svg: string): string {
  return svg.replace(/<[a-zA-Z][\w:-]*\s[^>]*>/g, (tag) => {
    const seen = new Set<string>();
    return tag.replace(/\s([\w:-]+)="[^"]*"/g, (m, name) => (seen.has(name) ? "" : (seen.add(name), m)));
  });
}

const KEEP_ROOT = /\b(fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-miterlimit|fill-rule|clip-rule|color|opacity|style)="[^"]*"/g;

/** Strip outer <svg>, keep presentation attrs on a wrapper <g>, resolve currentColor. */
export function markInner(svg: string, color: string): string {
  const open = svg.match(/<svg\b[^>]*>/i);
  let attrs = "";
  let inner = svg;
  if (open) {
    attrs = (open[0].match(KEEP_ROOT) ?? []).join(" ");
    inner = svg.slice(svg.indexOf(open[0]) + open[0].length).replace(/<\/svg>\s*$/i, "");
  }
  const g = attrs ? `<g ${attrs}>${inner}</g>` : inner;
  return g.replace(/currentColor/gi, color);
}

/** Wireframe version: fills become hairline strokes. */
export function outlineInner(svg: string, color: string, sw: number): string {
  const s = markInner(svg, "__C__")
    // elements whose fill becomes a stroke lose their own stroke attrs first (no duplicate attributes)
    .replace(/<[a-zA-Z]+\b[^>]*fill="__C__"[^>]*>/g, (tag) => tag.replace(/\s(stroke|stroke-width|stroke-linejoin)="[^"]*"/g, ""))
    .replace(/fill="__C__"/g, `fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"`)
    .replace(/fill:\s*__C__/g, `fill:none;stroke:${color};stroke-width:${sw}`)
    .replace(/stroke="__C__"/g, `stroke="${color}"`)
    .replace(/__C__/g, color);
  return s;
}

/** Place the mark's tight bbox at x,y with height h (or width w). Returns svg + resulting size. */
export function placeMark(
  k: Kit,
  o: { x: number; y: number; h?: number; w?: number; color: string; small?: boolean; outline?: number },
): { svg: string; w: number; h: number } {
  const useSmall = o.small && k.input.mark.smallSvg;
  const src = useSmall ? k.input.mark.smallSvg! : k.input.mark.svg;
  const b = useSmall ? k.mbSmall : k.mb;
  const s = o.h != null ? o.h / b.h : o.w! / b.w;
  const w = b.w * s, h = b.h * s;
  const inner = o.outline ? outlineInner(src, o.color, o.outline / s) : markInner(src, o.color);
  return {
    svg: `<g transform="translate(${f(o.x - b.x * s)} ${f(o.y - b.y * s)}) scale(${s.toFixed(5)})">${inner}</g>`,
    w,
    h,
  };
}

/** Fit the mark inside a square (size) centred on cx,cy. */
export function fitMark(k: Kit, o: { cx: number; cy: number; size: number; color: string; small?: boolean }): string {
  const useSmall = o.small && k.input.mark.smallSvg;
  const b = useSmall ? k.mbSmall : k.mb;
  const long = Math.max(b.w, b.h);
  const s = o.size / long;
  return placeMark(k, { x: o.cx - (b.w * s) / 2, y: o.cy - (b.h * s) / 2, h: b.h * s, color: o.color, small: o.small }).svg;
}

// ---------- text ----------
export interface TextOut {
  svg: string;
  /** ink bounds in absolute coordinates */
  box: Box;
  advance: number;
  m: ReturnType<TextFn>;
}
export function ink(d: string, fallbackW: number, size: number): Box {
  return pathBounds(d) ?? { x: 0, y: -size * 0.7, w: fallbackW, h: size * 0.7 };
}
/**
 * Draw outlined text with its baseline at y. Alignment uses INK bounds (not advance),
 * so optical edges land exactly on the grid.
 */
export function txt(
  fn: TextFn,
  str: string,
  size: number,
  o: { x: number; y: number; fill: string; anchor?: "start" | "middle" | "end"; tracking?: number; opacity?: number; advanceAlign?: boolean },
): TextOut {
  const m = fn(str, size, o.tracking != null ? { tracking: o.tracking } : undefined);
  const b = ink(m.d, m.width, size);
  const anchor = o.anchor ?? "start";
  const left = anchor === "start" ? o.x : anchor === "middle" ? o.x - b.w / 2 : o.x - b.w;
  const tx = o.advanceAlign ? o.x : left - b.x;
  return {
    svg: `<path transform="translate(${f(tx)} ${f(o.y)})" d="${m.d}" fill="${o.fill}"${o.opacity != null ? ` fill-opacity="${o.opacity}"` : ""}/>`,
    box: { x: left, y: o.y + b.y, w: b.w, h: b.h },
    advance: m.width,
    m,
  };
}

/** Greedy word wrap using real advance widths. */
export function wrap(fn: TextFn, str: string, size: number, maxW: number, tracking?: number): string[] {
  const words = str.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (!cur || fn(t, size, tracking != null ? { tracking } : undefined).width <= maxW) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Shrink size until the wrapped text fits maxLines (and each line fits maxW). */
export function fitWrap(fn: TextFn, str: string, maxW: number, maxLines: number, start: number, min: number, tracking?: number) {
  let size = start;
  for (;;) {
    const lines = wrap(fn, str, size, maxW, tracking);
    const widest = Math.max(...lines.map((l) => fn(l, size, tracking != null ? { tracking } : undefined).width));
    if ((lines.length <= maxLines && widest <= maxW + 0.5) || size <= min) return { lines, size };
    size = Math.max(min, Math.floor(size * 0.94));
  }
}
/** Draw wrapped lines; returns svg + the y of the last baseline + bottom of last line. */
export function paragraph(
  fn: TextFn,
  lines: string[],
  size: number,
  o: { x: number; y: number; lead: number; fill: string; tracking?: number; anchor?: "start" | "middle" | "end" },
) {
  let svg = "";
  let last = o.y;
  let widest = 0;
  lines.forEach((l, i) => {
    const t = txt(fn, l, size, { x: o.x, y: o.y + i * o.lead, fill: o.fill, tracking: o.tracking, anchor: o.anchor, advanceAlign: (o.anchor ?? "start") === "start" });
    svg += t.svg;
    last = o.y + i * o.lead;
    widest = Math.max(widest, t.box.w);
  });
  return { svg, lastBaseline: last, widest };
}

export function rrect(x: number, y: number, w: number, h: number, r: number, fill: string, extra = ""): string {
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}" ${extra}/>`;
}

/** Image cover-fitted into a rounded rect. */
export function photo(
  k: Kit,
  href: string,
  x: number, y: number, w: number, h: number, r: number,
  o: { pixelated?: boolean } = {},
): string {
  const id = k.uid("clip");
  return (
    `<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}"/></clipPath>` +
    `<image x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"` +
    (o.pixelated ? ` image-rendering="optimizeSpeed"` : "") +
    ` href="${href}"/>`
  );
}

export function bestOn(bg: string, a: string, b: string): string {
  return contrast(a, bg) >= contrast(b, bg) ? a : b;
}

export function hasUpper(s: string) {
  return /[A-Z]/.test(s);
}

/** Pretty font name from a registry id: "inter-tight" -> "Inter Tight". */
export function fontLabel(id: string): string {
  return id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
