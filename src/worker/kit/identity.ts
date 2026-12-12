import { stackedPiece, horizontalPiece, wordmarkPiece, embed } from "./logo";
import { iconColours } from "./icons";
import { patternMarks } from "./pattern";
import type { Kit } from "./util";
import {
  bestOn, contrast, f, fitMark, fitWrap, fontLabel, markInner, mix, outlineInner, paragraph, photo,
  placeMark, ratio, rrect, svgDoc, txt, wrap,
} from "./util";

const W = 4800, H = 3200, M = 96, G = 48, R = 40, P = 72;
const CW = (W - 2 * M - 5 * G) / 6;
const CH = (H - 2 * M - 3 * G) / 4;
const tile = (c: number, r: number, cs: number, rs: number) => ({
  x: M + c * (CW + G),
  y: M + r * (CH + G),
  w: cs * CW + (cs - 1) * G,
  h: rs * CH + (rs - 1) * G,
});
type Tile = ReturnType<typeof tile>;

function label(k: Kit, t: Tile, text: string, fill: string): string {
  return txt(k.T.mono, text, 34, { x: t.x + P, y: t.y + P + 26, fill, tracking: 0.06 }).svg;
}

/** Smallest scrim alpha so paper-on-(white*(1-a)+ink*a) reaches the target even on a pure white photo. */
export function scrimAlpha(k: Kit, target = 4.5): number {
  for (let a = 0; a <= 1.0001; a += 0.05) {
    if (contrast(k.c.paper, mix("#FFFFFF", k.c.ink, a)) >= target) return Math.min(1, a);
  }
  return 1;
}

function gridInner(k: Kit, color: string): string {
  return markInner(k.input.mark.gridSvg, color);
}

// ---------- tiles ----------
function tileMarkGrid(k: Kit, t: Tile): string {
  let s = rrect(t.x, t.y, t.w, t.h, R, k.c.paper);
  s += label(k, t, "01 Mark", k.c.ink);
  const top = t.y + 190;
  const size = Math.min(t.w - 2 * P, t.y + t.h - P - top);
  const gx = t.x + (t.w - size) / 2, gy = top;
  const sc = size / 240;
  const cid = k.uid("clip");
  s += `<clipPath id="${cid}"><rect width="240" height="240"/></clipPath>`;
  s += `<g transform="translate(${f(gx)} ${f(gy)}) scale(${sc.toFixed(5)})"><g clip-path="url(#${cid})">${gridInner(k, k.c.fog)}</g>${markInner(k.input.mark.svg, k.c.ink)}</g>`;
  return s;
}

function tileWordmark(k: Kit, t: Tile): string {
  let s = rrect(t.x, t.y, t.w, t.h, R, k.c.ink);
  const wm = wordmarkPiece(k, k.c.paper);
  const maxW = t.w - 2 * P - 120, maxH = t.h * 0.34;
  const sc = Math.min(maxW / wm.w, maxH / wm.h);
  const e = embed(wm, t.x + (t.w - wm.w * sc) / 2, t.y + (t.h - wm.h * sc) / 2, { h: wm.h * sc });
  return s + e.svg;
}

function tileAccentMark(k: Kit, t: Tile): string {
  const fg = bestOn(k.c.accent, k.c.paper, k.c.ink);
  return rrect(t.x, t.y, t.w, t.h, R, k.c.accent) + fitMark(k, { cx: t.x + t.w / 2, cy: t.y + t.h / 2, size: t.w * 0.5, color: fg });
}

function tileStacked(k: Kit, t: Tile): string {
  const st = stackedPiece(k, k.c.ink);
  const sc = Math.min((t.w - 2 * P - 80) / st.w, (t.h - 2 * P - 80) / st.h);
  const e = embed(st, t.x + (t.w - st.w * sc) / 2, t.y + (t.h - st.h * sc) / 2, { w: st.w * sc });
  return rrect(t.x, t.y, t.w, t.h, R, k.c.paper) + e.svg;
}

