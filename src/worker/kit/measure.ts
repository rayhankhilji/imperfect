import { Resvg } from "@cf-wasm/resvg";
import type { Box } from "./types";
import { FULL, markInner } from "./util";

/** Tight bbox of the mark's drawn geometry (240-unit space), measured by resvg. Falls back to the full viewBox. */
export async function measureMark(svg: string | undefined): Promise<Box> {
  if (!svg) return FULL;
  try {
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${markInner(svg, "#000000")}</svg>`;
    const r = await Resvg.async(doc);
    const b = r.getBBox();
    const out = b && b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, w: b.width, h: b.height } : FULL;
    try { b?.free?.(); r.free?.(); } catch {}
    return out;
  } catch {
    return FULL;
  }
}
