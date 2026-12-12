// The brand board: one big layered collage built in code from the brand genome, the way a studio presents an identity.
// The agents decide the genome (idea, colour budget, image world, copy, layout logic); craft and spacing live here, so
// every board is well made, and no two brands share a template: tile order, sizes and overlaps follow the layout logic,
// the brand's colours and a seed from its name.
import type { Comp, Layer } from "../../shared/studio";
import { pathBounds } from "../kit/util";

export type Budget = { hero: string; ink: string; paper: string; fog: string; support?: string };
export type BoardInput = {
  name: string;
  line: string; // the one line the brand says
  descriptor: string; // 2-4 lowercase words: what it is
  layout: "collage" | "swiss" | "editorial";
  budget: Budget;
  ui: { title: string; rows: { label: string; status: string }[]; prompt: string };
  fonts: { display: string; text: string; mono: string };
  img: { mood?: string; land?: string; subject?: string; texture?: string; mockup?: string }; // image ids present in assets
  treat: { kind: "grain" | "duotone" | "halftone" | "dither"; amount?: number };
};

// ───────── colour helpers ─────────
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const lumOf = (h: string) => { const [r, g, b] = hex(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const sat = (h: string) => { const c = hex(h); return (Math.max(...c) - Math.min(...c)) / 255; };

/** Colour budget from any palette: one hero (most saturated), neutrals tinted toward it, at most one support colour. */
export function budgetOf(palette: { hex: string }[], heroHint?: string): Budget {
  const hs = palette.map((p) => p.hex).filter((h) => /^#[0-9A-F]{6}$/i.test(h)).map((h) => h.toUpperCase());
  const bySat = [...hs].sort((a, b) => sat(b) - sat(a));
  const hero = heroHint && hs.includes(heroHint.toUpperCase()) ? heroHint.toUpperCase() : bySat[0] ?? "#2448FF";
  const byLum = [...hs].sort((a, b) => lumOf(a) - lumOf(b));
  const darkest = byLum[0], lightest = byLum[byLum.length - 1];
  const ink = darkest && lumOf(darkest) < 0.06 ? mix(darkest, hero, 0.06) : mix("#141416", hero, 0.08);
  const paper = lightest && lumOf(lightest) > 0.8 ? mix(lightest, hero, 0.03) : mix("#F2F1EC", hero, 0.04);
  const fog = mix(mix(paper, ink, 0.32), hero, 0.08);
  const far = (a: string, c: string) => hex(a).reduce((t, v, k) => t + Math.abs(v - hex(c)[k]), 0) > 120;
  const support = bySat.find((h) => far(h, hero) && far(h, ink) && far(h, paper) && sat(h) > 0.35 && Math.abs(lumOf(h) - lumOf(hero)) > 0.08);
  return { hero, ink, paper, fog, support };
}

const on = (bg: string, b: Budget) => (lumOf(bg) > 0.35 ? b.ink : b.paper);

// a tiny seeded RNG so a brand always gets the same board, and different brands get different ones
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)), ((h >>> 0) % 10000) / 10000);
}

type R = { x: number; y: number; w: number; h: number };

// ───────── tiles ─────────
function photo(src: string | undefined, r: R, eff: any, radius = 0): Layer[] {
  if (!src) return [];
  return [{ kind: "image", src, x: r.x, y: r.y, w: r.w, h: r.h, fit: "cover", effect: eff, radius } as Layer];
}

function treatment(t: BoardInput["treat"], b: Budget) {
  if (t.kind === "duotone") return { type: "duotone", colors: [mix(b.ink, b.hero, 0.25), mix(b.paper, b.hero, 0.1)] };
  if (t.kind === "halftone") return { type: "halftone", color: b.ink, bg: b.paper, cell: 9, angle: 30 };
  if (t.kind === "dither") return { type: "dither", colors: [b.ink, b.paper], scale: 2 };
  return { type: "grain", amount: t.amount ?? 0.12 };
}

