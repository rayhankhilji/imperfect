// Allow-list SVG sanitiser for LLM-written SVG. No DOM required (runs in workerd).
// Strategy: tokenise -> build tree of allowed elements/attributes only -> re-serialise.

const ALLOWED_ELEMENTS: Record<string, string> = {}
for (const e of ['svg', 'g', 'path', 'line', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'defs', 'clipPath', 'mask', 'use', 'title']) {
  ALLOWED_ELEMENTS[e.toLowerCase()] = e
}

// Elements whose whole subtree is dropped. Other unknown elements are unwrapped (children kept).
const DROP_SUBTREE = new Set([
  'script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'image', 'text', 'tspan', 'textpath',
  'animate', 'animatetransform', 'animatemotion', 'set', 'filter', 'pattern', 'marker', 'symbol', 'link',
  'metadata', 'desc', 'font', 'font-face', 'audio', 'video', 'canvas', 'html', 'body', 'head', 'math', 'cursor',
])

const ALLOWED_ATTRS: Record<string, string> = {}
for (const a of [
  'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform',
  'viewBox', 'xmlns', 'id', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'fill-rule', 'clip-rule', 'clip-path', 'mask', 'opacity',
  'fill-opacity', 'stroke-opacity', 'preserveAspectRatio', 'clipPathUnits', 'maskUnits', 'maskContentUnits',
]) {
  ALLOWED_ATTRS[a.toLowerCase()] = a
}

const MAX_INPUT = 600_000
const MAX_DEPTH = 40
const MAX_NODES = 5000

interface Node {
  name: string // canonical
  attrs: [string, string][]
  children: (Node | string)[]
}

