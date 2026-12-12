import type { Kit } from "./util";
import { fitMark, f, svgDoc } from "./util";

/** The mark repeated on a half-drop grid. Only whole marks are placed (nothing clipped). */
export function patternMarks(
  k: Kit,
  x: number, y: number, w: number, h: number,
  o: { cell: number; color: string; accent?: string; accentAt?: [number, number]; ratio?: number; avoid?: { x: number; y: number; w: number; h: number } },
): string {
  const { cell } = o;
  const cols = Math.max(1, Math.floor((w - cell / 2) / cell));
  const rows = Math.max(1, Math.floor(h / cell));
  const gw = cols * cell + cell / 2, gh = rows * cell;
  const ox = x + (w - gw) / 2, oy = y + (h - gh) / 2;
  let out = "";
  const size = cell * (o.ratio ?? 0.44);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = ox + c * cell + cell / 2 + (r % 2 ? cell / 2 : 0), cy = oy + r * cell + cell / 2;
      const a = o.avoid;
      if (a && cx + size / 2 > a.x && cx - size / 2 < a.x + a.w && cy + size / 2 > a.y && cy - size / 2 < a.y + a.h) continue;
      const isA = o.accent && o.accentAt && o.accentAt[0] === c && o.accentAt[1] === r;
      out += fitMark(k, {
        cx: ox + c * cell + cell / 2 + (r % 2 ? cell / 2 : 0),
        cy: oy + r * cell + cell / 2,
        size,
        color: isA ? o.accent! : o.color,
      });
    }
  }
  return out;
}

/** Standalone pattern tile, 1200 x 1200. */
export function patternSvg(k: Kit): string {
  const S = 1200;
  const cell = 240;
  const body = patternMarks(k, 0, 0, S, S, {
    cell,
    color: k.c.fog,
    accent: k.c.accent,
    accentAt: [2, 2],
  });
  return svgDoc(S, S, `<rect width="${S}" height="${S}" fill="${k.c.paper}"/>` + body);
}
export const _f = f;
