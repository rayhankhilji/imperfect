// Viewport screenshot of a URL via Firecrawl v2 /scrape (1440x900, not full page). Workers-safe (fetch only).
import type { Env } from "../env";

export async function screenshot(
  env: Pick<Env, "FIRECRAWL_API_KEY">,
  url: string,
): Promise<{ url: string; title?: string; png: Uint8Array } | null> {
  if (!env.FIRECRAWL_API_KEY) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25_000);
  try {
    const r = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      signal: ctl.signal,
      headers: { Authorization: `Bearer ${env.FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: [{ type: "screenshot", fullPage: false, viewport: { width: 1440, height: 900 } }],
        onlyMainContent: false,
        waitFor: 1500,
        timeout: 22_000,
      }),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { success?: boolean; data?: { screenshot?: string; metadata?: { title?: string; ogTitle?: string; url?: string; sourceURL?: string } } };
    const shot = j?.data?.screenshot;
    if (j?.success === false || !shot) return null;
    let bytes: Uint8Array;
    if (shot.startsWith("data:")) {
      const b64 = shot.slice(shot.indexOf(",") + 1);
      const bin = atob(b64);
      bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    } else {
      const ir = await fetch(shot, { signal: ctl.signal });
      if (!ir.ok) return null;
      bytes = new Uint8Array(await ir.arrayBuffer());
    }
    if (bytes.length < 1000) return null;
    const m = j.data?.metadata;
    return { url: m?.url || m?.sourceURL || url, title: m?.title || m?.ogTitle, png: bytes };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