function tileLockupPhoto(k: Kit, t: Tile): string {
  const p = k.input.photos[0];
  if (!p) {
    const lk = horizontalPiece(k, k.c.paper);
    const pad = 40;
    const w = t.w - 2 * P - 140;
    const e = embed(lk, t.x + P + 70, t.y + t.h / 2 - ((w * lk.h) / lk.w) / 2, { w });
    const avoid = { x: e.svg ? t.x + P + 70 - pad : 0, y: t.y + t.h / 2 - e.h / 2 - pad - 40, w: e.w + 2 * pad, h: e.h + 2 * pad + 80 };
    let s = rrect(t.x, t.y, t.w, t.h, R, k.c.ink);
    s += patternMarks(k, t.x + P, t.y + P, t.w - 2 * P, t.h - 2 * P, { cell: 232, color: mix(k.c.ink, k.c.paper, 0.2), avoid });
    return s + e.svg;
  }
  let s = photo(k, p.treated, t.x, t.y, t.w, t.h, R);
  const a = scrimAlpha(k);
  const id = k.uid("scrim");
  const gh = 480;
  const gid = k.uid("clip");
  s += `<clipPath id="${gid}"><rect x="${f(t.x)}" y="${f(t.y)}" width="${f(t.w)}" height="${f(t.h)}" rx="${R}"/></clipPath>`;
  s += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.c.ink}" stop-opacity="0"/><stop offset="0.45" stop-color="${k.c.ink}" stop-opacity="${f(a)}"/><stop offset="1" stop-color="${k.c.ink}" stop-opacity="${f(a)}"/></linearGradient>`;
  s += `<rect clip-path="url(#${gid})" x="${f(t.x)}" y="${f(t.y + t.h - gh)}" width="${f(t.w)}" height="${gh}" fill="url(#${id})"/>`;
  const lk = horizontalPiece(k, k.c.paper);
  const e = embed(lk, t.x + P, 0, { h: 150 });
  s += embed(lk, t.x + P, t.y + t.h - P - e.h, { h: 150 }).svg;
  return s;
}

function tilePalette(k: Kit, t: Tile): string {
  const { T, c, input } = k;
  let s = rrect(t.x, t.y, t.w, t.h, R, c.paper) + label(k, t, "02 Colour", c.ink);
  const gap = 24;
  const cw = (t.w - 2 * P - 3 * gap) / 4;
  const cy = t.y + 160, chH = t.y + t.h - P - cy;
  const roles: [string, { hex: string; name: string }, string][] = [
    ["ink", input.palette.ink, c.paper],
    ["paper", input.palette.paper, c.ink],
    ["fog", input.palette.fog, c.paper],
    ["accent", input.palette.accent, c.paper],
  ];
  roles.forEach(([role, col, against], i) => {
    const x = t.x + P + i * (cw + gap);
    s += rrect(x, cy, cw, chH, 24, col.hex, role === "paper" ? `stroke="${c.fog}" stroke-width="3"` : "");
    const fg = bestOn(col.hex, c.ink, c.paper);
    const nameFit = fitWrap(T.display, col.name, cw - 48, 2, 44, 28);
    const ny = cy + chH - 48 - 34 - 34 - 20;
    const lead = nameFit.size * 1.08;
    s += paragraph(T.display, nameFit.lines, nameFit.size, { x: x + 24, y: cy + 70 + nameFit.size * 0.7, lead, fill: fg }).svg;
    s += txt(T.mono, col.hex.toUpperCase(), 30, { x: x + 24, y: cy + chH - 24 - 36 - 22, fill: fg, tracking: 0.02 }).svg;
    s += txt(T.mono, `${role} ${ratio(col.hex, against)}:1`, 24, { x: x + 24, y: cy + chH - 24, fill: fg, tracking: 0.02 }).svg;
    void ny;
  });
  return s;
}

