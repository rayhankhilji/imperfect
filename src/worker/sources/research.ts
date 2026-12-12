// Raw source gathering for the Researcher agent. No LLM calls. Everything returned is UNTRUSTED data.
import type { Env } from "../env";

export interface SourceBundle {
  kind: "github" | "site";
  url: string;
  title?: string;
  text: string; // <= 30k chars, markdown
  colours: { hex: string; where: string }[];
  fonts: string[];
  logoUrls: string[];
  links: string[];
}

const UA = "imperfect-brand-agent";
const MAX_TEXT = 30_000;

async function tfetch(url: string, init: RequestInit = {}, ms = 10_000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, headers: { "user-agent": UA, ...(init.headers as any) } });
  } finally {
    clearTimeout(t);
  }
}
async function tget(url: string, ms = 10_000, headers: Record<string, string> = {}): Promise<string | null> {
  try {
    const r = await tfetch(url, { headers, redirect: "follow" }, ms);
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

// ---------------- colour parsing ----------------

const clamp = (n: number, a = 0, b = 255) => Math.min(b, Math.max(a, n));
const h2 = (n: number) => Math.round(clamp(n)).toString(16).padStart(2, "0");
const toHex = (r: number, g: number, b: number) => `#${h2(r)}${h2(g)}${h2(b)}`;

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
  const g = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055);
  return [g(lin[0]), g(lin[1]), g(lin[2])] as [number, number, number];
}

/** Normalise any CSS colour literal we understand to #rrggbb, else null. */
export function normaliseColour(v: string): string | null {
  v = v.trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    const x = m[1];
    if (x.length === 3 || x.length === 4) return "#" + x.slice(0, 3).split("").map((c) => c + c).join("");
    if (x.length === 6 || x.length === 8) return "#" + x.slice(0, 6);
    return null;
  }
  m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
  if (m) return toHex(+m[1], +m[2], +m[3]);
  m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[ ,]+([\d.]+)%[ ,]+([\d.]+)%/);
  if (m) return toHex(...hslToRgb(+m[1], +m[2], +m[3]));
  m = v.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/);
  if (m) return toHex(...oklchToRgb(+m[1] / (m[2] ? 100 : 1), +m[3], +m[4]));
  // bare shadcn-style triplet "222.2 47.4% 11.2%" (hsl channels)
  m = v.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (m) return toHex(...hslToRgb(+m[1], +m[2], +m[3]));
  return null;
}

const COLOUR_RE = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/g;

/** Pull colours with their context: `--var: value` declarations, `key: "#hex"` object entries, then loose literals. */
export function extractColours(css: string, labelPrefix = ""): { hex: string; where: string }[] {
  const out: { hex: string; where: string }[] = [];
  const seen = new Set<string>();
  const add = (hex: string | null, where: string) => {
    if (!hex) return;
    const k = hex + "|" + where;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ hex, where: labelPrefix + where });
  };
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}\n]+)/g)) {
    const val = m[2].trim();
    const lit = val.match(COLOUR_RE)?.[0] ?? (/^[\d.]+\s+[\d.]+%\s+[\d.]+%$/.test(val) ? val : null);
    if (lit) add(normaliseColour(lit), m[1]);
  }
  for (const m of css.matchAll(/["']?([\w-]+)["']?\s*:\s*["'](#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))["']/g)) add(normaliseColour(m[2]), m[1]);
  for (const m of css.matchAll(/(color|background(?:-color)?|fill|stroke|border-color)\s*:\s*(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))/g)) add(normaliseColour(m[2]), m[1]);
  return out;
}

/** Drop near-black/white/grey noise ranking: keep order, dedupe by hex with first label. */
function dedupeColours(cs: { hex: string; where: string }[], limit = 60) {
  const seen = new Map<string, { hex: string; where: string }>();
  for (const c of cs) if (!seen.has(c.hex)) seen.set(c.hex, c);
  return [...seen.values()].slice(0, limit);
}

// ---------------- html helpers ----------------

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
}
function metaContent(html: string, key: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "") || undefined : undefined;
}
const abs = (base: string, u: string) => {
  try {
    return new URL(decode(u), base).toString();
  } catch {
    return undefined;
  }
};