function uiCard(i: BoardInput, r: R, b: Budget): Layer[] {
  const L: Layer[] = [];
  const pad = Math.round(r.w * 0.05), rowH = Math.round((r.h - pad * 2 - 110) / Math.max(3, i.ui.rows.length));
  L.push({ kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: "#FFFFFF", radius: 18, stroke: mix("#FFFFFF", b.ink, 0.1), strokeWidth: 1 } as Layer);
  L.push({ kind: "logo", variant: "symbol", x: r.x + pad, y: r.y + pad - 2, w: 22, h: 22, color: b.ink } as Layer);
  L.push({ kind: "text", text: i.ui.title || i.name, x: r.x + pad + 32, y: r.y + pad + 2, w: r.w * 0.5, h: 22, font: i.fonts.text, size: 19, weight: 500, color: b.ink } as Layer);
  L.push({ kind: "text", text: `${i.ui.rows.length} items`, x: r.x + r.w * 0.55, y: r.y + pad + 4, w: r.w * 0.45 - pad, h: 18, font: i.fonts.mono, size: 13, color: b.fog, align: "right" } as Layer);
  i.ui.rows.slice(0, 5).forEach((row, k) => {
    const y = r.y + pad + 46 + k * rowH;
    const live = k < 2;
    L.push({ kind: "rect", x: r.x + pad, y: y - 6, w: r.w - pad * 2, h: 1, fill: mix("#FFFFFF", b.ink, 0.1) } as Layer);
    L.push({ kind: "shape", shape: live ? "circle" : "ring", x: r.x + pad, y: y + rowH / 2 - 12, w: 9, h: 9, fill: live ? b.hero : b.fog } as Layer);
    L.push({ kind: "text", text: row.label.slice(0, 40), x: r.x + pad + 22, y: y + rowH / 2 - 16, w: r.w * 0.62, h: 20, font: i.fonts.text, size: 17, color: b.ink } as Layer);
    L.push({ kind: "text", text: row.status.slice(0, 14), x: r.x + r.w * 0.66, y: y + rowH / 2 - 14, w: r.w * 0.34 - pad, h: 16, font: i.fonts.mono, size: 13, color: live ? b.hero : b.fog, align: "right" } as Layer);
  });
  const iy = r.y + r.h - pad - 50;
  L.push({ kind: "rect", x: r.x + pad, y: iy, w: r.w - pad * 2, h: 50, fill: "#FFFFFF", radius: 12, stroke: mix("#FFFFFF", b.ink, 0.14), strokeWidth: 1 } as Layer);
  L.push({ kind: "text", text: i.ui.prompt.slice(0, 44), x: r.x + pad + 16, y: iy + 17, w: r.w * 0.7, h: 18, font: i.fonts.text, size: 15, color: b.fog } as Layer);
  L.push({ kind: "rect", x: r.x + r.w - pad - 38, y: iy + 9, w: 30, h: 30, fill: b.ink, radius: 8 } as Layer);
  return L;
}

function specimen(i: BoardInput, r: R, b: Budget): Layer[] {
  const L: Layer[] = [];
  const col1 = r.w * 0.24, rows = [0.42, 0.24, 0.17, 0.17];
  let y = r.y;
  const lab = (t: string, yy: number) => L.push({ kind: "text", text: t.toUpperCase(), x: r.x, y: yy + 8, w: col1 - 16, h: 30, font: i.fonts.mono, size: 12, tracking: 0.08, color: mix(b.ink, b.paper, 0.45), lineHeight: 1.4 } as Layer);
  const rule = (yy: number) => L.push({ kind: "rect", x: r.x, y: yy, w: r.w, h: 1, fill: mix(b.paper, b.ink, 0.16) } as Layer);
  const H = rows.map((f) => f * r.h);
  lab(`${i.fonts.display.replace(/-/g, " ")}\ndisplay`, y);
  L.push({ kind: "text", text: "abcdefghijklm\nnopqrstuvwxyz", x: r.x + col1, y: y + 6, w: r.w - col1, h: H[0] - 12, font: i.fonts.display, size: Math.round(H[0] * 0.36), color: b.ink, lineHeight: 1.02 } as Layer);
  y += H[0]; rule(y);
  lab(i.fonts.display.replace(/-/g, " ") + "\nin colour", y);
  L.push({ kind: "text", text: "Aa Rr Gg 01", x: r.x + col1, y: y + 14, w: r.w - col1, h: H[1] - 20, font: i.fonts.display, size: Math.round(H[1] * 0.56), color: b.hero } as Layer);
  y += H[1]; rule(y);
  lab(i.fonts.text.replace(/-/g, " "), y);
  L.push({ kind: "text", text: i.line, x: r.x + col1, y: y + 16, w: r.w - col1, h: H[2] - 20, font: i.fonts.text, size: Math.round(H[2] * 0.42), color: b.ink } as Layer);
  y += H[2]; rule(y);
  lab(i.fonts.mono.replace(/-/g, " "), y);
  L.push({ kind: "text", text: "0123456789 { } → //", x: r.x + col1, y: y + 18, w: r.w - col1, h: H[3] - 20, font: i.fonts.mono, size: Math.round(H[3] * 0.34), color: b.ink } as Layer);
  return L;
}

