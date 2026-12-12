// Usage: npx tsx scripts/board-demo.ts <runId> <out.png> [collage|swiss|editorial] [inline]
// Renders the code-built brand board from a finished production run's assets, locally.
import fs from "node:fs";
import { renderComp } from "../src/worker/compose";
import { buildBoard, budgetOf, inlineMark } from "../src/worker/compose/board";
const [runId, out = "board.png", layout = "collage", grammar = ""] = process.argv.slice(2);
const B = "https://imperfect.rayhankhilji.workers.dev", UA = { "user-agent": "Mozilla/5.0" };
const fetchAsset = async (p: string) => { const b = fs.readFileSync("public" + p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const get = async (u: string) => new Uint8Array(await (await fetch(u.startsWith("/") ? B + u : u, { headers: UA })).arrayBuffer());
const s: any = await (await fetch(`${B}/api/runs/${runId}/state`, { headers: UA })).json();
const d = s.direction;
const images: Record<string, Uint8Array> = {};
for (const g of s.gens) images[g.id] = await get(g.url);
const ids = s.gens.map((g: any) => g.id);
const sym = grammar === "inline" ? inlineMark(s.logo.svg) : s.logo.svg;
const comp = buildBoard({
  name: s.company.name, line: d.line ?? s.company.oneLiner?.split(/[.,]/)[0] ?? s.company.name, descriptor: d.descriptor ?? "brand identity system",
  layout: layout as any, budget: budgetOf(d.palette), treat: { kind: "grain", amount: 0.12 },
  ui: d.ui ?? { title: s.company.name, rows: [{ label: "First item", status: "running" }, { label: "Second item", status: "running" }, { label: "Third item", status: "review" }, { label: "Fourth item", status: "done" }], prompt: "Tell it what you need" },
  fonts: { display: d.type.display, text: d.type.text, mono: d.type.mono },
  img: { mood: ids[0], land: ids[3] ?? ids[0], subject: ids[2] ?? ids[1], texture: ids[1] },
});
const t = Date.now();
const r = await renderComp(comp, { images, logo: { symbolSvg: sym, wordmarkSvg: s.logo.wordmarkSvg }, fonts: { display: d.type.display, text: d.type.text, mono: d.type.mono, displayWeight: d.type.weight ?? 600 } }, fetchAsset);
fs.writeFileSync(out, r.png);
console.log(out, Date.now() - t, "ms", r.warnings.slice(0, 5));
