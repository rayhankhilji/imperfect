import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { sanitizeSvg, isSafeSvg } from '../src/worker/render/sanitize'
import { rasterize } from '../src/worker/render/raster'
import { loadFont, textPath, wordmarkSvg } from '../src/worker/render/text'

let n = 0
const t = (name: string, f: () => void | Promise<void>) => Promise.resolve(f()).then(() => { n++; console.log('ok  ', name) })
const S = (s: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${s}</svg>`
const clean = (out: string, ...bad: string[]) => { for (const b of bad) assert.ok(!out.toLowerCase().includes(b.toLowerCase()), `output still contains ${b}: ${out}`) }

await t('keeps good svg intact', () => {
  const g = S('<g fill="#000"><path d="M0 0L10 10" stroke="red" stroke-width="2"/><circle cx="5" cy="5" r="2"/></g>')
  assert.equal(sanitizeSvg(g), g.replace(' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"', ' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"'))
  assert.ok(isSafeSvg(g))
})
await t('adds xmlns + viewBox', () => {
  assert.equal(sanitizeSvg('<svg width="20" height="30"><rect width="5" height="5"/></svg>'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 30" width="20" height="30"><rect width="5" height="5"/></svg>')
  assert.match(sanitizeSvg('<svg><rect/></svg>'), /viewBox="0 0 100 100"/)
})
await t('script/onload/foreignObject/style', () => {
  const o = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><style>*{fill:red}</style><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><script>x</script></div></foreignObject><rect onclick="x()" style="fill:red" width="1" height="1"/></svg>')
  clean(o, 'script', 'onload', 'onclick', 'foreignobject', 'style', 'alert', 'div')
  assert.ok(o.includes('<rect'))
  assert.ok(!isSafeSvg('<svg><script>1</script></svg>'))
})
await t('case / whitespace tricks', () => {
  clean(sanitizeSvg('<SVG><ScRiPt >alert(1)</sCrIpT><rect ONCLICK = "x" width=1 /></SVG>'), 'script', 'onclick', 'alert')
  clean(sanitizeSvg('<svg><scr<script>ipt>alert(1)</scr</script>ipt></svg>'), '<script', 'alert(')
})
await t('external hrefs, javascript:, data:', () => {
  const o = sanitizeSvg('<svg><use href="http://evil/x.svg#a"/><use xlink:href="javascript:alert(1)"/><use href="data:image/svg+xml;base64,AAAA"/><image href="https://evil/a.png"/><a href="javascript:x"><rect width="1" height="1"/></a></svg>')
  clean(o, 'evil', 'javascript', 'data:', '<use', '<image', 'href')
  assert.ok(o.includes('<rect'))
})
await t('internal use kept, dangling use removed', () => {
  const o = sanitizeSvg('<svg><defs><path id="p" d="M0 0h5"/></defs><use xlink:href="#p"/><use href="#nope"/></svg>')
  assert.match(o, /<use href="#p"\/>/)
  assert.equal((o.match(/<use/g) || []).length, 1)
})
await t('url() values', () => {
  const o = sanitizeSvg('<svg><rect fill="url(http://evil/x)" width="1" height="1"/><rect fill="url(#g)" stroke="url(javascript:1)" width="1" height="1"/></svg>')
  clean(o, 'evil', 'javascript')
  assert.ok(o.includes('url(#g)'))
})
await t('entities / DOCTYPE / comments / CDATA / PI', () => {
  const o = sanitizeSvg('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd"><!ENTITY y "<script>alert(1)</script>">]><!-- c --><svg><![CDATA[<script>1</script>]]><rect width="1" height="1" fill="&#106;avascript:alert(1)"/>&y;</svg>')
  clean(o, 'DOCTYPE', 'ENTITY', 'passwd', '<!--', 'CDATA', 'script', 'javascript', '<?xml')
  assert.ok(o.startsWith('<svg'))
  assert.ok(!isSafeSvg('<!DOCTYPE svg><svg><rect/></svg>'))
})
await t('entity-encoded data: in attr dropped', () => {
  clean(sanitizeSvg('<svg><use href="&#100;ata:text/html,x"/><rect fill="&#x6a;avascript:1" width="1"/></svg>'), 'data:', 'javascript', '&#')
})
await t('attribute value injection is escaped', () => {
  const o = sanitizeSvg(`<svg><path d='M0 0" onload="alert(1)' /></svg>`)
  assert.match(o, /<path d="[^"]*"\/>/)
  assert.ok(!o.includes('<script'))
})
await t('animation / set / title text', () => {
  const o = sanitizeSvg('<svg><rect width="1" height="1"><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="onload" to="x"/></rect><title>a &lt;b&gt; <b>x</b></title></svg>')
  clean(o, 'animate', '<set', 'javascript')
  assert.match(o, /<title>a &lt;b&gt; <\/title>|<title>a &lt;b&gt; x<\/title>/)
})
await t('garbage / non-svg input', () => {
  assert.equal(sanitizeSvg(''), '')
  assert.equal(sanitizeSvg('hello <b>x</b>'), '')
  assert.equal(sanitizeSvg('<html><body><script>1</script></body></html>'), '')
  assert.equal(sanitizeSvg('<svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"/>')
})
await t('nested svg dropped, idempotent', () => {
  const o = sanitizeSvg(S('<svg x="5"><rect width="1" height="1"/></svg><rect width="2" height="2"/>'))
  assert.equal((o.match(/<svg/g) || []).length, 1)
  assert.equal(sanitizeSvg(o), o)
})

await t('rasterize returns PNG, supports data: URI images, background', async () => {
  const UPNG = (await import('upng-js')).default
  const px4 = new Uint8Array(2 * 2 * 4)
  for (let i = 0; i < 4; i++) px4.set([255, 0, 0, 255], i * 4)
  const red = new Uint8Array(UPNG.encode([px4.buffer as ArrayBuffer], 2, 2, 0))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><image href="data:image/png;base64,${Buffer.from(red).toString('base64')}" width="4" height="4"/></svg>`
  const png = await rasterize(svg, { width: 16, background: '#ffffff' })
  assert.deepEqual(Array.from(png.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10])
  const img = UPNG.decode(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer)
  assert.equal(img.width, 16)
  const px = new Uint8Array(UPNG.toRGBA8(img)[0])
  assert.ok(px[0] > 200 && px[1] < 80, `expected red pixel, got ${px.slice(0, 4)}`)
})