function construction(i: BoardInput, r: R, b: Budget, ground: string): Layer[] {
  const line = on(ground, b) === b.paper ? "#FFFFFF" : b.ink;
  const s = Math.min(r.w * 0.42, r.h * 0.62), cx = r.x + r.w * 0.33, cy = r.y + r.h * 0.52;
  return [
    { kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: ground } as Layer,
    { kind: "pattern", tile: "grid", x: r.x, y: r.y, w: r.w, h: r.h, color: line, size: 36, opacity: 0.14 } as Layer,
    ...[1.24, 0.92, 1.6].map((k) => ({ kind: "shape", shape: "circle", x: cx - (s * k) / 2, y: cy - (s * k) / 2, w: s * k, h: s * k, fill: "", stroke: line, strokeWidth: 1.5, opacity: 0.45 }) as Layer),
    { kind: "logo", variant: "symbol", x: cx - s / 2, y: cy - s / 2, w: s, h: s, color: line } as Layer,
    // dimension lines
    { kind: "rect", x: cx - s / 2, y: cy - s * 0.72, w: s, h: 1.5, fill: line, opacity: 0.8 } as Layer,
    { kind: "rect", x: cx - s / 2, y: cy - s * 0.75, w: 1.5, h: 14, fill: line, opacity: 0.8 } as Layer,
    { kind: "rect", x: cx + s / 2, y: cy - s * 0.75, w: 1.5, h: 14, fill: line, opacity: 0.8 } as Layer,
    { kind: "text", text: "1", x: cx - 20, y: cy - s * 0.86, w: 40, h: 26, font: i.fonts.text, size: 24, color: line, align: "center" } as Layer,
    { kind: "rect", x: cx + s * 0.72, y: cy - s / 2, w: 1.5, h: s, fill: line, opacity: 0.8 } as Layer,
    { kind: "text", text: "1", x: cx + s * 0.76, y: cy - 12, w: 60, h: 26, font: i.fonts.text, size: 24, color: line } as Layer,
    { kind: "text", text: "construction · clear space = ½ mark", x: r.x + 28, y: r.y + r.h - 44, w: r.w * 0.5, h: 16, font: i.fonts.mono, size: 13, color: line, opacity: 0.7 } as Layer,
  ];
}

function darkCard(i: BoardInput, r: R, b: Budget): Layer[] {
  const pad = r.w * 0.1;
  return [
    { kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: b.ink, radius: 24 } as Layer,
    { kind: "logo", variant: "symbol", x: r.x + pad, y: r.y + pad, w: r.w * 0.16, h: r.w * 0.16, color: b.paper } as Layer,
    { kind: "text", text: i.name.toLowerCase(), x: r.x + pad, y: r.y + r.h * 0.56, w: r.w - pad * 2, h: r.w * 0.2, font: i.fonts.display, size: Math.round(r.w * 0.15), color: b.paper } as Layer,
    { kind: "text", text: i.descriptor.split(/\s+/).slice(0, 4).join("\n"), x: r.x + pad, y: r.y + r.h * 0.56 + r.w * 0.22, w: r.w - pad * 2, h: r.h * 0.3, font: i.fonts.display, size: Math.round(r.w * 0.085), color: b.fog, lineHeight: 1.12 } as Layer,
  ];
}

