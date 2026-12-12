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
    { id: "refs", title: "References", w: 3 * 300 + 2 * GAP, cell: { w: 300, h: 260 }, cols: 3 },
    { id: "brief", title: "Brief", w: 680, cell: { w: 680, h: 420 }, cols: 1 },
    { id: "marks", title: "Marks", w: 3 * 300 + 2 * GAP, cell: { w: 300, h: 380 }, cols: 3 },
    { id: "type", title: "Type", w: 760, cell: { w: 760, h: 300 }, cols: 1 },
    { id: "colour", title: "Colour", w: 560, cell: { w: 560, h: 640 }, cols: 1 },
    { id: "photos", title: "Photography", w: 2 * 420 + GAP, cell: { w: 420, h: 300 }, cols: 2 },
    { id: "kit", title: "Kit", w: 4 * 260 + 3 * GAP, cell: { w: 260, h: 200 }, cols: 4 },
  ];
  let x = 0;
  return defs.map((d, i) => {
    const z: ZoneDef = { ...d, x, y: TOP, h: 1500, index: String(i + 1).padStart(2, "0") };
    x += d.w + 180;
    return z;
  });
})();

export const BOARD = {
  w: ZONES[ZONES.length - 1].x + ZONES[ZONES.length - 1].w,
  h: TOP + 1500,
};

export function zone(id: ZoneId): ZoneDef {
  return ZONES.find((z) => z.id === id)!;
}

/** Rect for slot i in a zone. span lets a card take several columns. */
export function slot(id: ZoneId, i: number, opts: { span?: number; h?: number } = {}) {
  const z = zone(id);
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
