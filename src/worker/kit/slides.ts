import { patternMarks } from "./pattern";
import { panel } from "./social";
import { iconColours } from "./icons";
import type { Kit } from "./util";
import { contrast, fitMark, fitWrap, paragraph, placeMark, rrect, svgDoc, txt, wrap } from "./util";

const W = 1920, H = 1080, M = 96, G = 24, COL = 122;
const colX = (i: number) => M + i * (COL + G);
const span = (n: number) => n * COL + (n - 1) * G;

export function titleSlide(k: Kit): string {
  const { T, c, input } = k;
  let b = `<rect width="${W}" height="${H}" fill="${c.paper}"/>`;
  const px = colX(7), pw = span(5);
  b += panel(k, px, M, pw, H - 2 * M, 32);
  b += placeMark(k, { x: M, y: M, h: 72, color: c.ink }).svg;
  const maxW = span(6);
  const nm = fitWrap(T.display, input.wordmarkText, maxW, 1, 230, 90);
  const baseName = 640;
  b += txt(T.display, input.wordmarkText, nm.size, { x: M, y: baseName, fill: c.ink }).svg;
  const fit = fitWrap(T.text, input.oneLiner, span(6), 3, 40, 30);
  b += paragraph(T.text, fit.lines, fit.size, { x: M, y: baseName + 96, lead: fit.size * 1.35, fill: c.ink }).svg;
  b += txt(T.mono, input.url, 24, { x: M, y: H - M, fill: c.ink, tracking: 0.02 }).svg;
  return svgDoc(W, H, b);
}

export function contentSlide(k: Kit): string {
  const { T, c, input } = k;
  const pts = (input.points ?? []).slice(0, 3);
  let b = `<rect width="${W}" height="${H}" fill="${c.paper}"/>`;
  if (pts.length >= 2) {
    const fit = fitWrap(T.display, input.oneLiner, span(10), 3, 96, 56);
    const lead = fit.size * 1.08;
    b += placeMark(k, { x: M, y: M, h: 56, color: c.ink }).svg;
    b += paragraph(T.display, fit.lines, fit.size, { x: M, y: 330, lead, fill: c.ink }).svg;
    const cw = pts.length === 3 ? span(4) : span(6);
    const step = pts.length === 3 ? colX(4) - colX(0) : colX(6) - colX(0);
    pts.forEach((p, i) => {
      const x = M + i * step;
      b += `<rect x="${x}" y="640" width="${cw}" height="2" fill="${c.ink}"/>`;
      const f2 = fitWrap(T.text, p, cw - 24, 5, 44, 30);
      b += paragraph(T.text, f2.lines, f2.size, { x, y: 640 + 84, lead: f2.size * 1.35, fill: c.ink }).svg;
    });
    b += txt(T.mono, input.url, 24, { x: M, y: H - M, fill: c.ink, tracking: 0.02 }).svg;
  } else {
    // panel left, text right
    const pw = span(5);
    b += patternPanel(k, M, M, pw, H - 2 * M, 32);
    const tx = colX(6);
    b += txt(T.text, input.name, 34, { x: tx, y: M + 34, fill: c.ink }).svg;
    const fit = fitWrap(T.display, input.oneLiner, span(7), 6, 92, 52);
    const lead = fit.size * 1.1;
    const blockH = (fit.lines.length - 1) * lead + fit.size * 0.72;
    const top = (H - blockH) / 2 + 20;
    b += paragraph(T.display, fit.lines, fit.size, { x: tx, y: top, lead, fill: c.ink }).svg;
    b += txt(T.mono, input.url, 24, { x: tx, y: H - M, fill: c.ink, tracking: 0.02 }).svg;
  }
  return svgDoc(W, H, b);
}

function patternPanel(k: Kit, x: number, y: number, w: number, h: number, r: number): string {
  if (k.input.photos[1] ?? k.input.photos[0]) return panel(k, x, y, w, h, r, k.input.photos[1] ? 1 : 0);
  return rrect(x, y, w, h, r, k.c.fog) + patternMarks(k, x + 24, y + 24, w - 48, h - 48, { cell: 160, color: k.c.paper, accent: k.c.accent, accentAt: [1, 2] });
}

export function bigNumberSlide(k: Kit): string {
  const { T, c, input } = k;
  const bn = input.bigNumber;
  if (!bn) return statementSlide(k);
  let b = `<rect width="${W}" height="${H}" fill="${c.paper}"/>`;
  const col = contrast(c.accent, c.paper) >= 3 ? c.accent : c.ink;
  const fit = fitWrap(T.display, bn.value, span(11), 1, 520, 200);
  const nb = txt(T.display, bn.value, fit.size, { x: M, y: 640, fill: col });
  const lx = Math.max(nb.box.x + nb.box.w + 96, colX(6));
  const lf = fitWrap(T.text, bn.label, W - M - lx, 4, 64, 34);
  b += nb.svg;
  b += paragraph(T.text, lf.lines, lf.size, { x: lx, y: 640 - (lf.lines.length - 1) * lf.size * 1.25, lead: lf.size * 1.25, fill: c.ink }).svg;
  b += placeMark(k, { x: M, y: M, h: 56, color: c.ink }).svg;
  b += txt(T.mono, input.url, 24, { x: M, y: H - M, fill: c.ink, tracking: 0.02 }).svg;
  return svgDoc(W, H, b);
}

export function statementSlide(k: Kit): string {
  const { T, c, input } = k;
  let b = `<rect width="${W}" height="${H}" fill="${c.ink}"/>`;
  const fit = fitWrap(T.display, input.oneLiner, span(10), 4, 132, 64);
  const lead = fit.size * 1.06;
  const markCol = contrast(c.accent, c.ink) >= 3 ? c.accent : c.paper;
  b += placeMark(k, { x: M, y: M, h: 64, color: markCol }).svg;
  const blockH = (fit.lines.length - 1) * lead + fit.size * 0.72;
  b += paragraph(T.display, fit.lines, fit.size, { x: M, y: (H - blockH) / 2 + 70, lead, fill: c.paper }).svg;
  b += txt(T.mono, input.url, 24, { x: M, y: H - M, fill: c.paper, tracking: 0.02 }).svg;
  return svgDoc(W, H, b);
}
export const _u = [iconColours, fitMark, wrap];
