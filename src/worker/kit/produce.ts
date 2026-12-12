import { appIconSvg, appleTouchSvg, avatarSvg, faviconSvg } from "./icons";
import { horizontalSvg, stackedSvg, symbolSvg, wordmarkSvg, type Variant } from "./logo";
import { identitySheet } from "./identity";
import { measureMark } from "./measure";
import { patternSvg } from "./pattern";
import { bigNumberSlide, contentSlide } from "./slides";
import { linkedinSvg, ogSvg, xHeaderSvg } from "./social";
import { brandCss, tailwindPreset, tailwindV4, tokensJson } from "./tokens";
import type { KitFile, KitInput, Rasterize, T } from "./types";
import { makeKit, type Kit } from "./util";

/** Build T from the render module. Structural types so this file has no hard import. */
export async function buildT(
  type: KitInput["type"],
  deps: {
    loadFont: (id: string, weight: number, fetchAsset: any) => Promise<any>;
    textPath: (font: any, text: string, size: number, o?: { tracking?: number; x?: number; y?: number }) => any;
    fetchAsset: any;
  },
): Promise<T> {
  const [d, t, m] = await Promise.all([
    deps.loadFont(type.display, type.weight, deps.fetchAsset),
    deps.loadFont(type.text, 400, deps.fetchAsset),
    deps.loadFont(type.mono, 500, deps.fetchAsset),
  ]);
  return {
    display: (s, px, o) => deps.textPath(d, s, px, { tracking: type.tracking, ...o }),
    text: (s, px, o) => deps.textPath(t, s, px, { tracking: 0, ...o }),
    mono: (s, px, o) => deps.textPath(m, s, px, { tracking: 0, ...o }),
  };
}

function dataUrlBytes(url: string): { bytes: Uint8Array; ext: string } | null {
  const m = url.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!m) return null;
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ext = m[1].includes("png") ? "png" : m[1].includes("webp") ? "webp" : "jpg";
  return { bytes, ext };
}

const VARIANTS: Variant[] = ["ink", "paper", "accent"];

/**
 * Produce every kit asset. Most important assets come first (logo set, favicon, OG, identity sheet).
 * onAsset fires as each file is ready so the canvas can fill its grid.
 */
