import type { Kit } from "./util";
import { contrast, f, fitMark, svgDoc } from "./util";

/** Field and mark colours that read at 16px: accent if paper on accent >= 4.5, else ink. */
export function iconColours(k: Kit): { bg: string; fg: string } {
  if (contrast(k.c.paper, k.c.accent) >= 4.5) return { bg: k.c.accent, fg: k.c.paper };
  const fg = contrast(k.c.accent, k.c.ink) >= 3 ? k.c.accent : k.c.paper;
  return { bg: k.c.ink, fg };
}

function icon(k: Kit, size: number, radiusPct: number, markPct: number, small: boolean) {
  const { bg, fg } = iconColours(k);
  const r = size * radiusPct;
  const body =
    `<rect width="${size}" height="${size}" rx="${f(r)}" fill="${bg}"/>` +
    fitMark(k, { cx: size / 2, cy: size / 2, size: size * markPct, color: fg, small });
  return svgDoc(size, size, body);
}
export const faviconSvg = (k: Kit) => icon(k, 64, 0.22, 0.62, true);
export const appIconSvg = (k: Kit) => icon(k, 512, 0.22, 0.56, false);
/** no transparency, no radius: iOS masks it */
export const appleTouchSvg = (k: Kit) => icon(k, 180, 0, 0.58, false);
export const avatarSvg = (k: Kit) => {
  const { bg, fg } = iconColours(k);
  return svgDoc(400, 400, `<rect width="400" height="400" fill="${bg}"/>` + fitMark(k, { cx: 200, cy: 200, size: 210, color: fg }));
};