function lockupTile(i: BoardInput, r: R, b: Budget): Layer[] {
  return [
    { kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: mix(b.paper, "#FFFFFF", 0.4) } as Layer,
    { kind: "pattern", tile: "grid", x: r.x, y: r.y, w: r.w, h: r.h, color: b.ink, size: 28, opacity: 0.07 } as Layer,
    { kind: "logo", variant: "lockup", x: r.x + r.w * 0.22, y: r.y + r.h * 0.4, w: r.w * 0.56, h: r.h * 0.2, color: b.ink } as Layer,
  ];
}

function appIcon(i: BoardInput, r: R, b: Budget): Layer[] {
  const s = Math.min(r.w, r.h) * 0.42;
  return [
    ...photo(i.img.land ?? i.img.mood, r, { type: "duotone", colors: [mix(b.ink, b.hero, 0.35), mix(b.paper, b.hero, 0.12)] }),
    { kind: "shape", shape: "squircle", x: r.x + (r.w - s) / 2, y: r.y + (r.h - s) / 2, w: s, h: s, fill: b.hero } as Layer,
    { kind: "logo", variant: "symbol", x: r.x + (r.w - s * 0.56) / 2, y: r.y + (r.h - s * 0.56) / 2, w: s * 0.56, h: s * 0.56, color: on(b.hero, b) } as Layer,
  ];
}

function doubleTreat(i: BoardInput, r: R, b: Budget): Layer[] {
  const src = i.img.subject ?? i.img.mood;
  if (!src) return [];
  const half = { ...r, w: r.w / 2 };
  return [
    ...photo(src, half, { type: "dither", colors: [b.ink, mix(b.paper, "#FFFFFF", 0.3)], scale: 2 }),
    { kind: "rect", x: r.x + r.w / 2, y: r.y, w: r.w / 2, h: r.h, fill: b.hero } as Layer,
    { kind: "ascii", src, x: r.x + r.w / 2, y: r.y, w: r.w / 2, h: r.h, cols: 72, color: on(b.hero, b), bg: b.hero } as Layer,
  ];
}

function paletteTile(i: BoardInput, r: R, b: Budget): Layer[] {
  const rows: [string, string, number][] = [["Hero", b.hero, 0.36], ["Ink", b.ink, 0.22], ...(b.support ? ([["Support", b.support, 0.1]] as [string, string, number][]) : []), ["Fog", b.fog, 0.16], ["Paper", b.paper, b.support ? 0.16 : 0.26]];
  const L: Layer[] = [];
  let y = r.y;
  for (const [n, c, f] of rows) {
    const h = r.h * f, t = on(c, b);
    L.push({ kind: "rect", x: r.x, y, w: r.w, h, fill: c, stroke: c === b.paper ? mix(b.paper, b.ink, 0.12) : undefined, strokeWidth: 1 } as Layer);
    L.push({ kind: "text", text: n, x: r.x + 18, y: y + h - 30, w: r.w * 0.5, h: 18, font: i.fonts.text, size: 15, color: t } as Layer);
    L.push({ kind: "text", text: c, x: r.x + r.w * 0.5, y: y + h - 29, w: r.w * 0.5 - 18, h: 16, font: i.fonts.mono, size: 12, color: t, align: "right" } as Layer);
    y += h;
  }
  return L;
}

function quietPattern(i: BoardInput, r: R, b: Budget): Layer[] {
  return [
    { kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: b.ink } as Layer,
    { kind: "pattern", tile: "symbol", x: r.x + 30, y: r.y + 30, w: r.w - 60, h: r.h - 60, color: b.fog, size: 46, gap: 40, opacity: 0.35 } as Layer,
    { kind: "rect", x: r.x + r.w / 2 - 60, y: r.y + r.h / 2 - 60, w: 120, h: 120, fill: b.hero } as Layer,
    { kind: "logo", variant: "symbol", x: r.x + r.w / 2 - 38, y: r.y + r.h / 2 - 38, w: 76, h: 76, color: on(b.hero, b) } as Layer,
  ];
}

