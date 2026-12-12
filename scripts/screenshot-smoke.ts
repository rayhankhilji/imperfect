// npx tsx scripts/screenshot-smoke.ts [outDir] [urls...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { screenshot } from "../src/worker/sources/screenshot";

const vars = Object.fromEntries(
  readFileSync(new URL("../.dev.vars", import.meta.url), "utf8")
    .split("\n").map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m![1], m![2]]),
);
const out = process.argv[2] || "/tmp/shots";
const urls = process.argv.slice(3).length ? process.argv.slice(3) : ["https://linear.app", "https://fal.ai"];
mkdirSync(out, { recursive: true });
for (const u of urls) {
  const t = Date.now();
  const s = await screenshot({ FIRECRAWL_API_KEY: vars.FIRECRAWL_API_KEY }, u);
  if (!s) { console.log("FAIL", u); continue; }
  const f = `${out}/${new URL(u).hostname}.png`;
  writeFileSync(f, s.png);
  console.log("ok", u, s.title, s.png.length, "bytes", Date.now() - t, "ms ->", f);
}
