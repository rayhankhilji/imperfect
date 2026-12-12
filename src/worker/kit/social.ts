import { horizontalPiece, embed } from "./logo";
import { patternMarks } from "./pattern";
import { iconColours } from "./icons";
import type { Kit } from "./util";
import { f, fitMark, fitWrap, paragraph, photo, rrect, svgDoc, txt } from "./util";

/** photo cover or accent field with the mark. */
export function panel(k: Kit, x: number, y: number, w: number, h: number, r: number, idx = 0): string {
  const p = k.input.photos[idx];
  if (p) return photo(k, p.treated, x, y, w, h, r);
  const { bg, fg } = iconColours(k);
  return (
    rrect(x, y, w, h, r, bg) +
    fitMark(k, { cx: x + w / 2, cy: y + h / 2, size: Math.min(w, h) * 0.5, color: fg })
  );
}

export function ogSvg(k: Kit): string {
  const W = 1200, H = 630, M = 64;
  const { T, c } = k;
  const pw = 448;
  const px = W - M - pw;
  let body = `<rect width="${W}" height="${H}" fill="${c.paper}"/>`;
  body += panel(k, px, M, pw, H - 2 * M, 28);
  const lock = embed(horizontalPiece(k, c.ink), M, M, { h: 52 });
  body += lock.svg;
  const maxW = px - M - 56;
  const fit = fitWrap(T.display, k.input.oneLiner, maxW, 5, 60, 34);
  const lead = fit.size * 1.1;
  const lastBase = H - M - 64;
  const p = paragraph(T.display, fit.lines, fit.size, { x: M, y: lastBase - (fit.lines.length - 1) * lead, lead, fill: c.ink });
  body += p.svg;
  body += txt(T.mono, k.input.url, 22, { x: M, y: H - M, fill: c.ink, tracking: 0.02 }).svg;
  return svgDoc(W, H, body);
}

function banner(k: Kit, W: number, H: number, o: { patW: number; textX: number; panelX: number; mark: number; maxLines: number; start: number; min: number; cell: number }): string {
  const { T, c } = k;
  let body = `<rect width="${W}" height="${H}" fill="${c.paper}"/>`;
  body += patternMarks(k, 0, 0, o.patW, H, { cell: o.cell, color: c.fog });
  // the pattern is calm decoration; avatar overlaps here
  body += panel(k, o.panelX, 0, W - o.panelX, H, 0);
  const lock = embed(horizontalPiece(k, c.ink), o.textX, 0, { h: o.mark });
  const maxW = o.panelX - o.textX - 64;
  const fit = fitWrap(T.display, k.input.oneLiner, maxW, o.maxLines, o.start, o.min);
  const lead = fit.size * 1.12;
  const blockH = lock.h + 44 + fit.size * 0.72 + (fit.lines.length - 1) * lead;
  const top = (H - blockH) / 2;
  body += embed(horizontalPiece(k, c.ink), o.textX, top, { h: o.mark }).svg;
  body += paragraph(T.display, fit.lines, fit.size, { x: o.textX, y: top + lock.h + 44 + fit.size * 0.72, lead, fill: c.ink }).svg;
  return svgDoc(W, H, body);
}

export const xHeaderSvg = (k: Kit) =>
  banner(k, 1500, 500, { patW: 440, textX: 520, panelX: 1100, mark: 84, maxLines: 4, start: 40, min: 26, cell: 110 });
export const linkedinSvg = (k: Kit) =>
  banner(k, 1584, 396, { patW: 340, textX: 420, panelX: 1190, mark: 64, maxLines: 3, start: 34, min: 24, cell: 90 });
export const _f = f;
