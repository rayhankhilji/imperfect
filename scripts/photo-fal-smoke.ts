// npx tsx scripts/photo-fal-smoke.ts   (needs FAL_KEY)
import { generateImages, FAL_MODEL } from "../src/worker/photo/fal";
const key = process.env.FAL_KEY;
if (!key) { console.log("FAL_KEY not set; skipping."); process.exit(0); }
const t = Date.now();
const r = await generateImages(
  ["Calm sea horizon at dawn, flat glassy water, thin mist, pale peach and blue. Shot on medium format film, fine film grain. No text, no letters, no numbers, no logos, no markings, no watermark."],
  { key, aspect: "16:9" },
);
console.log(FAL_MODEL, `${Date.now() - t}ms`, r);
