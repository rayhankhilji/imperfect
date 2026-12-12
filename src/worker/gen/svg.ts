// Logo SVG normaliser: strip everything but dark geometry, recolour to currentColor,
// refit into a 240x240 viewBox (safe area 24..216). Pure string/number code; workerd-safe.

type M = [number, number, number, number, number, number]; // a b c d e f
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (p: M, q: M): M => [
  p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
  p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
];

function parseTransform(t: string | undefined): M {
  let m = ID;
  if (!t) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let x: RegExpExecArray | null;
  while ((x = re.exec(t))) {
    const a = x[2].split(/[\s,]+/).filter(Boolean).map(Number);
    let n: M = ID;
    switch (x[1]) {
      case "matrix": if (a.length === 6) n = a as M; break;
      case "translate": n = [1, 0, 0, 1, a[0] || 0, a[1] || 0]; break;
      case "scale": n = [a[0], 0, 0, a[1] ?? a[0], 0, 0]; break;
      case "rotate": {
        const r = ((a[0] || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), cx = a[1] || 0, cy = a[2] || 0;
        n = mul(mul([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]); break;
      }
      case "skewX": n = [1, 0, Math.tan(((a[0] || 0) * Math.PI) / 180), 1, 0, 0]; break;
      case "skewY": n = [1, Math.tan(((a[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]; break;
    }
    if (n.some((v) => !Number.isFinite(v))) continue;
    m = mul(m, n);
  }
  return m;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
function add(b: Box, m: M, x: number, y: number) {
  const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
  if (X < b.x0) b.x0 = X; if (X > b.x1) b.x1 = X;
  if (Y < b.y0) b.y0 = Y; if (Y > b.y1) b.y1 = Y;
}

const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** True bounding box of path data (beziers/arcs sampled densely) under matrix m. Null if unparseable. */
export function pathBBox(d: string, m: M = ID, box: Box = emptyBox()): Box | null {
  const toks = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!toks) return null;
  let i = 0, cmd = "", cx = 0, cy = 0, sx = 0, sy = 0, lcx = 0, lcy = 0, lastC = "";
  const num = () => Number(toks[i++]);
  const isNum = () => i < toks.length && !/^[a-zA-Z]$/.test(toks[i]);
  const P = (x: number, y: number) => add(box, m, x, y);
  const cubic = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    for (let k = 1; k <= 24; k++) {
      const t = k / 24, u = 1 - t;
      P(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
    }
  };
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++];
    else if (!cmd) return null;
    const lo = cmd.toLowerCase(), rel = cmd === lo;
    if (!(lo in ARGS)) return null;
    if (lo === "z") { cx = sx; cy = sy; lastC = "z"; continue; }
    let first = true;
    while (first || isNum()) {
      first = false;
      if (i + ARGS[lo] > toks.length) return null;
      const ox = rel ? cx : 0, oy = rel ? cy : 0;
      switch (lo) {
        case "m": { cx = ox + num(); cy = oy + num(); sx = cx; sy = cy; P(cx, cy); cmd = rel ? "l" : "L"; lastC = "m"; break; }
        case "l": { cx = ox + num(); cy = oy + num(); P(cx, cy); lastC = "l"; break; }
        case "h": { cx = (rel ? cx : 0) + num(); P(cx, cy); lastC = "l"; break; }
        case "v": { cy = (rel ? cy : 0) + num(); P(cx, cy); lastC = "l"; break; }
        case "c": {
          const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(), x = ox + num(), y = oy + num();
          cubic(cx, cy, x1, y1, x2, y2, x, y); lcx = x2; lcy = y2; cx = x; cy = y; lastC = "c"; break;
        }
        case "s": {
          const x1 = lastC === "c" ? 2 * cx - lcx : cx, y1 = lastC === "c" ? 2 * cy - lcy : cy;
          const x2 = ox + num(), y2 = oy + num(), x = ox + num(), y = oy + num();
          cubic(cx, cy, x1, y1, x2, y2, x, y); lcx = x2; lcy = y2; cx = x; cy = y; lastC = "c"; break;
        }
        case "q": {
          const x1 = ox + num(), y1 = oy + num(), x = ox + num(), y = oy + num();
          cubic(cx, cy, cx + (2 / 3) * (x1 - cx), cy + (2 / 3) * (y1 - cy), x + (2 / 3) * (x1 - x), y + (2 / 3) * (y1 - y), x, y);
          lcx = x1; lcy = y1; cx = x; cy = y; lastC = "q"; break;
        }
        case "t": {
          const x1 = lastC === "q" ? 2 * cx - lcx : cx, y1 = lastC === "q" ? 2 * cy - lcy : cy;
          const x = ox + num(), y = oy + num();
          cubic(cx, cy, cx + (2 / 3) * (x1 - cx), cy + (2 / 3) * (y1 - cy), x + (2 / 3) * (x1 - x), y + (2 / 3) * (y1 - y), x, y);
          lcx = x1; lcy = y1; cx = x; cy = y; lastC = "q"; break;
        }
        case "a": {
          let rx = Math.abs(num()), ry = Math.abs(num());
          const phi = (num() * Math.PI) / 180, fa = num() ? 1 : 0, fs = num() ? 1 : 0;
          const x = ox + num(), y = oy + num();
          arc(cx, cy, rx, ry, phi, fa, fs, x, y, P);
          cx = x; cy = y; lastC = "a"; break;
        }
      }
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    }
  }
  return Number.isFinite(box.x0) ? box : null;
}

function arc(x1: number, y1: number, rx: number, ry: number, phi: number, fa: number, fs: number, x2: number, y2: number, P: (x: number, y: number) => void) {
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) { P(x2, y2); return; }
  const c = Math.cos(phi), s = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = c * dx + s * dy, yp = -s * dx + c * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { const k = Math.sqrt(lam); rx *= k; ry *= k; }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  let co = Math.sqrt(Math.max(0, num / den)); if (fa === fs) co = -co;
  const cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const th1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dth = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dth > 0) dth -= 2 * Math.PI; else if (fs && dth < 0) dth += 2 * Math.PI;
  for (let k = 1; k <= 48; k++) {
    const t = th1 + (dth * k) / 48;
    P(cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c);
  }
}

// ---- colour ----
const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", none: "none", transparent: "none" };
function lum(fill: string): number | null {
  let f = fill.trim().toLowerCase();
  f = NAMED[f] ?? f;
  if (f === "none") return null;
  let r: number, g: number, b: number, m: RegExpMatchArray | null;
  if ((m = f.match(/^#([0-9a-f]{3})$/))) { r = parseInt(m[1][0] + m[1][0], 16); g = parseInt(m[1][1] + m[1][1], 16); b = parseInt(m[1][2] + m[1][2], 16); }
  else if ((m = f.match(/^#([0-9a-f]{6})/))) { r = parseInt(m[1].slice(0, 2), 16); g = parseInt(m[1].slice(2, 4), 16); b = parseInt(m[1].slice(4, 6), 16); }
  else if ((m = f.match(/^rgba?\(([^)]+)\)/))) { [r, g, b] = m[1].split(/[\s,\/]+/).map((v) => (v.endsWith("%") ? (parseFloat(v) * 255) / 100 : parseFloat(v))); }
  else return 0; // url(#grad) / unknown: treat as dark ink
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const attr = (tag: string, name: string): string | undefined =>
  tag.match(new RegExp(`(?:^|[\\s"'])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((v) => v !== undefined);

function styleProp(tag: string, p: string): string | undefined {
  const s = attr(tag, "style");
  return s?.match(new RegExp(`(?:^|;)\\s*${p}\\s*:\\s*([^;]+)`))?.[1];
}

interface Shape { d: string; m: M; evenodd: boolean; box?: Box }

function shapeToPath(name: string, tag: string): string | null {
  const n = (k: string) => parseFloat(attr(tag, k) ?? "0") || 0;
  switch (name) {
    case "path": return attr(tag, "d") ?? null;
    case "rect": { const x = n("x"), y = n("y"), w = n("width"), h = n("height"); return `M${x} ${y}H${x + w}V${y + h}H${x}Z`; }
    case "circle": { const cx = n("cx"), cy = n("cy"), r = n("r"); return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`; }
    case "ellipse": { const cx = n("cx"), cy = n("cy"), rx = n("rx"), ry = n("ry"); return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`; }
    case "polygon": case "polyline": { const p = (attr(tag, "points") ?? "").trim().split(/[\s,]+/).filter(Boolean); if (p.length < 4) return null; let d = `M${p[0]} ${p[1]}`; for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`; return d + "Z"; }
  }
  return null;
}

const r3 = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * Raw (e.g. recraft/vectorize) SVG -> single <svg viewBox="0 0 240 240"> of <path>s filled currentColor.
 * Returns null when no usable dark geometry is found.
 */
export function normalizeLogoSvg(svg: string): string | null {
  if (typeof svg !== "string" || svg.length > 4_000_000) return null;
  let src = svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<(metadata|title|desc|defs|style|script|foreignObject|mask|clipPath|filter|linearGradient|radialGradient|pattern|symbol)\b[\s\S]*?<\/\1>/gi, "");
  const rootTag = src.match(/<svg\b[^>]*>/i)?.[0];
  if (!rootTag) return null;

  // canvas size for background detection
  let cw = 0, ch = 0;
  const vb = attr(rootTag, "viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0) { cw = vb[2]; ch = vb[3]; }
  else { cw = parseFloat(attr(rootTag, "width") ?? "0") || 0; ch = parseFloat(attr(rootTag, "height") ?? "0") || 0; }
  const cx0 = vb?.[0] ?? 0, cy0 = vb?.[1] ?? 0;

  const shapes: Shape[] = [];
  const stack: { m: M; fill?: string; rule?: string }[] = [{ m: ID }];
  const re = /<(\/?)([a-zA-Z][\w:-]*)\b([^>]*?)(\/?)>/g;
  let x: RegExpExecArray | null;
  while ((x = re.exec(src))) {
    const [full, close, name0, , selfClose] = x;
    const name = name0.toLowerCase();
    if (close) { if (name === "g" && stack.length > 1) stack.pop(); continue; }
    const top = stack[stack.length - 1];
    const tag = full;
    const m = mul(top.m, parseTransform(attr(tag, "transform")));
    const fill = attr(tag, "fill") ?? styleProp(tag, "fill") ?? top.fill;
    const rule = attr(tag, "fill-rule") ?? styleProp(tag, "fill-rule") ?? top.rule;
    if (name === "svg" || name === "g") {
      if (name === "g" && !selfClose) stack.push({ m, fill, rule });
      continue;
    }
    const d = shapeToPath(name, tag);
    if (!d) continue;
    const opacity = parseFloat(attr(tag, "opacity") ?? styleProp(tag, "opacity") ?? "1");
    const L = lum(fill ?? "#000");
    if (L === null || opacity < 0.2) continue; // fill none / invisible
    const b = pathBBox(d, m);
    if (!b) continue;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    if (L > 225) {
      // White-ish: either the background panel (drop) or a knockout/counter drawn over a dark shape.
      // Fold knockouts into the dark shape beneath as an extra evenodd subpath.
      if (cw && ch && bw >= cw * 0.9 && bh >= ch * 0.9) continue;
      for (let j = shapes.length - 1; j >= 0; j--) {
        const t = shapes[j];
        if (t.m.every((v, q) => Math.abs(v - m[q]) < 1e-9) && t.box && b.x0 >= t.box.x0 - 1e-6 && b.x1 <= t.box.x1 + 1e-6 && b.y0 >= t.box.y0 - 1e-6 && b.y1 <= t.box.y1 + 1e-6) {
          t.d += " " + d.replace(/^\s*m/, "M"); t.evenodd = true; break;
        }
      }
      continue;
    }
    // full-canvas mid-tone fill is a background panel too
    if (cw && ch && bw >= cw * 0.97 && bh >= ch * 0.97 && Math.abs(b.x0 - cx0) < cw * 0.02 && Math.abs(b.y0 - cy0) < ch * 0.02 && L > 150) continue;
    shapes.push({ d, m, evenodd: rule === "evenodd", box: b });
  }
  if (!shapes.length) return null;

  const box = emptyBox();
  for (const s of shapes) pathBBox(s.d, s.m, box);
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  if (!(w > 0 || h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  const k = 192 / Math.max(w, h, 1e-6);
  const tx = 120 - ((box.x0 + box.x1) / 2) * k, ty = 120 - ((box.y0 + box.y1) / 2) * k;
  const paths = shapes.map((s) => {
    const mm = mul([k, 0, 0, k, tx, ty], s.m);
    const t = mm.every((v, i) => Math.abs(v - ID[i]) < 1e-9) ? "" : ` transform="matrix(${mm.map(r3).join(" ")})"`;
    return `<path d="${s.d.replace(/\s+/g, " ").trim()}"${t}${s.evenodd ? ' fill-rule="evenodd"' : ""} fill="currentColor"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><g fill="currentColor">${paths.join("")}</g></svg>`;
}