function tileType(k: Kit, t: Tile): string {
  const { T, c, input } = k;
  let s = rrect(t.x, t.y, t.w, t.h, R, c.paper) + label(k, t, "03 Type", c.ink);
  const x0 = t.x + P;
  const big = txt(T.display, "Aa", 700, { x: x0, y: t.y + 730, fill: c.ink });
  s += big.svg;
  const f1 = `${fontLabel(input.type.display)} ${input.type.weight}`;
  s += txt(T.mono, f1, 30, { x: x0, y: t.y + 800, fill: c.ink, tracking: 0.04 }).svg;
  const rx = t.x + t.w - P - 330;
  s += txt(T.text, "Aa", 240, { x: rx, y: t.y + 440, fill: c.ink }).svg;
  s += txt(T.mono, fontLabel(input.type.text), 30, { x: rx, y: t.y + 510, fill: c.ink, tracking: 0.04 }).svg;
  s += txt(T.mono, "Aa", 240, { x: rx, y: t.y + 730, fill: c.ink }).svg;
  s += txt(T.mono, fontLabel(input.type.mono), 30, { x: rx, y: t.y + 800, fill: c.ink, tracking: 0.04 }).svg;
  s += `<rect x="${f(x0)}" y="${f(t.y + 900)}" width="${f(t.w - 2 * P)}" height="2" fill="${c.ink}"/>`;
  const nm = fitWrap(T.display, input.name, t.w - 2 * P, 1, 120, 60);
  s += txt(T.display, input.name, nm.size, { x: x0, y: t.y + 1060, fill: c.ink }).svg;
  const bf = fitWrap(T.text, input.oneLiner, t.w - 2 * P, 4, 62, 34);
  s += paragraph(T.text, bf.lines, bf.size, { x: x0, y: t.y + 1170, lead: bf.size * 1.36, fill: c.ink }).svg;
  s += txt(T.mono, input.url, 30, { x: x0, y: t.y + t.h - P, fill: c.ink, tracking: 0.04 }).svg;
  return s;
}

function tilePhoto(k: Kit, t: Tile, idx: number, dither = false): string {
  const p = k.input.photos[idx];
  if (p) return photo(k, dither ? p.dither : p.treated, t.x, t.y, t.w, t.h, R, { pixelated: dither });
  if (dither) {
    // no photo: wireframe mark on ink
    const size = t.w * 0.56;
    const b = k.mb, s = size / Math.max(b.w, b.h);
    const inner = placeMark(k, { x: t.x + (t.w - b.w * s) / 2, y: t.y + (t.h - b.h * s) / 2, h: b.h * s, color: k.c.paper, outline: 2.5 }).svg;
    return rrect(t.x, t.y, t.w, t.h, R, k.c.ink) + inner;
  }
  return rrect(t.x, t.y, t.w, t.h, R, k.c.paper) + patternMarks(k, t.x + P / 2, t.y + P / 2, t.w - P, t.h - P, { cell: 150, ratio: 0.5, color: k.c.fog, accent: k.c.accent, accentAt: [1, 1] });
}

function tilePattern(k: Kit, t: Tile): string {
  return rrect(t.x, t.y, t.w, t.h, R, k.c.paper) + patternMarks(k, t.x + P / 2, t.y + P / 2, t.w - P, t.h - P, { cell: 150, ratio: 0.5, color: k.c.fog, accent: k.c.accent, accentAt: [1, 2] });
}

