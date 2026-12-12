import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { FONTS } from '../src/shared/fonts'
import { loadFont, textPath } from '../src/worker/render/text'
import { rasterize } from '../src/worker/render/raster'
import { sanitizeSvg } from '../src/worker/render/sanitize'

const fetchAsset = async (p: string) => {
  const b = await readFile(new URL('../public' + p, import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

const sample = `<?xml version="1.0"?><svg width="100" height="100"><script>alert(1)</script><g fill="#111"><circle cx="50" cy="50" r="40"/><path d="M30 60 Q50 20 70 60" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/></g></svg>`
const mark = sanitizeSvg(sample)

const colW = 560, rowH = 120, cols = 2
const rows = FONTS.length
const W = colW * cols + 220, H = rows * rowH + 160
let body = `<rect width="${W}" height="${H}" fill="#faf8f4"/>`
body += `<g transform="translate(40,30) scale(0.9)">${mark.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`
let y = 160
for (const f of FONTS) {
  let x = 220
  for (const w of [400, 700]) {
    const font = await loadFont(f.id, w, fetchAsset)
    const t = textPath(font, 'imperfect', 64, { x, y: y + 20, tracking: -0.01 })
    body += `<path d="${t.d}" fill="#141414"/>`
    const lab = textPath(await loadFont('ibm-plex-mono', 400, fetchAsset), `${f.id} ${w}`, 11, { x, y: y + 44 })
    body += `<path d="${lab.d}" fill="#888"/>`
    x += colW
  }
  y += rowH
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`
const out = '/tmp/claude-0/s/657422640221/scratchpad/render'
await mkdir(out, { recursive: true })
await writeFile(`${out}/contact.png`, await rasterize(svg, { width: W }))
console.log('wrote', `${out}/contact.png`)