interface Ctx {
  removed: number
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    const l = e.toLowerCase()
    if (l === 'amp') return '&'
    if (l === 'lt') return '<'
    if (l === 'gt') return '>'
    if (l === 'quot') return '"'
    if (l === 'apos') return "'"
    const cp = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10)
    if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return ''
    return String.fromCodePoint(cp)
  })
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function safeValue(name: string, raw: string, ctx: Ctx): string | null {
  // Decode first so entity-smuggled payloads are judged on their real content.
  let v = decodeEntities(raw)
  // eslint-disable-next-line no-control-regex
  v = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
  if (v.length > 20000) return null
  const l = v.toLowerCase().replace(/\s+/g, '')
  if (/[<>]/.test(v)) return null
  if (l.includes('javascript:') || l.includes('data:') || l.includes('vbscript:') || l.includes('expression(') || l.includes('@import')) return null
  if (name === 'id') return /^[A-Za-z_][\w.:-]{0,63}$/.test(v) ? v : null
  if (name === 'href') return /^#[A-Za-z_][\w.:-]{0,63}$/.test(v) ? v : null
  if (/url\(/i.test(v)) {
    // only internal url(#id) references, nothing else
    const stripped = v.replace(/url\(\s*(['"]?)#[A-Za-z_][\w.:-]{0,63}\1\s*\)/gi, '')
    if (/url\(/i.test(stripped)) return null
    if (!['fill', 'stroke', 'clip-path', 'mask'].includes(name)) return null
  }
  void ctx
  return v
}

function parse(src: string, ctx: Ctx): Node | null {
  let i = 0
  const n = src.length
  const stack: Node[] = []
  let root: Node | null = null
  // depth of currently-dropped subtree (elements with disallowed content); 0 = emitting
  let dropDepth = 0
  // names of unknown-but-unwrapped elements to match closers
  const frames: ('keep' | 'unwrap' | 'drop')[] = []
  let nodes = 0

  while (i < n) {
    const lt = src.indexOf('<', i)
    if (lt === -1) break
    // text before tag
    if (lt > i) {
      const text = src.slice(i, lt)
      const top = stack[stack.length - 1]
      if (!dropDepth && top && top.name === 'title') top.children.push(text)
      else if (text.trim()) ctx.removed++
    }
    i = lt
    if (src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i + 4)
      ctx.removed++
      i = e === -1 ? n : e + 3
      continue
    }
    if (src.startsWith('<![CDATA[', i)) {
      const e = src.indexOf(']]>', i + 9)
      ctx.removed++
      i = e === -1 ? n : e + 3
      continue
    }
    if (src.startsWith('<?', i)) {
      const e = src.indexOf('?>', i + 2)
      ctx.removed++
      i = e === -1 ? n : e + 2
      continue
    }
    if (src.startsWith('<!', i)) {
      // DOCTYPE (may contain an internal subset in [...])
      ctx.removed++
      let j = i + 2
      let depth = 0
      while (j < n) {
        const c = src[j]
        if (c === '[') depth++
        else if (c === ']') depth--
        else if (c === '>' && depth <= 0) break
        j++
      }
      i = j + 1
      continue
    }
    if (src[i + 1] === '/') {
      const e = src.indexOf('>', i)
      const raw = src.slice(i + 2, e === -1 ? n : e).trim().toLowerCase()
      i = e === -1 ? n : e + 1
      const f = frames.pop()
      if (f === 'keep') stack.pop()
      else if (f === 'drop') dropDepth--
      void raw
      continue
    }
    // start tag
    const m = /^<([A-Za-z_][\w:.-]*)/.exec(src.slice(i, i + 80))
    if (!m) {
      // stray '<'
      ctx.removed++
      i++
      continue
    }
    const rawName = m[1]
    let j = i + m[0].length
    const attrs: [string, string][] = []
    let selfClose = false
    // attribute loop
    for (;;) {
      while (j < n && /\s/.test(src[j])) j++
      if (j >= n) break
      if (src[j] === '>') {
        j++
        break
      }
      if (src[j] === '/' && src[j + 1] === '>') {
        selfClose = true
        j += 2
        break
      }
      if (src[j] === '/') {
        j++
        continue
      }
      const am = /^[^\s=>/"']+/.exec(src.slice(j, j + 200))
      if (!am) {
        j++
        continue
      }
      const an = am[0]
      j += an.length
      while (j < n && /\s/.test(src[j])) j++
      let val = ''
      if (src[j] === '=') {
        j++
        while (j < n && /\s/.test(src[j])) j++
        const q = src[j]
        if (q === '"' || q === "'") {
          const e = src.indexOf(q, j + 1)
          val = src.slice(j + 1, e === -1 ? n : e)
          j = e === -1 ? n : e + 1
        } else {
          const um = /^[^\s>]+/.exec(src.slice(j, j + 2000))
          val = um ? um[0] : ''
          j += val.length
          if (val.endsWith('/') && src[j] === '>') {
            val = val.slice(0, -1)
            selfClose = true
          }
        }
      }
      attrs.push([an, val])
    }
    i = j

    const lname = rawName.toLowerCase()
    if (dropDepth) {
      if (!selfClose) {
        frames.push('drop')
        dropDepth++
      }
      continue
    }
    const canon = ALLOWED_ELEMENTS[lname]
    if (!canon) {
      ctx.removed++
      if (!selfClose) {
        if (DROP_SUBTREE.has(lname)) {
          frames.push('drop')
          dropDepth++
        } else frames.push('unwrap')
      }
      continue
    }
    if (++nodes > MAX_NODES || stack.length >= MAX_DEPTH) {
      ctx.removed++
      if (!selfClose) {
        frames.push('drop')
        dropDepth++
      }
      continue
    }
    // Only one root svg; nested svg elements are dropped (re-viewport tricks not needed)
    if (canon === 'svg' && (root || stack.length)) {
      ctx.removed++
      if (!selfClose) {
        frames.push('drop')
        dropDepth++
      }
      continue
    }
    if (!root && canon !== 'svg') {
      ctx.removed++
      if (!selfClose) frames.push('unwrap')
      continue
    }
    const node: Node = { name: canon, attrs: [], children: [] }
    const seen = new Set<string>()
    for (const [an, av] of attrs) {
      let key = an
      const la = an.toLowerCase()
      if (la === 'xlink:href' || la === 'href') key = 'href'
      else if (la.startsWith('xmlns:') || la === 'xml:space') {
        ctx.removed++
        continue
      } else {
        const c = ALLOWED_ATTRS[la]
        if (!c) {
          ctx.removed++
          continue
        }
        key = c
      }
      if (key === 'href' && canon !== 'use') {
        ctx.removed++
        continue
      }
      if (key === 'xmlns') {
        // we always emit the canonical namespace ourselves
        if (decodeEntities(av).trim() !== 'http://www.w3.org/2000/svg') ctx.removed++
        continue
      }
      if (seen.has(key)) continue
      const sv = safeValue(key, av, ctx)
      if (sv === null) {
        ctx.removed++
        continue
      }
      seen.add(key)
      node.attrs.push([key, sv])
    }
    if (canon === 'use' && !node.attrs.some(([k]) => k === 'href')) {
      ctx.removed++
      if (!selfClose) {
        frames.push('drop')
        dropDepth++
      }
      continue
    }
    if (stack.length) stack[stack.length - 1].children.push(node)
    else root = node
    if (!selfClose) {
      stack.push(node)
      frames.push('keep')
    }
  }
  return root
}

function normaliseRoot(root: Node) {
  const attrs = root.attrs.filter(([k]) => k !== 'xmlns')
  const get = (k: string) => attrs.find(([a]) => a === k)?.[1]
  const num = (s?: string) => {
    if (!s) return NaN
    const m = /^\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)\s*(px)?\s*$/i.exec(s)
    return m ? parseFloat(m[1]) : NaN
  }
  let vb = get('viewBox')
  if (vb && !/^\s*-?[\d.e+-]+[\s,]+-?[\d.e+-]+[\s,]+[\d.e+-]+[\s,]+[\d.e+-]+\s*$/i.test(vb)) vb = undefined
  if (!vb) {
    const w = num(get('width'))
    const h = num(get('height'))
    vb = w > 0 && h > 0 ? `0 0 ${w} ${h}` : '0 0 100 100'
  }
  const rest = attrs.filter(([k]) => k !== 'viewBox')
  // width/height with units other than px/number are dropped (keep it deterministic)
  const cleaned = rest.filter(([k, v]) => (k !== 'width' && k !== 'height') || num(v) > 0)
  root.attrs = [['xmlns', 'http://www.w3.org/2000/svg'], ['viewBox', vb], ...cleaned]
}

function serialize(n: Node): string {
  const attrs = n.attrs.map(([k, v]) => ` ${k}="${esc(v)}"`).join('')
  const kids = n.children
    .map((c) => (typeof c === 'string' ? esc(decodeEntities(c)) : serialize(c)))
    .join('')
  if (!kids) return `<${n.name}${attrs}/>`
  return `<${n.name}${attrs}>${kids}</${n.name}>`
}

/** Remove `use` elements pointing at ids that do not exist in the document. */
function pruneDanglingUse(root: Node, ctx: Ctx) {
  const ids = new Set<string>()
  const walk = (n: Node, f: (n: Node) => void) => {
    f(n)
    for (const c of n.children) if (typeof c !== 'string') walk(c, f)
  }
  walk(root, (n) => {
    const id = n.attrs.find(([k]) => k === 'id')?.[1]
    if (id) ids.add(id)
  })
  const prune = (n: Node) => {
    n.children = n.children.filter((c) => {
      if (typeof c === 'string') return true
      if (c.name === 'use') {
        const h = c.attrs.find(([k]) => k === 'href')?.[1]
        if (!h || !ids.has(h.slice(1))) {
          ctx.removed++
          return false
        }
      }
      prune(c)
      return true
    })
  }
  prune(root)
}

function run(svg: string): { out: string; removed: number } {
  const ctx: Ctx = { removed: 0 }
  if (typeof svg !== 'string' || !svg.length) return { out: '', removed: 1 }
  let src = svg
  if (src.length > MAX_INPUT) {
    src = src.slice(0, MAX_INPUT)
    ctx.removed++
  }
  const root = parse(src, ctx)
  if (!root) return { out: '', removed: ctx.removed + 1 }
  normaliseRoot(root)
  pruneDanglingUse(root, ctx)
  return { out: serialize(root), removed: ctx.removed }
}

/** Sanitise untrusted SVG. Returns '' if no usable <svg> root was found. */
export function sanitizeSvg(svg: string): string {
  return run(svg).out
}

/** True when the input contained nothing that sanitisation would have stripped. */
export function isSafeSvg(svg: string): boolean {
  const r = run(svg)
  return r.out !== '' && r.removed === 0
}
