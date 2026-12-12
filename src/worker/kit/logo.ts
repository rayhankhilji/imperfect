import type { Kit } from "./util";
import { f, hasUpper, ink, placeMark, svgDoc } from "./util";

export type Variant = "ink" | "paper" | "accent";
export const variantColour = (k: Kit, v: Variant) => k.c[v];

export interface Piece {
  w: number;
  h: number;
  /** drawn with its top-left at 0,0 */
  inner: string;
}

/** Scale and place a piece: give h or w. */
export function embed(p: Piece, x: number, y: number, o: { h?: number; w?: number }): { svg: string; w: number; h: number } {
  const s = o.h != null ? o.h / p.h : o.w! / p.w;
  return { svg: `<g transform="translate(${f(x)} ${f(y)}) scale(${s.toFixed(5)})">${p.inner}</g>`, w: p.w * s, h: p.h * s };
}
export function pieceSvg(p: Piece): string {
  return svgDoc(p.w, p.h, p.inner);
}

const WM = 100; // master wordmark size in px

export function wordmarkPiece(k: Kit, color: string): Piece {
  const m = k.T.display(k.input.wordmarkText, WM);
  const b = ink(m.d, m.width, WM);
  return {
    w: b.w,
    h: b.h,
    inner: `<path transform="translate(${f(-b.x)} ${f(-b.y)})" d="${m.d}" fill="${color}"/>`,
  };
}

export function symbolPiece(k: Kit, color: string): Piece {
  const p = placeMark(k, { x: 0, y: 0, h: k.mb.h, color });
  return { w: p.w, h: p.h, inner: p.svg };
}

/** optical centre line of the wordmark, measured up from the baseline */
function opticalCentre(k: Kit, text: string, cap: number, xh: number): number {
  if (hasUpper(text)) return cap / 2;
  return xh / 2 + (cap - xh) * 0.25;
}

export function horizontalPiece(k: Kit, color: string): Piece {
  const m = k.T.display(k.input.wordmarkText, WM);
  const b = ink(m.d, m.width, WM);
  const cap = m.capHeight;
  const xh = m.xHeight ?? cap * 0.72;
  const H = cap * 2.5;
  const mw = (H * k.mb.w) / k.mb.h;
  const gap = mw * 0.35;
  const yc = -opticalCentre(k, k.input.wordmarkText, cap, xh); // baseline = 0
  const markTop = yc - H / 2;
  const top = Math.min(markTop, b.y);
  const bottom = Math.max(markTop + H, b.y + b.h);
  const right = mw + gap + b.w;
  const mk = placeMark(k, { x: 0, y: markTop - top, h: H, color });
  return {
    w: right,
    h: bottom - top,
    inner: mk.svg + `<path transform="translate(${f(mw + gap - b.x)} ${f(-top)})" d="${m.d}" fill="${color}"/>`,
  };
}

export function stackedPiece(k: Kit, color: string): Piece {
  const m = k.T.display(k.input.wordmarkText, WM);
  const b = ink(m.d, m.width, WM);
  const cap = m.capHeight;
  const H = Math.min(Math.max(b.w * 0.42, cap * 2.8), cap * 5.2);
  const mw = (H * k.mb.w) / k.mb.h;
  const gap = H * 0.26;
  const W = Math.max(mw, b.w);
  const mk = placeMark(k, { x: (W - mw) / 2, y: 0, h: H, color });
  const ty = H + gap - b.y;
  return {
    w: W,
    h: H + gap + b.h,
    inner: mk.svg + `<path transform="translate(${f((W - b.w) / 2 - b.x)} ${f(ty)})" d="${m.d}" fill="${color}"/>`,
  };
}

export const symbolSvg = (k: Kit, v: Variant) => pieceSvg(symbolPiece(k, k.c[v]));
export const wordmarkSvg = (k: Kit, v: Variant) => pieceSvg(wordmarkPiece(k, k.c[v]));
export const horizontalSvg = (k: Kit, v: Variant) => pieceSvg(horizontalPiece(k, k.c[v]));
export const stackedSvg = (k: Kit, v: Variant) => pieceSvg(stackedPiece(k, k.c[v]));
