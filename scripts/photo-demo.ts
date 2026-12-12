// npx tsx scripts/photo-demo.ts
import { writeFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { decode, resize, encodePng, grain, duotone, tritone, dither, ascii, asciiSvg, develop } from "../src/worker/photo/treat";

const OUT = "/tmp/claude-0/s/657422640221/scratchpad/photo";
mkdirSync(OUT, { recursive: true });
const pal = { ink: "#141414", paper: "#F2F1EC", fog: "#D9D7CF", accent: "#2F4BFF" };
const SRC: Record<string, string> = {
  a: process.env.PHOTO_A ?? "https://commons.wikimedia.org/wiki/Special:FilePath/Lone_Cypress.jpg?width=1600",
  b: process.env.PHOTO_B ?? "https://commons.wikimedia.org/wiki/Special:FilePath/Matterhorn_from_Domh%C3%BCtte_-_2.jpg?width=1600",
};
const ms = async <T>(label: string, f: () => T) => { const t = performance.now(); const r = f(); console.log(label.padEnd(14), Math.round(performance.now() - t), "ms"); return r; };

for (const [k, url] of Object.entries(SRC)) {
  const f = `${OUT}/src-${k}.jpg`;
  if (!existsSync(f)) {
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "imperfect-demo/0.1 (hackathon)" } });
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    writeFileSync(f, new Uint8Array(await r.arrayBuffer()));
  }
  console.log("==", k);
  const bytes = new Uint8Array(readFileSync(f));
  const raw0 = await ms("decode", () => decode(bytes));
  const raw = await ms("resize1600", () => resize(raw0, 1600));
  console.log(raw.width, "x", raw.height);
  const w = (n: string, img: ReturnType<typeof grain>) => writeFileSync(`${OUT}/${k}-${n}.png`, encodePng(img));
  w("raw", raw);
  w("grain", await ms("grain", () => grain(raw, 0.06, 3)));
  w("duotone", await ms("duotone", () => duotone(raw, pal.ink, pal.paper)));
  w("tritone", await ms("tritone", () => tritone(raw, pal.ink, pal.accent, pal.paper)));
  w("dither1", await ms("dither fs x1", () => dither(raw, pal.ink, pal.paper, { scale: 1 })));
  w("dither3", await ms("dither fs x3", () => dither(raw, pal.ink, pal.paper, { scale: 3 })));
  w("bayer2", await ms("dither bayer x2", () => dither(raw, pal.ink, pal.paper, { scale: 2, mode: "bayer" })));
  const a = await ms("ascii", () => ascii(raw, 96));
  writeFileSync(`${OUT}/${k}-ascii.svg`, asciiSvg(a, { ink: pal.ink, paper: pal.paper, cell: 10 }));
  writeFileSync(`${OUT}/${k}-ascii.txt`, a.lines.join("\n"));
  const dev = await ms("develop", () => develop(raw, pal));
  writeFileSync(`${OUT}/${k}-develop-treated.png`, dev.treated);
  writeFileSync(`${OUT}/${k}-develop-dither.png`, dev.dither);
  const t = performance.now(); encodePng(raw); console.log("encodePng".padEnd(14), Math.round(performance.now() - t), "ms");
}