const fetchAsset = async (p: string) => { const b = await readFile(new URL('../public' + p, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
await t('text: loadFont cache + nearest weight, textPath, wordmarkSvg', async () => {
  const a = await loadFont('inter-tight', 700, fetchAsset)
  assert.strictEqual(a, await loadFont('inter-tight', 700, fetchAsset))
  assert.ok((await loadFont('inter-tight', 690, fetchAsset)) === a, 'nearest weight 690 -> 700')
  await assert.rejects(loadFont('nope', 400, fetchAsset))
  const t1 = textPath(a, 'imperfect', 100)
  const t2 = textPath(a, 'imperfect', 100, { tracking: 0.1 })
  assert.ok(t1.d.startsWith('M') && t1.width > 300)
  assert.ok(Math.abs(t2.width - t1.width - 0.1 * 100 * 8) < 0.5, 'tracking adds (n-1)*0.1em')
  assert.ok(t1.capHeight > 60 && t1.capHeight < 80 && t1.xHeight < t1.capHeight && t1.ascent > 0 && t1.descent > 0)
  assert.ok(!/\.\d{3}/.test(t1.d))
  const wm = wordmarkSvg(a, 'imperfect', { sizePx: 100 })
  assert.match(wm.svg, /fill="currentColor"/)
  assert.ok(isSafeSvg(wm.svg), 'wordmark svg survives sanitizer')
  assert.match(wordmarkSvg(a, 'x', { colour: '#ff0000' }).svg, /fill="#ff0000"/)
  const png = await rasterize(wm.svg.replace('currentColor', '#000'), { width: 400, background: '#fff' })
  assert.ok(png.length > 500)
})
console.log(`\n${n} tests passed`)
