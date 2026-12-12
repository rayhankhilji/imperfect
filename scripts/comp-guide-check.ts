// Renders the 6 COMP_GUIDE recipes to verify they are valid JSON and render: npx tsx scripts/comp-guide-check.ts
import fs from "node:fs";
import { COMP_GUIDE, renderComp } from "../src/worker/compose";
const PH = "/tmp/claude-0/s/657422640221/scratchpad/kit/ph";
const sym = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="currentColor" d="M50 4L94 94L6 94Z"/></svg>`;
const wm = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80"><rect width="300" height="80" fill="currentColor"/></svg>`;
const assets = { images: { g1: new Uint8Array(fs.readFileSync(`${PH}/Fronalpstock_big.jpg`)), g2: new Uint8Array(fs.readFileSync(`${PH}/Hopetoun_falls.jpg`)) }, logo: { symbolSvg: sym, wordmarkSvg: wm }, fonts: { display: "bricolage-grotesque", text: "space-grotesk", mono: "space-mono", displayWeight: 700 } };
const fetchAsset = async (p: string) => { const b = fs.readFileSync("public" + p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const parts = COMP_GUIDE.split(/\n\d [^:{]+: /).slice(1);
for (const [i, p] of parts.entries()) {
  const c = JSON.parse(p.trim()); c.id = "g" + i; c.name = "g";
  const r = await renderComp(c, assets, fetchAsset);
  fs.writeFileSync(`/tmp/claude-0/s/657422640221/scratchpad/comp/guide-${i + 1}.png`, r.png);
  console.log(i + 1, r.ms + "ms", r.warnings);
}
