// Font loading + text -> SVG outlines (opentype.js). Runtime-agnostic (workerd + Node).
import * as opentype from 'opentype.js'
import { FONTS } from '../../shared/fonts'

export type Font = opentype.Font

// Node ESM sees the UMD build (only `default`); bundlers see the ESM build (named exports).
const ot: any = (opentype as any).parse ? opentype : (opentype as any).default

const cache = new Map<string, Promise<opentype.Font>>()

function nearestWeight(available: number[], weight: number): number {
  return available.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), available[0])
}

/**
 * Load (and cache per id+resolved weight) a curated font. Picks the nearest available weight.
 * `fetchAsset('/fonts/x-700.ttf')` must return the raw TTF bytes.
 */
const fontCache = new Map<string, opentype.Font>()
export async function loadFont(
  fontId: string,
  weight: number,
  fetchAsset: (path: string) => Promise<ArrayBuffer>,
): Promise<opentype.Font> {
  const entry = FONTS.find((f) => f.id === fontId)
  if (!entry) throw new Error(`Unknown font id: ${fontId}`)
  const w = nearestWeight(entry.weights, weight)
  const key = `${fontId}@${w}`
  // cache resolved fonts only: workerd forbids sharing a pending promise across requests
  const hit = fontCache.get(key)
  if (hit) return hit
  const font = ot.parse(await fetchAsset(entry.files[w])) as opentype.Font
  fontCache.set(key, font)
  return font
}

// Latin-only features: opentype.js 2.0 throws on some GSUB lookups (ccmp/arabic paths) in certain fonts.
function renderOpts(tracking: number) {
  return { kerning: true, letterSpacing: tracking, features: [{ script: 'latn', tags: ['liga', 'rlig'] }] }
}

/** Layout helper: native opentype.js shaping, falling back to a plain glyph+kerning layout if its GSUB code throws. */
function layoutPath(font: opentype.Font, text: string, x: number, y: number, size: number, tracking: number): { path: opentype.Path; advance: number } {
  const ro = renderOpts(tracking)
  try {
    return { path: font.getPath(text, x, y, size, ro), advance: font.getAdvanceWidth(text, size, ro) }
  } catch {
    const scale = size / font.unitsPerEm
    const glyphs = Array.from(text).map((c) => font.charToGlyph(c))
    const path = new ot.Path() as opentype.Path
    let cx = x
    glyphs.forEach((g, i) => {
      path.extend(g.getPath(cx, y, size))
      cx += (g.advanceWidth ?? 0) * scale
      if (i < glyphs.length - 1) cx += font.getKerningValue(g, glyphs[i + 1]) * scale
      cx += tracking * size
    })
    return { path, advance: cx - x }
  }
}

export interface TextPathResult {
  d: string
  width: number
  ascent: number
  descent: number
  capHeight: number
  xHeight: number
}

function metric(font: opentype.Font, os2Key: string, probe: string, sizePx: number): number {
  const os2 = (font.tables as any)?.os2
  const v = os2?.[os2Key]
  const scale = sizePx / font.unitsPerEm
  if (typeof v === 'number' && v > 0) return v * scale
  const b = font.charToGlyph(probe).getBoundingBox()
  return Math.max(0, b.y2) * scale
}

/**
 * Text to path data (kerning + tracking applied). Baseline at y (default 0), left origin at x (default 0).
 * `tracking` is in em (0.02 = +2% of the size between glyphs). Width excludes trailing tracking.
 */
export function textPath(
  font: opentype.Font,
  text: string,
  sizePx: number,
  opts: { tracking?: number; x?: number; y?: number } = {},
): TextPathResult {
  // drop characters the font has no glyph for (they would draw as empty boxes)
  text = Array.from(text).filter((ch) => /\s/.test(ch) || (font as any).charToGlyphIndex(ch) > 0).join('')
  const tracking = opts.tracking ?? 0
  const x = opts.x ?? 0
  const y = opts.y ?? 0
  const { path, advance } = layoutPath(font, text, x, y, sizePx, tracking)
  const n = Array.from(text).length
  const width = advance - (n > 0 ? tracking * sizePx : 0)
  const scale = sizePx / font.unitsPerEm
  const hhea = (font.tables as any)?.hhea
  return {
    d: path.toPathData({ decimalPlaces: 2, flipY: false }),
    width: Math.round(width * 100) / 100,
    ascent: (font.ascender ?? hhea?.ascender ?? 0) * scale,
    descent: Math.abs(font.descender ?? hhea?.descender ?? 0) * scale,
    capHeight: metric(font, 'sCapHeight', 'H', sizePx),
    xHeight: metric(font, 'sxHeight', 'x', sizePx),
  }
}

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * A standalone wordmark SVG: one <path>, tight viewBox around the actual ink (so ascenders/descenders
 * are included), plus padding (default 12% of size). fill = currentColor unless `colour` is given.
 * viewBox origin is 0,0; width/height are the viewBox size in px.
 */
export function wordmarkSvg(
  font: opentype.Font,
  text: string,
  opts: { sizePx?: number; tracking?: number; colour?: string; padding?: number } = {},
): { svg: string; width: number; height: number } {
  const size = opts.sizePx ?? 200
  const pad = opts.padding ?? size * 0.12
  const path = layoutPath(font, text, 0, 0, size, opts.tracking ?? 0).path
  const bb = path.getBoundingBox()
  const t = textPath(font, text, size, { tracking: opts.tracking })
  // Ink box; if text is empty/blank fall back to the metric box.
  const empty = !Number.isFinite(bb.x1) || bb.x2 <= bb.x1
  const x1 = empty ? 0 : bb.x1
  const x2 = empty ? t.width : bb.x2
  const y1 = empty ? -t.capHeight : bb.y1
  const y2 = empty ? 0 : bb.y2
  const w = r2(x2 - x1 + pad * 2)
  const h = r2(y2 - y1 + pad * 2)
  const dx = r2(pad - x1)
  const dy = r2(pad - y1)
  const d = layoutPath(font, text, dx, dy, size, opts.tracking ?? 0).path.toPathData({ decimalPlaces: 2, flipY: false })
  const fill = (opts.colour ?? 'currentColor').replace(/[^#\w(),.%\s-]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${d}" fill="${fill}"/></svg>`
  return { svg, width: w, height: h }
}