function mockupTile(i: BoardInput, r: R): Layer[] {
  return photo(i.img.mockup, r, { type: "grain", amount: 0.06 });
}

// ───────── layout logics ─────────
export function buildBoard(i: BoardInput): Comp {
  const W = 2400, H = 1600, b = i.budget, rand = rng(i.name + i.layout);
  const T = treatment(i.treat, b);
  const L: Layer[] = [];
  const j = (v: number, amt = 40) => Math.round(v + (rand() - 0.5) * amt); // small seeded variation

  if (i.layout === "swiss") {
    // strict 4 x 3 grid, 24px gutters, no overlap; quiet tiles and one big tile carry the scale contrast
    const g = 24, cw = (W - g * 5) / 4, rh = (H - g * 4) / 3;
    const cell = (c: number, r0: number, cs = 1, rs = 1): R => ({ x: g + c * (cw + g), y: g + r0 * (rh + g), w: cs * cw + (cs - 1) * g, h: rs * rh + (rs - 1) * g });
    L.push(...photo(i.img.mood, cell(0, 0, 2, 1), T));
    L.push(...uiCard(i, { x: cell(0, 0).x + 120, y: cell(0, 0).y + 60, w: 460, h: rh - 120 }, b));
    L.push(...specimen(i, { ...cell(2, 0, 2, 1), x: cell(2, 0).x + 30, w: cell(2, 0, 2, 1).w - 60 }, b));
    L.push(...construction(i, cell(0, 1, 2, 1), b, b.hero));
    L.push(...lockupTile(i, cell(2, 1), b));
    L.push(...appIcon(i, cell(3, 1), b));
    L.push(...paletteTile(i, cell(0, 2), b));
    L.push(...(i.img.mockup ? mockupTile(i, cell(1, 2)) : quietPattern(i, cell(1, 2), b)));
    L.push(...doubleTreat(i, cell(2, 2, 2, 1), b));
    return { id: "board", name: "Brand board", w: W, h: H, bg: b.paper, grain: 0.05, layers: L };
  }

  if (i.layout === "editorial") {
    // one huge image owns the left half; the system reads like a spread on the right
    L.push(...photo(i.img.mood, { x: 0, y: 0, w: 1180, h: H }, T));
    L.push(...uiCard(i, { x: 120, y: 980, w: 470, h: 360 }, b));
    L.push({ kind: "text", text: i.line, x: 120, y: 140, w: 900, h: 300, font: i.fonts.display, size: 120, color: on(b.ink, b), lineHeight: 1.0 } as Layer);
    L.push(...specimen(i, { x: 1260, y: 70, w: 1080, h: 440 }, b));
    L.push(...construction(i, { x: 1240, y: 560, w: 700, h: 520 }, b, b.hero));
    L.push(...paletteTile(i, { x: 1960, y: 560, w: 400, h: 520 }, b));
    L.push(...appIcon(i, { x: 1240, y: 1110, w: 380, h: 490 }, b));
    L.push(...(i.img.mockup ? mockupTile(i, { x: 1630, y: 1110, w: 380, h: 490 }) : lockupTile(i, { x: 1630, y: 1110, w: 380, h: 490 }, b)));
    L.push(...doubleTreat(i, { x: 2020, y: 1110, w: 380, h: 490 }, b));
    return { id: "board", name: "Brand board", w: W, h: H, bg: b.paper, grain: 0.05, layers: L };
  }

  // collage: overlapping pieces, hard scale contrast, grid paper and quiet areas showing through
  L.push({ kind: "pattern", tile: "dots", x: 270, y: 0, w: 560, h: 110, color: mix(b.paper, b.ink, 0.2), size: 10, gap: 14 } as Layer);
  L.push({ kind: "pattern", tile: "grid", x: 1150, y: 470, w: 760, h: 520, color: b.ink, size: 28, opacity: 0.08 } as Layer);
  const mood: R = { x: 0, y: j(110, 30), w: j(850), h: j(620) };
  L.push(...photo(i.img.mood, mood, T));
  L.push(...specimen(i, { x: 900, y: 60, w: 640, h: 380 }, b));
  L.push(...quietPattern(i, { x: 1580, y: 0, w: 820, h: 500 }, b));
  L.push(...lockupTile(i, { x: 1150, y: 500, w: 740, h: 450 }, b));
  L.push(...appIcon(i, { x: 1910, y: 500, w: 490, h: 460 }, b));
  const con: R = { x: j(170, 30), y: j(590, 30), w: 1020, h: 620 };
  L.push(...construction(i, con, b, b.hero));
  L.push(...darkCard(i, { x: con.x + con.w - 360, y: con.y + 70, w: 320, h: 450 }, b));
  L.push(...uiCard(i, { x: mood.x + 300, y: mood.y + 150, w: 450, h: 330 }, b)); // floats over the mood image
  L.push(...quietPatternLines(i, { x: 0, y: 1240, w: 560, h: 360 }, b));
  L.push(...paletteTile(i, { x: 600, y: 1250, w: 420, h: 350 }, b));
  L.push(...(i.img.mockup ? mockupTile(i, { x: 1220, y: 980, w: 420, h: 620 }) : photo(i.img.texture, { x: 1220, y: 980, w: 420, h: 620 }, T)));
  L.push(...doubleTreat(i, { x: 1640, y: 980, w: 760, h: 620 }, b));
  return { id: "board", name: "Brand board", w: W, h: H, bg: b.paper, grain: 0.05, layers: L };
}