export async function produceKit(
  input: KitInput,
  rasterize: Rasterize,
  onAsset?: (f: KitFile) => void,
): Promise<{ files: KitFile[] }> {
  const [mb, mbSmall] = await Promise.all([measureMark(input.mark.svg), measureMark(input.mark.smallSvg)]);
  const k: Kit = makeKit(input, { mb, mbSmall: input.mark.smallSvg ? mbSmall : mb });
  const files: KitFile[] = [];
  const push = (f: KitFile) => {
    files.push(f);
    try { onAsset?.(f); } catch {}
  };
  const png = async (svg: string, width: number, path: string, group: KitFile["group"], h: number, o: { previewBg?: string; background?: string } = {}) => {
    const data = await rasterize(svg, { width, background: o.background });
    push({ path, data, w: width, h: Math.round(h), group, previewBg: o.previewBg });
  };
  const sizeOf = (svg: string) => {
    const m = svg.match(/<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/);
    return { w: parseFloat(m![1]), h: parseFloat(m![2]) };
  };
  const previewBg = (v: Variant) => (v === "paper" ? k.c.ink : undefined);

  // 1. logo set: SVG + 512 PNG first
  const logos: [string, (k: Kit, v: Variant) => string][] = [
    ["symbol", symbolSvg], ["horizontal", horizontalSvg], ["stacked", stackedSvg], ["wordmark", wordmarkSvg],
  ];
  const logoSvgs: { name: string; svg: string; v: Variant }[] = [];
  for (const v of VARIANTS) {
    for (const [n, fn] of logos) {
      const svg = fn(k, v);
      logoSvgs.push({ name: `${n}-${v}`, svg, v });
      const { w, h } = sizeOf(svg);
      push({ path: `01-logo/svg/${n}-${v}.svg`, data: svg, w, h, group: "logo", previewBg: previewBg(v) });
      await png(svg, 512, `01-logo/png/${n}-${v}-512.png`, "logo", (512 * h) / w, { previewBg: previewBg(v) });
    }
  }

  // 2. icons
  const fav = faviconSvg(k);
  push({ path: "04-icons/favicon.svg", data: fav, w: 64, h: 64, group: "icon" });
  await png(fav, 32, "04-icons/favicon-32.png", "icon", 32);
  await png(fav, 16, "04-icons/favicon-16.png", "icon", 16);
  const app = appIconSvg(k);
  push({ path: "04-icons/app-icon.svg", data: app, w: 512, h: 512, group: "icon" });
  await png(app, 512, "04-icons/app-icon-512.png", "icon", 512);
  const apple = appleTouchSvg(k);
  await png(apple, 180, "04-icons/apple-touch-icon-180.png", "icon", 180);

  // 3. hero social image + identity sheet
  const og = ogSvg(k);
  push({ path: "06-templates/og-1200x630.svg", data: og, w: 1200, h: 630, group: "social" });
  await png(og, 1200, "06-templates/og-1200x630.png", "social", 630);
  const sheet = identitySheet(k);
  push({ path: "07-identity/identity-sheet.svg", data: sheet, w: 4800, h: 3200, group: "identity" });
  await png(sheet, 2400, "07-identity/identity-sheet-2400.png", "identity", 1600);

  // 4. rest of social
  const rest: [string, string, number, number][] = [
    ["x-header-1500x500", xHeaderSvg(k), 1500, 500],
    ["linkedin-1584x396", linkedinSvg(k), 1584, 396],
    ["avatar-400x400", avatarSvg(k), 400, 400],
  ];
  for (const [n, svg, w, h] of rest) {
    push({ path: `06-templates/${n}.svg`, data: svg, w, h, group: "social" });
    await png(svg, w, `06-templates/${n}.png`, "social", h);
  }

  // 5. slides
  const slides: [string, string][] = [
    ["slide-title", titleSlideSvg(k)],
    ["slide-content", contentSlide(k)],
    [input.bigNumber ? "slide-big-number" : "slide-big-statement", bigNumberSlide(k)],
  ];
  for (const [n, svg] of slides) {
    push({ path: `06-templates/${n}.svg`, data: svg, w: 1920, h: 1080, group: "slides" });
    await png(svg, 1920, `06-templates/${n}.png`, "slides", 1080);
  }

  // 6. pattern + tokens
  const pat = patternSvg(k);
  push({ path: "05-imagery/pattern.svg", data: pat, w: 1200, h: 1200, group: "photo" });
  await png(pat, 1200, "05-imagery/pattern.png", "photo", 1200);
  push({ path: "02-colour/tokens.json", data: tokensJson(input), group: "tokens" });
  push({ path: "02-colour/brand.css", data: brandCss(input), group: "tokens" });
  push({ path: "02-colour/tailwind.preset.js", data: tailwindPreset(input), group: "tokens" });
  push({ path: "02-colour/tailwind-v4.css", data: tailwindV4(input), group: "tokens" });

  // 7. photographs as delivered
  input.photos.forEach((p, i) => {
    for (const [kind, url] of [["treated", p.treated], ["dither", p.dither]] as const) {
      const d = dataUrlBytes(url);
      if (d) push({ path: `05-imagery/photo-${i + 1}-${kind}.${d.ext}`, data: d.bytes, group: "photo" });
    }
  });

  // 8. big logo PNGs
  for (const { name, svg, v } of logoSvgs) {
    const { w, h } = sizeOf(svg);
    for (const width of [1024, 2048]) await png(svg, width, `01-logo/png/${name}-${width}.png`, "logo", (width * h) / w, { previewBg: previewBg(v) });
  }
  return { files };
}

import { titleSlide } from "./slides";
const titleSlideSvg = titleSlide;