function tileAscii(k: Kit, t: Tile): string {
  const a = k.input.photos.find((p) => p.ascii?.lines?.length)?.ascii;
  if (!a) {
    // app icon + favicon sizes on paper
    const { bg, fg } = iconColours(k);
    let s = rrect(t.x, t.y, t.w, t.h, R, k.c.paper);
    const sz = 300, x = t.x + (t.w - sz) / 2, y = t.y + 140;
    s += rrect(x, y, sz, sz, sz * 0.22, bg) + fitMark(k, { cx: x + sz / 2, cy: y + sz / 2, size: sz * 0.56, color: fg });
    const row = y + sz + 90;
    [96, 64, 32].forEach((q, i, arr) => {
      const total = arr.reduce((a2, v) => a2 + v, 0) + (arr.length - 1) * 40;
      const xs = arr.slice(0, i).reduce((a2, v) => a2 + v + 40, 0);
      const qx = t.x + (t.w - total) / 2 + xs;
      s += rrect(qx, row, q, q, q * 0.22, bg) + fitMark(k, { cx: qx + q / 2, cy: row + q / 2, size: q * 0.62, color: fg, small: true });
    });
    return s;
  }
  const lines = a.lines.slice(0, 120);
  const S = 100;
  const adv = k.T.mono("M", S).width;
  const cols = Math.max(...lines.map((l) => l.length));
  const lh = adv * 2;
  const pad = 56;
  const sc = Math.min((t.w - 2 * pad) / (cols * adv), (t.h - 2 * pad) / (lines.length * lh));
  const ox = t.x + (t.w - cols * adv * sc) / 2, oy = t.y + (t.h - lines.length * lh * sc) / 2;
  const defs = new Map<string, string>();
  let uses = "";
  lines.forEach((ln, r) => {
    for (let cI = 0; cI < ln.length; cI++) {
      const ch = ln[cI];
      if (ch === " ") continue;
      let id = defs.get(ch);
      if (!id) {
        id = k.uid("g");
        defs.set(ch, id);
      }
      uses += `<use href="#${id}" x="${f(cI * adv)}" y="${f(r * lh + lh * 0.72)}"/>`;
    }
  });
  let d = "";
  for (const [ch, id] of defs) d += `<path id="${id}" d="${k.T.mono(ch, S).d}"/>`;
  return (
    rrect(t.x, t.y, t.w, t.h, R, k.c.ink) +
    `<defs>${d}</defs><g fill="${k.c.paper}" transform="translate(${f(ox)} ${f(oy)}) scale(${sc.toFixed(5)})">${uses}</g>`
  );
}

function arrowDim(k: Kit, x1: number, y1: number, x2: number, y2: number, text: string, side: "h" | "v"): string {
  const c = k.c.ink;
  const sw = 2.5, tk = 14;
  let s = `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${c}" stroke-width="${sw}"/>`;
  const tick = (x: number, y: number) => `<line x1="${f(x - tk / 2)}" y1="${f(y + tk / 2)}" x2="${f(x + tk / 2)}" y2="${f(y - tk / 2)}" stroke="${c}" stroke-width="${sw}"/>`;
  s += tick(x1, y1) + tick(x2, y2);
  const m = txt(k.T.mono, text, 28, { x: 0, y: 0, fill: c, tracking: 0.04, anchor: "middle" });
  const tw = m.box.w;
  if (side === "h") {
    const cx = (x1 + x2) / 2;
    s += `<rect x="${f(cx - tw / 2 - 14)}" y="${f(y1 - 20)}" width="${f(tw + 28)}" height="40" fill="${k.c.paper}"/>`;
    s += txt(k.T.mono, text, 28, { x: cx, y: y1 + 10, fill: c, tracking: 0.04, anchor: "middle" }).svg;
  } else {
    const cy = (y1 + y2) / 2;
    s += `<rect x="${f(x1 - 20)}" y="${f(cy - tw / 2 - 14)}" width="40" height="${f(tw + 28)}" fill="${k.c.paper}"/>`;
    s += `<g transform="translate(${f(x1 + 10)} ${f(cy)}) rotate(-90)">${txt(k.T.mono, text, 28, { x: 0, y: 0, fill: c, tracking: 0.04, anchor: "middle" }).svg}</g>`;
  }
  return s;
}

