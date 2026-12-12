import type { Env } from "./env";
import { loadFont, textPath, type Font } from "./render/text";
import { rasterize } from "./render/raster";
import { produceKit } from "./kit/produce";
import { buildZip } from "./kit/zip";

// Local-only smoke test of the kit producer inside workerd (no API keys needed).
export async function devKit(env: Env) {
  const t0 = Date.now();
  const fetchAsset = async (p: string) => (await env.ASSETS.fetch(new Request("http://localhost" + p))).arrayBuffer();
  const [d, t, m] = await Promise.all([loadFont("inter-tight", 600, fetchAsset), loadFont("inter-tight", 400, fetchAsset), loadFont("jetbrains-mono", 500, fetchAsset)]);
  const tf = (f: Font) => (s: string, size: number, o?: any) => textPath(f, s, size, o);
  const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="24"><path d="M 120 36 A 84 84 0 1 1 47.25 78"/><rect x="36" y="36" width="36" height="36" fill="currentColor" stroke="none"/></svg>`;
  let grid = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="0.75">`;
  for (let x = 0; x <= 240; x += 20) grid += `<line x1="${x}" y1="0" x2="${x}" y2="240"/><line x1="0" y1="${x}" x2="240" y2="${x}"/>`;
  grid += `<circle cx="120" cy="120" r="84"/></svg>`;
  const files: string[] = [];
  const res = await produceKit(
    {
      T: { display: tf(d), text: tf(t), mono: tf(m) },
      name: "tern",
      wordmarkText: "tern",
      palette: { ink: { hex: "#141414", name: "Ink", contrast: 16.9 }, paper: { hex: "#F2F1EC", name: "Paper", contrast: 16.9 }, fog: { hex: "#D9D7CF", name: "Fog", contrast: 1.3 }, accent: { hex: "#2F4BFF", name: "Signal", contrast: 6.1 } },
      type: { display: "inter-tight", text: "inter-tight", mono: "jetbrains-mono", tracking: -0.02, weight: 600 },
      mark: { svg: mark, gridSvg: grid, name: "open ring", system: "Radial · one 300° arc + one module · 24u" },
      photos: [],
      oneLiner: "A small, fast job queue for Postgres.",
      url: "tern.dev",
      brief: { direction: "Ledger", moodWords: ["ruled", "exact", "quiet"] },
    } as any,
    (svg, o) => rasterize(svg, o),
    (f) => files.push(f.path),
  );
  const t1 = Date.now();
  const zip = buildZip(res.files.map((f) => ({ path: f.path, data: f.data })));
  await env.KV.put("devtest/identity.png", res.files.find((f) => f.path.includes("identity") && f.path.endsWith(".png"))!.data as Uint8Array, { metadata: { type: "image/png" } });
  return { ms: t1 - t0, zipMs: Date.now() - t1, files: files.length, zipBytes: zip.length, first: files.slice(0, 5) };
}
