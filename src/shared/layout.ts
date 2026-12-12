import type { ZoneId } from "./types";

// The board is one large plane. Zones sit left to right; each has a fixed grid of slots so the
// engine knows where a card will land before it exists (cursors fly there first).

export interface ZoneDef {
  id: ZoneId;
  title: string;
  index: string; // "01"
  x: number;
  y: number;
  w: number;
  h: number;
  cell: { w: number; h: number };
  cols: number;
}

const TOP = 140;
const GAP = 32;

export const ZONES: ZoneDef[] = (() => {
  const defs: Omit<ZoneDef, "x" | "y" | "h" | "index">[] = [
    { id: "research", title: "Research", w: 4 * 360 + 3 * GAP, cell: { w: 360, h: 260 }, cols: 4 },
    { id: "directions", title: "Directions", w: 3 * 420 + 2 * GAP, cell: { w: 420, h: 560 }, cols: 3 },
    { id: "marks", title: "Logo", w: 4 * 260 + 3 * GAP, cell: { w: 260, h: 300 }, cols: 4 },
    { id: "type", title: "Type", w: 760, cell: { w: 760, h: 300 }, cols: 1 },
    { id: "colour", title: "Colour", w: 560, cell: { w: 560, h: 420 }, cols: 1 },
    { id: "images", title: "Image studio", w: 3 * 420 + 2 * GAP, cell: { w: 420, h: 300 }, cols: 3 },
    { id: "comps", title: "Compositions", w: 3 * 520 + 2 * GAP, cell: { w: 520, h: 520 }, cols: 3 },
    { id: "kit", title: "Kit", w: 4 * 260 + 3 * GAP, cell: { w: 260, h: 200 }, cols: 4 },
  ];
  let x = 0;
  return defs.map((d, i) => {
    const z: ZoneDef = { ...d, x, y: TOP, h: 2300, index: String(i + 1).padStart(2, "0") };
    x += d.w + 180;
    return z;
  });
})();

export const BOARD = {
  w: ZONES[ZONES.length - 1].x + ZONES[ZONES.length - 1].w,
  h: TOP + 2300,
};

export function zone(id: ZoneId): ZoneDef {
  return ZONES.find((z) => z.id === id)!;
}

/** Height of the first row of the research zone: it holds the wide company brief. */
const RESEARCH_ROW0 = 500;

/**
 * Rect for slot i in a zone. span lets a card take several columns.
 * Research zone (4 columns): slot 0 is the company brief (2 columns wide, taller); slots 1..5 fill the remaining
 * cells (right of the brief, then row 2); slots 6, 7, 8 (personas) always land on their own third row.
 */
export function slot(id: ZoneId, i: number, opts: { span?: number; h?: number } = {}) {
  const z = zone(id);
  if (id === "research") {
    const big = i === 0;
    const j = big ? 0 : i <= 5 ? i + 1 : i + 2; // virtual cell index in the 4-col grid (cell 1 is covered by the brief)
    const col = j % z.cols;
    const row = Math.floor(j / z.cols);
    const span = big ? 2 : Math.min(opts.span ?? 1, z.cols - col);
    return {
      x: z.x + col * (z.cell.w + GAP),
      y: z.y + 72 + (row === 0 ? 0 : RESEARCH_ROW0 + GAP + (row - 1) * (z.cell.h + GAP)),
      w: span * z.cell.w + (span - 1) * GAP,
      h: big ? Math.max(opts.h ?? 0, RESEARCH_ROW0) : opts.h ?? z.cell.h,
    };
  }
  const col = i % z.cols;
  const row = Math.floor(i / z.cols);
  const span = Math.min(opts.span ?? 1, z.cols - col);
  return {
    x: z.x + col * (z.cell.w + GAP),
    y: z.y + 72 + row * (z.cell.h + GAP),
    w: span * z.cell.w + (span - 1) * GAP,
    h: opts.h ?? z.cell.h,
  };
}

/** Free placement under the grid of a zone (y offset in px from zone content top). */
export function at(id: ZoneId, dx: number, dy: number, w: number, h: number) {
  const z = zone(id);
  return { x: z.x + dx, y: z.y + 72 + dy, w, h };
}