function quietPatternLines(i: BoardInput, r: R, b: Budget): Layer[] {
  return [
    { kind: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: mix(b.ink, b.hero, 0.04) } as Layer,
    { kind: "pattern", tile: "lines", x: r.x + 30, y: r.y + 30, w: r.w - 60, h: r.h - 60, color: b.fog, size: 18, opacity: 0.22 } as Layer,
    { kind: "text", text: i.line, x: r.x + 30, y: r.y + r.h - 56, w: r.w - 60, h: 24, font: i.fonts.mono, size: 15, color: b.fog } as Layer,
  ];
}

/** The "inline" mark grammar: the filled symbol redrawn as n parallel contour lines, like an engraved or folded mark. */
export function inlineMark(svg: string, n = 4): string {
  const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"[^>]*>/g)].map((m) => m[1]);
  const rule = /fill-rule="evenodd"/.test(svg) ? ' fill-rule="evenodd"' : "";
  // Paths drawn in their own coordinates with one shared transform are fine: the new viewBox is built from the raw path bounds.
  const tfs = new Set([...svg.matchAll(/transform="([^"]+)"/g)].map((m) => m[1]));
  if (!paths.length || tfs.size > 1 || /<g[^>]*transform=/.test(svg)) return svg;
  const d = paths.join(" ");
  const bb = pathBounds(d);
  if (!bb || bb.w <= 0) return svg;
  const size = Math.max(bb.w, bb.h), pitch = size * 0.034, lw = size * 0.011, m = size * 0.04;
  const vb = `${bb.x - m} ${bb.y - m} ${bb.w + 2 * m} ${bb.h + 2 * m}`;
  const id = "im" + (d.length % 9973);
  const box = `x="${bb.x - m}" y="${bb.y - m}" width="${bb.w + 2 * m}" height="${bb.h + 2 * m}"`;
  const bg = `<rect ${box} fill="black"/>`;
  let bands = "";
  for (let k = n; k >= 1; k--) {
    bands += `<path d="${d}" fill="none" stroke="white" stroke-width="${((k - 1) * pitch + lw) * 2}" stroke-linejoin="miter" stroke-miterlimit="2"/>`;
    if (k > 1) bands += `<path d="${d}" fill="none" stroke="black" stroke-width="${(k - 1) * pitch * 2}" stroke-linejoin="miter" stroke-miterlimit="2"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><defs><mask id="${id}a" maskUnits="userSpaceOnUse" ${box}>${bg}<path d="${d}" fill="white"${rule}/></mask><mask id="${id}b" maskUnits="userSpaceOnUse" ${box}>${bg}${bands}</mask></defs><g mask="url(#${id}a)"><g mask="url(#${id}b)"><path d="${d}" fill="currentColor"${rule}/></g></g></svg>`;
}
