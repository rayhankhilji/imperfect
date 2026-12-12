// npx tsx scripts/sources-research-smoke.ts [link ...]
import { gatherSource, scrapeColours } from "../src/worker/sources/research";
const env: any = { FIRECRAWL_API_KEY: process.env.FIRECRAWL_API_KEY, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
const links = process.argv.slice(2).length ? process.argv.slice(2) : ["https://github.com/vercel/next.js", "https://linear.app"];
for (const l of links) {
  const t = Date.now();
  try {
    const s = await gatherSource(l, env);
    console.log(`\n== ${l} -> ${s.kind} ${s.url} (${Date.now() - t}ms)\ntitle: ${s.title}\ntext: ${s.text.length} chars | ${s.text.slice(0, 160).replace(/\n/g, " ")}`);
    console.log("colours:", s.colours.slice(0, 12).map((c) => `${c.hex} ${c.where}`).join("\n         "));
    console.log("fonts:", s.fonts.join(", "), "\nlogos:", s.logoUrls.slice(0, 4), "\nlinks:", s.links.length);
  } catch (e) { console.log(l, "ERR", e); }
}
console.log("\nscrapeColours(stripe):", await scrapeColours("https://stripe.com"));