function tilePlate(k: Kit, t: Tile): string {
  const { c, T, input } = k;
  let s = rrect(t.x, t.y, t.w, t.h, R, c.paper) + label(k, t, "04 Construction", c.ink);
  const b = k.mb;
  const dh = 360; // drawn bbox height
  const sc = dh / b.h;
  const dw = b.w * sc;
  const top = t.y + 170;
  const hair = 2;
  const ax = t.x + P + 70; // left edge of view A bbox (room for the vertical dim)
  const bx = ax + dw + 130;
  // view A: solid with bbox corners, axes and dimensions
  const place = (x: number, outline?: number) => placeMark(k, { x, y: top, h: dh, color: c.ink, outline });
  s += place(ax).svg;
  const ext = (x1: number, y1: number, x2: number, y2: number, dash = false) =>
    `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${c.ink}" stroke-width="${hair}"${dash ? ' stroke-dasharray="10 8"' : ""}/>`;
  // dimension: width under, height at left
  const dy = top + dh + 70;
  s += ext(ax, top + dh + 10, ax, dy + 24) + ext(ax + dw, top + dh + 10, ax + dw, dy + 24);
  s += arrowDim(k, ax, dy, ax + dw, dy, `${(b.w).toFixed(1)}`, "h");
  const dx = ax - 70;
  s += ext(ax - 10, top, dx - 24, top) + ext(ax - 10, top + dh, dx - 24, top + dh);
  s += arrowDim(k, dx, top, dx, top + dh, `${b.h.toFixed(1)}`, "v");
  // view B: wireframe + bbox + centre axes
  s += `<rect x="${f(bx)}" y="${f(top)}" width="${f(dw)}" height="${f(dh)}" fill="none" stroke="${c.ink}" stroke-width="${hair}" stroke-dasharray="10 8"/>`;
  s += place(bx, 3).svg;
  s += ext(bx - 40, top + dh / 2, bx + dw + 40, top + dh / 2) + ext(bx + dw / 2, top - 40, bx + dw / 2, top + dh + 40);
  // caption column (real text from the mark) and the mark at small sizes
  const colX = bx + dw + 130;
  const colW = t.x + t.w - P - colX;
  const cap = `${input.mark.name}. ${input.mark.system}`;
  const lines = wrap(T.mono, cap, 26, colW, 0.02).slice(0, 5);
  s += paragraph(T.mono, lines, 26, { x: colX, y: top + 26, lead: 38, fill: c.ink, tracking: 0.02 }).svg;
  let cx = colX;
  [96, 56, 32].forEach((h) => {
    const m = placeMark(k, { x: cx, y: top + dh - h, h, color: c.ink, small: h <= 56 });
    s += m.svg;
    cx += m.w + 44;
  });
  return s;
}

export function identitySheet(k: Kit): string {
  const { c } = k;
  let b = `<rect width="${W}" height="${H}" fill="${c.fog}"/>`;
  b += tileMarkGrid(k, tile(0, 0, 2, 2));
  b += tileWordmark(k, tile(2, 0, 2, 1));
  b += tileLockupPhoto(k, tile(4, 0, 2, 2));
  b += tileAccentMark(k, tile(2, 1, 1, 1));
  b += tileStacked(k, tile(3, 1, 1, 1));
  b += tilePalette(k, tile(0, 2, 2, 1));
  b += tileType(k, tile(2, 2, 2, 2));
  b += tilePhoto(k, tile(4, 2, 1, 1), 1);
  b += tilePhoto(k, tile(5, 2, 1, 1), k.input.photos[1] ? 1 : 0, true);
  b += tilePlate(k, tile(0, 3, 2, 1));
  b += tilePattern(k, tile(4, 3, 1, 1));
  b += tileAscii(k, tile(5, 3, 1, 1));
  return svgDoc(W, H, b);
}
export const _x = [outlineInner];