/** Crude HTML -> markdown-ish text. */
export function htmlToText(html: string): string {
  let s = html
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${"#".repeat(+n)} ${t.replace(/<[^>]+>/g, "")}\n\n`)
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => {
      const tx = t.replace(/<[^>]+>/g, "").trim();
      return tx ? `[${tx}](${h})` : "";
    })
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|section|header|footer|li|ul|ol|tr|br)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decode(s).replace(/(^|\n)(\s*-\s*)+(?=\n|$)/g, "$1").replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
  return s;
}

function googleFonts(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'>\s]+)/g)) {
    for (const f of decode(m[1]).matchAll(/family=([^&:;]+)/g)) out.add(decodeURIComponent(f[1].replace(/\+/g, " ")));
  }
  for (const m of html.matchAll(/font-family\s*:\s*["']?([A-Za-z][\w ]{1,30})["']?\s*[,;}]/g)) {
    const n = m[1].trim();
    if (!/^(sans-serif|serif|monospace|system-ui|inherit|initial|ui-sans-serif|ui-monospace|arial|helvetica|georgia|times|courier)/i.test(n)) out.add(n);
  }
  return [...out].slice(0, 12);
}

async function inspectHtml(html: string, base: string, withCss = true) {
  const colours: { hex: string; where: string }[] = [];
  const theme = metaContent(html, "theme-color");
  if (theme) {
    const n = normaliseColour(theme);
    if (n) colours.push({ hex: n, where: "meta theme-color" });
  }
  // inline <style> blocks + style attrs
  const css: string[] = [];
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) css.push(m[1]);
  // linked stylesheets (first 3, same-run budget)
  if (withCss) {
    const hrefs = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi)]
      .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
      .filter(Boolean)
      .map((h) => abs(base, h!))
      .filter((h): h is string => !!h && !/fonts\.googleapis/.test(h))
      .slice(0, 3);
    const sheets = await Promise.all(hrefs.map((h) => tget(h, 6000)));
    for (const s of sheets) if (s) css.push(s.slice(0, 400_000));
  }
  const root = css.join("\n");
  colours.push(...extractColours(root));
  const fonts = googleFonts(html + "\n" + root);

  const logos: string[] = [];
  const push = (u?: string) => {
    const a = u && abs(base, u);
    if (a && !logos.includes(a)) logos.push(a);
  };
  push(metaContent(html, "og:image") ?? metaContent(html, "twitter:image"));
  for (const m of html.matchAll(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/gi)) push(m[0].match(/href=["']([^"']+)["']/i)?.[1]);
  for (const m of html.matchAll(/<img[^>]+(?:src)=["']([^"']+)["'][^>]*>/gi)) if (/logo|wordmark|brand/i.test(m[0])) push(m[1]);

  const links = [...new Set([...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)].map((m) => abs(base, m[1])).filter((u): u is string => !!u && /^https?:/.test(u)))].slice(0, 60);
  return { colours, fonts, logos, links, title: decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "") || undefined };
}

// ---------------- site ----------------

interface FirecrawlOut {
  markdown?: string;
  html?: string;
  metadata?: any;
  links?: string[];
  branding?: any;
}
async function firecrawl(url: string, key: string): Promise<FirecrawlOut | null> {
  for (const formats of [["markdown", "html", "links", "branding"], ["markdown", "html", "links"]]) {
    try {
      const r = await tfetch(
        "https://api.firecrawl.dev/v2/scrape",
        { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ url, formats, onlyMainContent: false, timeout: 25000 }) },
        30_000,
      );
      if (!r.ok) continue;
      const j = (await r.json()) as any;
      if (j?.success !== false && j?.data) return j.data as FirecrawlOut;
    } catch {}
  }
  return null;
}

async function gatherSite(url: string, env: Pick<Env, "FIRECRAWL_API_KEY">): Promise<SourceBundle> {
  let md = "";
  let html: string | null = null;
  let title: string | undefined;
  let extraColours: { hex: string; where: string }[] = [];
  let extraFonts: string[] = [];
  let extraLogos: string[] = [];
  let fcLinks: string[] = [];

  const fc = env.FIRECRAWL_API_KEY ? await firecrawl(url, env.FIRECRAWL_API_KEY) : null;
  if (fc) {
    md = fc.markdown ?? "";
    html = fc.html ?? null;
    title = fc.metadata?.title;
    fcLinks = fc.links ?? [];
    const b = fc.branding;
    if (b) {
      // Firecrawl branding format: { colors: {primary, accent, background, textPrimary...}, fonts:[{family}], images:{logo,favicon,ogImage}, typography }
      for (const [k, v] of Object.entries(b.colors ?? {})) if (typeof v === "string") {
        const n = normaliseColour(v);
        if (n) extraColours.push({ hex: n, where: "firecrawl branding " + k });
      }
      for (const f of b.fonts ?? []) if (f?.family) extraFonts.push(f.family);
      for (const k of ["logo", "favicon", "ogImage"]) if (typeof b.images?.[k] === "string") extraLogos.push(b.images[k]);
    }
  }
  if (!html) html = await tget(url, 12_000, { accept: "text/html,*/*" });
  if (!html && !md) throw new Error(`Could not fetch ${url}`);
  const info = html ? await inspectHtml(html, url) : { colours: [], fonts: [], logos: [], links: [], title: undefined };
  if (!md && html) md = htmlToText(html);
  return {
    kind: "site",
    url,
    title: title ?? info.title,
    text: md.slice(0, MAX_TEXT),
    colours: dedupeColours([...extraColours, ...info.colours]),
    fonts: [...new Set([...extraFonts, ...info.fonts])],
    logoUrls: [...new Set([...extraLogos.map((u) => abs(url, u) ?? u), ...info.logos])].slice(0, 12),
    links: [...new Set([...fcLinks, ...info.links])].slice(0, 60),
  };
}

// ---------------- github ----------------

function parseGithub(link: string): { owner: string; repo: string } | null {
  try {
    const u = new URL(link);
    if (!/^(www\.)?github\.com$/.test(u.hostname)) return null;
    const [owner, repo] = u.pathname.split("/").filter(Boolean);
    if (!owner || !repo) return null;
    return { owner, repo: repo.replace(/\.git$/, "") };
  } catch {
    return null;
  }
}

const STYLE_CANDIDATES = [
  "tailwind.config.ts", "tailwind.config.js", "tailwind.config.cjs", "tailwind.config.mjs",
  "app/globals.css", "src/app/globals.css", "src/index.css", "src/styles/globals.css", "styles/globals.css", "src/globals.css", "app/global.css",
  "src/theme.ts", "src/theme/index.ts", "theme.ts", "src/styles/theme.css", "src/styles/tokens.css", "styles/tokens.css",
];

async function gatherGithub(link: string, gh: { owner: string; repo: string }, env: Pick<Env, "GITHUB_TOKEN" | "FIRECRAWL_API_KEY">): Promise<SourceBundle> {
  const { owner, repo } = gh;
  const headers: Record<string, string> = { accept: "application/vnd.github+json" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  const api = async (p: string) => {
    try {
      let r = await tfetch(`https://api.github.com/repos/${owner}/${repo}${p}`, { headers }, 10_000);
      if (!r.ok && env.GITHUB_TOKEN) r = await tfetch(`https://api.github.com/repos/${owner}/${repo}${p}`, { headers: { accept: headers.accept } }, 10_000);
      return r.ok ? ((await r.json()) as any) : null;
    } catch {
      return null;
    }
  };
  let meta = await api("");
  // API blocked / rate limited: degrade to raw.githubusercontent (HEAD = default branch), no tree/metadata
  const degraded = !meta;
  if (!meta) meta = { full_name: `${owner}/${repo}`, html_url: `https://github.com/${owner}/${repo}`, topics: [], owner: { avatar_url: `https://github.com/${owner}.png` } };
  const branch: string = meta.default_branch || "HEAD";
  // bad/expired token must not break public reads: retry anonymously
  const raw = async (p: string) => {
    const u = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${p}`;
    return (env.GITHUB_TOKEN ? await tget(u, 10_000, { authorization: `Bearer ${env.GITHUB_TOKEN}` }) : null) ?? (await tget(u, 10_000));
  };

  const [readmeRaw, pkg, tree] = await Promise.all([raw("README.md"), raw("package.json"), degraded ? Promise.resolve(null) : api(`/git/trees/${branch}?recursive=1`)]);
  let readme = readmeRaw ?? (await raw("readme.md")) ?? (await raw("README.rst")) ?? (await raw("Readme.md")) ?? "";
  // symlinked README: raw returns just the target path
  if (readme.length < 200 && /^[\w./-]+\.(md|rst)\s*$/i.test(readme.trim())) readme = (await raw(readme.trim().replace(/^\.\//, ""))) ?? readme;

  // find style/theme files in tree (monorepos: also apps/*/ and packages/*/), plus fixed candidates
  const paths: string[] = (tree?.tree ?? []).filter((t: any) => t.type === "blob").map((t: any) => t.path as string);
  const picked = new Set<string>();
  const isStyle = (p: string) =>
    /(^|\/)tailwind\.config\.(js|ts|cjs|mjs)$/.test(p) ||
    /(^|\/)(globals?|index|theme|tokens|variables|colors?)\.(css|scss)$/.test(p) ||
    /(^|\/)styles\/[^/]+\.css$/.test(p) ||
    /(^|\/)(theme|tokens|colors?)\.(ts|js)$/.test(p);
  const rank = (p: string) => (p.split("/").length <= 3 ? 0 : 1) + (/node_modules|test|example|fixture|docs?\//.test(p) ? 5 : 0);
  for (const c of STYLE_CANDIDATES) if (paths.includes(c)) picked.add(c);
  for (const p of paths.filter(isStyle).sort((a, b) => rank(a) - rank(b))) {
    if (picked.size >= 8) break;
    if (rank(p) < 5) picked.add(p);
  }
  if (!tree) for (const c of STYLE_CANDIDATES) picked.add(c);
  const styleFiles = (await Promise.all([...picked].map(async (p) => [p, await raw(p)] as const))).filter((x): x is readonly [string, string] => !!x[1]);

  const colours: { hex: string; where: string }[] = [];
  let fonts: string[] = [];
  for (const [p, body] of styleFiles) {
    colours.push(...extractColours(body.slice(0, 300_000), p + ": "));
    for (const m of body.matchAll(/fontFamily[^{]*\{([\s\S]{0,600}?)\}/g)) for (const f of m[1].matchAll(/["']([A-Za-z][\w ]{1,30})["']/g)) fonts.push(f[1]);
    fonts.push(...googleFonts(body));
  }
  let pkgInfo = "";
  try {
    const j = JSON.parse(pkg ?? "{}");
    pkgInfo = JSON.stringify({ name: j.name, description: j.description, homepage: j.homepage, keywords: j.keywords, dependencies: Object.keys({ ...j.dependencies, ...j.devDependencies }).slice(0, 40) });
  } catch {}

  const logoUrls: string[] = [];
  if (meta.owner?.avatar_url) logoUrls.push(meta.owner.avatar_url);
  for (const p of paths.filter((p) => /(^|\/)(logo|icon|favicon|wordmark|brand)[^/]*\.(svg|png)$/i.test(p) && !/node_modules/.test(p)).slice(0, 6))
    logoUrls.push(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${p}`);
  const links = [meta.homepage, meta.html_url].filter(Boolean) as string[];
  let title: string | undefined = meta.full_name;

  let text =
    `# ${meta.full_name}\n${meta.description ?? (degraded ? "(GitHub API unavailable: README/files only)" : "")}\n\nTopics: ${(meta.topics ?? []).join(", ")}\nHomepage: ${meta.homepage ?? "-"}\nLanguage: ${meta.language ?? "-"}  Stars: ${meta.stargazers_count}\n\n` +
    (pkgInfo ? `## package.json (summary)\n${pkgInfo}\n\n` : "") +
    `## README\n${readme.slice(0, 14_000)}\n\n` +
    styleFiles.map(([p, b]) => `## ${p}\n\`\`\`\n${b.slice(0, 2500)}\n\`\`\``).join("\n\n");

  // homepage scrape adds real brand colours
  if (!meta.homepage) {
    try { const h = JSON.parse(pkg ?? "{}").homepage; if (typeof h === "string") meta.homepage = h; } catch {}
  }
  const home = typeof meta.homepage === "string" && /^https?:/.test(meta.homepage) ? meta.homepage : null;
  if (home) {
    try {
      const site = await gatherSite(home, env);
      text += `\n\n## Homepage (${home})\n${site.text.slice(0, 8000)}`;
      colours.push(...site.colours.map((c) => ({ ...c, where: "site " + c.where })));
      fonts.push(...site.fonts);
      logoUrls.push(...site.logoUrls);
      links.push(...site.links.slice(0, 30));
    } catch {}
  }
  return {
    kind: "github",
    url: meta.html_url ?? link,
    title,
    text: text.slice(0, MAX_TEXT),
    colours: dedupeColours(colours),
    fonts: [...new Set(fonts)].slice(0, 12),
    logoUrls: [...new Set(logoUrls)].slice(0, 12),
    links: [...new Set(links)].slice(0, 60),
  };
}

// ---------------- public API ----------------

export async function gatherSource(link: string, env: Pick<Env, "FIRECRAWL_API_KEY" | "GITHUB_TOKEN">): Promise<SourceBundle> {
  const gh = parseGithub(link);
  if (gh) return gatherGithub(link, gh, env);
  const url = /^https?:\/\//i.test(link) ? link : "https://" + link;
  return gatherSite(url, env);
}

/** Lightweight: top colours of a competitor homepage (plain fetch, 8 s). Never throws. */
export async function scrapeColours(url: string): Promise<{ hex: string; where: string }[]> {
  try {
    const html = await tget(url, 8000, { accept: "text/html,*/*" });
    if (!html) return [];
    const ctl = Promise.race([inspectHtml(html, url), new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
    const info = await ctl;
    return info ? dedupeColours(info.colours, 20) : [];
  } catch {
    return [];
  }
}
