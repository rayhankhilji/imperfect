// SVG -> PNG via resvg-wasm. Works in workerd and Node.
// The bare specifier resolves by export condition: "workerd" -> dist/workerd.js (wasm imported as a
// CompiledWasm module, bundled by wrangler/vite), "node" -> dist/node.js (wasm inlined). No manual init needed.
import { Resvg } from '@cf-wasm/resvg'

export interface RasterOpts {
  /** Output width in px; height follows the aspect ratio. */
  width: number
  /** CSS colour, e.g. '#fff'. Transparent when omitted. */
  background?: string
}

/**
 * Rasterise an SVG string to PNG bytes. Does NOT sanitise: callers must pass trusted SVG
 * (our own templates) or run untrusted SVG through sanitizeSvg first. Supports data: URI <image>s.
 * No text/font rendering is configured: convert text to outlines (see text.ts).
 */
export async function rasterize(svg: string, opts: RasterOpts): Promise<Uint8Array> {
  const resvg = await Resvg.async(svg, {
    fitTo: { mode: 'width', value: Math.max(1, Math.round(opts.width)) },
    ...(opts.background ? { background: opts.background } : {}),
  })
  const rendered = resvg.render()
  const png = rendered.asPng()
  rendered.free?.()
  resvg.free?.()
  return png
}
