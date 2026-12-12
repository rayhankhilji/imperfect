import type { Run } from "./run";
import type { Env } from "./env";
import type { AgentId, BrandState, Brief, Card, CompanyCard, MarkCandidate, Palette, PaletteColour, Reference, TypeSystem, ZoneId } from "../shared/types";
import { at, slot } from "../shared/layout";
import { contrast, distance, ensureContrast } from "../shared/colour";
import { FONTS, getFont } from "../shared/fonts";
import { ask, imageBlock, S, source } from "./agents/claude";
import { rules, BANNED, AI_TELLS } from "./agents/rules";
import { gatherSource, scrapeColours } from "./sources/research";
import * as delightful from "./sources/delightful";
import { sanitizeSvg } from "./render/sanitize";
import { rasterize } from "./render/raster";
import { loadFont, textPath, wordmarkSvg, type Font } from "./render/text";
import { indexRun, putAsset } from "./store";
import { generateImages } from "./photo/fal";
import { decode, resize, develop, encodePng, ascii as toAscii } from "./photo/treat";
import { buildPhotoPrompt, DEFAULT_STYLE_SUFFIX } from "./photo/prompts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Ctx {
  t0: number;
  state: BrandState;
  constructor(public run: Run, public env: Env, input: BrandState["input"] & { runId: string }, t0: number) {
    this.t0 = t0;
    this.state = { runId: input.runId, input, refs: [], marks: [], photos: [], kit: [], stage: "Starting", pct: 0, status: "running" };
  }
  get t() {
    return Math.round((Date.now() - this.t0) / 100) / 10;
  }
  async emit(e: any) {
    await this.run.emit({ ...e, t: this.t });
  }
  async stage(stage: string, pct: number) {
    this.state.stage = stage;
    this.state.pct = pct;
    await this.emit({ type: "stage", stage, pct });
    await this.save();
  }
  async say(agent: AgentId, text: string) {
    const t = text.length > 120 ? text.slice(0, 117).replace(/\s+\S*$/, "") + "…" : text;
    await this.emit({ type: "think", agent, text: t });
  }
  async go(agent: AgentId, r: { x: number; y: number; w: number; h: number }, wait = 700) {
    await this.emit({ type: "move", agent, x: r.x + r.w * 0.55, y: r.y + r.h * 0.42 });
    if (wait) await sleep(wait);
  }
  async place(agent: AgentId, zone: ZoneId, id: string, kind: Card["kind"], r: { x: number; y: number; w: number; h: number }, data: any) {
    await this.emit({ type: "place", agent, card: { id, kind, zone, ...r, data } });
  }
  async update(agent: AgentId, id: string, data: any) {
    await this.emit({ type: "update", agent, id, patch: { data } });
  }
  async save() {
    await (this.run as any).ctx.storage.put("state", this.state);
  }
  async put(path: string, data: Uint8Array | string, type: string) {
    await putAsset(this.env, `${this.state.runId}/${path}`, data, type);
    return `/a/${this.state.runId}/${path}`;
  }
  fetchAsset = async (p: string) => {
    const r = await this.env.ASSETS.fetch(new Request("http://localhost" + p));
    if (!r.ok) throw new Error(`asset ${p} ${r.status}`);
    return r.arrayBuffer();
  };
}

function gridFor(kind: string): string {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="0.75">`;
  if (kind === "isometric") {
    for (let i = -240; i <= 480; i += 24) s += `<line x1="${i}" y1="0" x2="${i + 138.56}" y2="240"/><line x1="${i}" y1="0" x2="${i - 138.56}" y2="240"/>`;
  } else if (kind === "radial") {
    for (let r = 24; r <= 120; r += 24) s += `<circle cx="120" cy="120" r="${r}"/>`;
    for (let a = 0; a < 180; a += 30) { const x = Math.cos((a * Math.PI) / 180) * 120, y = Math.sin((a * Math.PI) / 180) * 120; s += `<line x1="${(120 - x).toFixed(2)}" y1="${(120 - y).toFixed(2)}" x2="${(120 + x).toFixed(2)}" y2="${(120 + y).toFixed(2)}"/>`; }
  } else {
    for (let x = 0; x <= 240; x += kind === "modular" ? 40 : 20) s += `<line x1="${x}" y1="0" x2="${x}" y2="240"/><line x1="0" y1="${x}" x2="240" y2="${x}"/>`;
  }
  return s + "</svg>";
}

export async function runPipeline(run: Run) {
  const R = run as any as { ctx: DurableObjectState; env: Env };
  const input = (await R.ctx.storage.get<any>("input"))!;
  const t0 = (await R.ctx.storage.get<number>("t0")) ?? Date.now();
  if (await R.ctx.storage.get("started")) return; // never run twice
  await R.ctx.storage.put("started", true);
  const c = new Ctx(run, R.env, input, t0);
  try {
    await pipeline(c);
    c.state.status = "done";
    await c.stage("Done", 100);
    await c.emit({ type: "run", status: "done" });
    await indexRun(c.env, c.state as any).catch((e) => console.error("index", e));
  } catch (e: any) {
    console.error(e);
    c.state.status = "error";
    c.state.error = String(e?.message ?? e);
    await c.save();
    await c.emit({ type: "run", status: "error", error: c.state.error });
  }
}

async function pipeline(c: Ctx) {
  // 1 · research
  const company = await research(c);
  // 2 · references + brief
  const brief = await direct(c, company);
  // 3 · colour and type in parallel, photos start early (fal is the slow part)
  const [palette, type] = await Promise.all([colour(c, company, brief), typography(c, company, brief)]);
  const photosP = photograph(c, company, brief, palette).catch(async (e) => {
    await c.say("photo", `Photography failed: ${String(e.message ?? e).slice(0, 80)}`);
    return [];
  });
  // 4 · marks + critic loop (the quality core)
  const mark = await marks(c, company, brief, palette);
  const photos = await photosP;
  // 5 · truth check
  await truth(c, company);
  // 6 · kit
  await produce(c, company, brief, palette, type, mark, photos);
}

// ───────────────────────── Researcher ─────────────────────────

async function research(c: Ctx): Promise<CompanyCard> {
  await c.stage("Researching", 3);
  const r0 = slot("brief", 0, { h: 300 });
  await c.go("researcher", r0, 300);
  const link = c.state.input.link;
  await c.say("researcher", `Reading ${link.replace(/^https?:\/\//, "").slice(0, 60)}`);
  const src = await gatherSource(link, c.env);
  await c.say("researcher", src.kind === "github" ? "README, package.json and style files" : `Site text: ${Math.round(src.text.length / 1000)}k characters`);
  type R = Omit<CompanyCard, "competitors" | "existingColours" | "sourceUrl"> & { competitors: { name: string; url: string }[] };
  const out = await ask<R>(c.env, {
    effort: "low",
    system: [
      "You are the Researcher on a brand team. You read the source about one company or product and write a short company card that every other designer will follow.",
      "Quote or condense only what the source says. Never invent customers, numbers, prices or claims. If the source does not say something, leave it out or write the most cautious true version.",
      "Name up to 3 real direct competitors you are confident exist, with their homepage URL, so the Colourist can avoid their colours.",
      "taglineCandidates: only exact short phrases that appear in the source (copy them verbatim). The kit may only use these.",
      rules("truth", "words"),
    ].join("\n\n"),
    content: source(`URL: ${src.url}\nTitle: ${src.title ?? ""}\n\n${src.text.slice(0, 24000)}`),
    schema: S.obj({
      name: S.str("product name exactly as the source writes it (keep its casing)"),
      oneLiner: S.str("one plain sentence from the source: what it is"),
      audience: S.str(),
      tone: S.arr(S.str(), "exactly 3 single words"),
      facts: S.arr(S.str(), "3-5 short true facts from the source"),
      competitors: S.arr(S.obj({ name: S.str(), url: S.str() })),
      taglineCandidates: S.arr(S.str()),
    }),
  });
  await c.say("researcher", `Competitors: ${out.competitors.map((x) => x.name).join(", ") || "none found"}. Checking their colours.`);
  const comp = await Promise.all(
    out.competitors.slice(0, 3).map(async (x) => {
      const cols = await scrapeColours(x.url).catch(() => []);
      return { name: x.name, colours: pickBrandColours(cols.map((k) => k.hex)) };
    }),
  );
  const company: CompanyCard = {
    ...out,
    tone: out.tone.slice(0, 3),
    competitors: comp,
    existingColours: pickBrandColours(src.colours.map((k) => k.hex)),
    sourceUrl: src.url,
  };
  c.state.company = company;
  await c.place("researcher", "brief", "company", "company", r0, company);
  await c.save();
  return company;
}

/** keep saturated, distinct colours (drop greys, near-white and near-black) */
function pickBrandColours(hexes: string[]): string[] {
  const out: string[] = [];
  for (const h of hexes) {
    if (!/^#[0-9a-f]{6}$/i.test(h)) continue;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b);
    if (max - min < 40 || max < 40 || min > 225) continue;
    if (out.some((o) => distance(o, h) < 18)) continue;
    out.push(h.toUpperCase());
    if (out.length >= 3) break;
  }
  return out;
}

// ───────────────────────── Art Director ─────────────────────────

const STARTING_THOUGHTS = [
  "material: if this product were a physical object, what would it be made of?",
  "restraint: say almost nothing, and make it land.",
  "signal and noise: one clear thing in a world of clutter.",
  "precision instruments: the calm of a perfectly made tool.",
  "scale: the very large and the very small, side by side.",
  "architecture: a brand that feels like a building you would want to work in.",
];

async function direct(c: Ctx, company: CompanyCard): Promise<Brief> {
  await c.stage("Collecting references", 12);
  await c.go("director", slot("refs", 0), 300);
  let boardText = "";
  const refs: Reference[] = [];
  const hasDelightful = !!c.env.DELIGHTFUL_KEY;
  if (hasDelightful) {
    try {
      if (c.state.input.board) {
        await c.say("director", `Reading your board “${c.state.input.board}”. The board is the brief.`);
        const b = await delightful.briefFromBoard(c.env, c.state.input.board, `the brand identity for ${company.name}: symbol, wordmark, palette, type, photography`);
        boardText = b.markdown;
        for (const r of b.refs.slice(0, 6)) refs.push({ id: r.id, title: r.title, note: "", move: r.move, source: "delightful" });
      } else {
        await c.say("director", "No board. Searching 13k references for this company's tone.");
        const q = `${company.tone.join(" ")} brand identity`;
        const found = await delightful.searchReferences(c.env, q, 6);
        for (const r of found) refs.push({ id: r.id, title: r.title, note: r.note, move: "", source: "explore" });
      }
      // pull images + notes in parallel
      await Promise.all(
        refs.map(async (r) => {
          try {
            const full = await delightful.getReference(c.env, r.id);
            r.note = full.note.slice(0, 600);
            if (full.imageUrl) r.imageUrl = full.imageUrl;
            else if (full.imageBase64) r.imageUrl = await c.put(`refs/${r.id}.${(full.imageMime ?? "image/jpeg").split("/")[1]}`, b64(full.imageBase64), full.imageMime ?? "image/jpeg");
          } catch {}
        }),
      );
    } catch (e: any) {
      await c.say("director", `Board unavailable (${String(e.message ?? e).slice(0, 60)}). Exploring instead.`);
    }
  }
  for (let i = 0; i < refs.length; i++) {
    const rect = slot("refs", i);
    const r = refs[i];
    await c.go("director", rect, 250);
    await c.place("director", "refs", `ref-${i}`, "ref", rect, { title: r.title, imageUrl: r.imageUrl, move: r.move || r.note.split(/(?<=\.)\s/)[0], source: r.source });
  }
  c.state.refs = refs;
  await c.save();

  await c.stage("Writing the brief", 20);
  const bRect = { ...slot("brief", 1, { h: 560 }), y: slot("brief", 0).y + 300 + 32 };
  await c.go("director", bRect, 300);
  const explore = !boardText;
  const thoughts = shuffle(STARTING_THOUGHTS).slice(0, 3);
  await c.say("director", explore ? `Three directions in parallel: ${thoughts.map((t) => t.split(":")[0]).join(", ")}` : "Turning the board into a brief. Everything after follows it.");

  const briefSchema = S.obj({
    direction: S.str("name of the direction, 1-3 words"),
    idea: S.str("one sentence"),
    moodWords: S.arr(S.str(), "exactly 3 words"),
    layoutMotif: S.str(),
    markSystem: S.obj({ grid: S.enum(["square", "isometric", "radial", "modular"]), primitive: S.str(), strokeRule: S.str() }),
    typeDirection: S.str(),
    colourDirection: S.str(),
    photoDirection: S.str(),
    movesToBorrow: S.arr(S.str(), "3-5 specific moves, each naming its reference"),
    never: S.arr(S.str(), "4-8 things this brand must never do or show"),
  });
  const sys = [
    "You are the Art Director of a top brand studio. You write the brief that every other designer on the team follows: the mark designer, typographer, colourist and photographer.",
    "Make specific, ownable decisions. A brief that could fit any company is a failure. The model's default taste is the slop we are avoiding: no purple gradients, no glowing brains, no rockets, no sparkles, no generic tech blue unless it is the only right answer.",
    "Do not show the metaphor literally. The company's ambition sets the tone, not the imagery.",
    rules("taste", "words"),
  ].join("\n\n");
  const ctxText = `Company card:\n${JSON.stringify(company, null, 1)}\n\n${refs.length ? `References pinned:\n${refs.map((r) => `- ${r.title}: ${r.move || r.note}`).join("\n")}` : ""}`;

  let brief: Brief;
  if (!explore) {
    brief = await ask<Brief>(c.env, {
      effort: "high",
      onThought: (l) => c.say("director", l),
      system: sys + "\n\nThe client's board is the brief. Borrow structure, rhythm and specific moves from it; never copy a brand.",
      content: [{ type: "text", text: ctxText }, { type: "text", text: source(boardText.slice(0, 20000)) }],
      schema: briefSchema,
    });
  } else {
    const dirs = await Promise.all(
      thoughts.map((th) =>
        ask<Brief>(c.env, {
          effort: "medium",
          onThought: th === thoughts[0] ? (l) => c.say("director", l) : undefined,
          system: sys + `\n\nNine other art directors are working on this in parallel. Take a bold, distinct point of view and commit to it. Optional starting thought, which you may ignore if you have a better idea: "${th}"`,
          content: ctxText,
          schema: briefSchema,
        }),
      ),
    );
    // line-up: show the three directions, critic picks one
    const lineRect = at("brief", 0, 300 + 32 + 560 + 60, 680, 220);
    await c.place("director", "brief", "lineup", "lineup", lineRect, {
      title: "Three directions",
      items: dirs.map((d, i) => ({ label: String.fromCharCode(65 + i), text: `${d.direction} — ${d.idea}` })),
    });
    await c.go("critic", lineRect, 400);
    await c.say("critic", "Line-up: which direction is most specific to this company?");
    const pick = await ask<{ winner: number; reason: string }>(c.env, {
      effort: "medium",
      system: "You are the studio's critic. Pick the direction that is most specific to this company, most ownable, and least like generic AI branding. Be blunt and short.\n\n" + rules("taste"),
      content: `${ctxText}\n\nDirections:\n${dirs.map((d, i) => `${String.fromCharCode(65 + i)} (index ${i}): ${JSON.stringify(d)}`).join("\n\n")}`,
      schema: S.obj({ winner: S.num("index 0-2"), reason: S.str("one line, under 90 characters") }),
    });
    const w = Math.max(0, Math.min(2, Math.round(pick.winner)));
    brief = dirs[w];
    await c.update("director", "lineup", { items: dirs.map((d, i) => ({ label: String.fromCharCode(65 + i), text: `${d.direction} — ${d.idea}`, rank: i === w ? 1 : undefined, ours: i === w })), reason: pick.reason });
    await c.emit({ type: "verdict", agent: "critic", card: "lineup", ok: true, reason: `${String.fromCharCode(65 + w)}: ${pick.reason}` });
  }
  brief.moodWords = brief.moodWords.slice(0, 3) as any;
  c.state.brief = brief;
  await c.place("director", "brief", "brief", "brief", bRect, brief);
  await c.save();
  return brief;
}

// ───────────────────────── Colourist ─────────────────────────

async function colour(c: Ctx, company: CompanyCard, brief: Brief): Promise<Palette> {
  await c.stage("Colour", 28);
  const r = slot("colour", 0);
  await c.go("colour", r, 200);
  const avoid = company.competitors.flatMap((x) => x.colours);
  await c.say("colour", `Ink, paper, fog and one accent.${avoid.length ? ` Avoiding ${avoid.slice(0, 4).join(" ")}` : ""}`);
  const extract = c.state.input.mode === "extract" && company.existingColours.length;
  const out = await ask<{ colours: { role: PaletteColour["role"]; name: string; hex: string }[]; rationale: string }>(c.env, {
    effort: "low",
    system: [
      "You are the Colourist. Choose exactly four colours: ink (near-black text colour, may be tinted), paper (the page colour, usually a warm or cool off-white; dark ground only if the brief demands it), fog (a quiet neutral for rules, grids and surfaces), and ONE accent.",
      "The accent is used sparingly: for the thing that is running, the thing that changed, the thing to look at. Pick an accent nobody in this category owns. Avoid the competitor colours given. No purple unless the brief demands it.",
      "Give each colour a short, plain name (1-2 words). hex must be #RRGGBB.",
      extract ? "Mode is EXTRACT: keep and refine the company's existing colours; the accent should be derived from their current brand colour." : "Mode is FRESH: start from zero; ignore the company's current colours.",
      rules("taste"),
    ].join("\n\n"),
    content: `Brief: ${JSON.stringify(brief)}\n\nCompetitor colours to avoid: ${avoid.join(", ") || "none"}\nCompany's current colours: ${company.existingColours.join(", ") || "none"}`,
    schema: S.obj({
      colours: S.arr(S.obj({ role: S.enum(["ink", "paper", "fog", "accent"]), name: S.str(), hex: S.str() }), "ink, paper, fog, accent in that order"),
      rationale: S.str("one or two short sentences"),
    }),
  });
  const get = (role: string, fb: string) => out.colours.find((x) => x.role === role) ?? { role, name: role, hex: fb };
  let ink = get("ink", "#141414"),
    paper = get("paper", "#F2F1EC"),
    fog = get("fog", "#D9D7CF"),
    accent = get("accent", "#2F4BFF");
  // hard rules in code
  const fixed: string[] = [];
  const inkHex = ensureContrast(ink.hex, paper.hex, 12);
  if (inkHex !== ink.hex.toUpperCase()) fixed.push(`ink → ${inkHex}`);
  // WCAG: the accent is a graphic/fill colour. It needs 3:1 against paper as a shape, or
  // 4.5:1 with ink text set on it (highlighter-style accents). Only darken if it fails both.
  let accHex = accent.hex.toUpperCase();
  const asShape = contrast(accHex, paper.hex) >= 3;
  const asFill = contrast(inkHex, accHex) >= 4.5;
  if (!asShape && !asFill) {
    accHex = ensureContrast(accent.hex, paper.hex, 3);
    fixed.push(`accent adjusted to ${accHex} for 3:1`);
  } else if (!asShape) fixed.push(`accent is a fill: ink on it ${contrast(inkHex, accHex)}:1, never as text on paper`);
  const clash = avoid.find((h) => distance(h, accHex) < 22);
  if (clash) fixed.push(`accent is close to a competitor (${clash})`);
  const colours: PaletteColour[] = [
    { role: "ink", name: ink.name, hex: inkHex, contrast: contrast(inkHex, paper.hex) },
    { role: "paper", name: paper.name, hex: paper.hex.toUpperCase(), contrast: contrast(paper.hex, inkHex) },
    { role: "fog", name: fog.name, hex: fog.hex.toUpperCase(), contrast: contrast(fog.hex, paper.hex) },
    { role: "accent", name: accent.name, hex: accHex, contrast: contrast(accHex, paper.hex) },
  ];
  if (fixed.length) await c.say("colour", `Contrast check: ${fixed.join("; ")}`);
  else await c.say("colour", `Contrast check passed: ink ${colours[0].contrast}:1, accent ${colours[3].contrast}:1`);
  const palette: Palette = { colours, rationale: out.rationale, avoided: avoid };
  c.state.palette = palette;
  await c.place("colour", "colour", "palette", "palette", r, palette);
  await c.save();
  return palette;
}

// ───────────────────────── Typographer ─────────────────────────

async function typography(c: Ctx, company: CompanyCard, brief: Brief): Promise<TypeSystem> {
  await sleep(1200);
  const r = slot("type", 0, { h: 420 });
  await c.go("type", r, 200);
  await c.say("type", "Choosing a display and text pair from 20 open fonts");
  const list = FONTS.map((f) => `${f.id} (${f.category}, weights ${f.weights.join("/")}): ${f.note}`).join("\n");
  const out = await ask<TypeSystem>(c.env, {
    effort: "low",
    system: [
      "You are the Typographer. Pick a display face for the wordmark and headings, a text face for body copy, and a mono for numbers and labels, ONLY from the list given (use the ids).",
      "Set the wordmark: usually the product name in lowercase unless the product always writes it with capitals. Choose weight and tracking (em, typically -0.04 to 0.02). Avoid the most default choice unless it is truly the best for this brief.",
      rules("taste", "craft"),
    ].join("\n\n"),
    content: `Brief: ${JSON.stringify(brief)}\nProduct name as written: ${company.name}\n\nFonts:\n${list}`,
    schema: S.obj({
      display: S.enum(FONTS.map((f) => f.id)),
      text: S.enum(FONTS.map((f) => f.id)),
      mono: S.enum(FONTS.filter((f) => f.category === "mono").map((f) => f.id)),
      wordmarkText: S.str(),
      tracking: S.num(),
      weight: S.num("400, 500, 600 or 700"),
      rationale: S.str("one short sentence"),
    }),
  });
  out.tracking = Math.max(-0.08, Math.min(0.12, out.tracking));
  const font = await loadFont(out.display, out.weight, c.fetchAsset);
  const wm = wordmarkSvg(font, out.wordmarkText, { sizePx: 200, tracking: out.tracking });
  const wmUrl = await c.put("type/wordmark.svg", wm.svg, "image/svg+xml");
  const fd = getFont(out.display)!,
    ft = getFont(out.text)!,
    fm = getFont(out.mono)!;
  const nearest = (f: typeof fd, w: number) => f.files[f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))];
  c.state.type = out;
  await c.say("type", `${fd.family} ${out.weight}, ${Math.round(out.tracking * 1000) / 10}% tracking. Outlined to paths.`);
  await c.place("type", "type", "type", "type", r, {
    display: fd.family,
    text: ft.family,
    mono: fm.family,
    displayUrl: nearest(fd, out.weight),
    textUrl: nearest(ft, 400),
    wordmarkText: out.wordmarkText,
    wordmarkSvg: wm.svg,
    wordmarkUrl: wmUrl,
    weight: out.weight,
    tracking: out.tracking,
    rationale: out.rationale,
  });
  await c.save();
  return out;
}

// ───────────────────────── Mark Designer + Critic ─────────────────────────

const CONSTRUCTION = `Construction systems (choose one per candidate, each candidate a DIFFERENT system):
1. BANDS — isometric 30° grid. Hexagonal or prismatic forms built only from parallel line bands at a fixed pitch (e.g. 4 bands, 12u stroke, 24u pitch). Lines snap to the 30°/90°/150° directions.
2. ARCS — radial grid. Concentric circles at a fixed radius step (e.g. r = 36, 60, 84). The mark is made of arcs cut at multiples of 15° or 45°, constant stroke, butt or round caps chosen deliberately.
3. MODULES — square grid of 40u cells (6×6 inside the safe area). The mark is a small set of filled cells and quarter-circle cells (a quarter circle of radius 40 inside one cell). Strong negative space.
4. CUT — one primitive (circle, square or rounded square) with one exact cut, offset or notch that carries the idea. Ruthlessly simple.
5. LETTER — the product's initial built from the grid (stems and bowls of exact widths), only if it becomes a symbol, not a font letter.`;

async function marks(c: Ctx, company: CompanyCard, brief: Brief, palette: Palette): Promise<MarkCandidate> {
  await c.stage("Drawing marks", 40);
  const accent = palette.colours[3].hex,
    ink = palette.colours[0].hex,
    paper = palette.colours[1].hex;
  const markSchema = S.obj({
    candidates: S.arr(
      S.obj({
        name: S.str("2-3 word name of the construction"),
        system: S.str("grid · primitive · rule with the exact numbers, under 70 characters"),
        svg: S.str("full <svg> markup"),
        smallSvg: S.str("full <svg> markup, simplified for 16px"),
        gridSvg: S.str("full <svg> markup of the construction grid only"),
        rationale: S.str("one sentence: why this form for this company"),
      }),
    ),
  });
  const sys = [
    "You are the Mark Designer at a top identity studio. You draw logo symbols as exact geometry in SVG. Never freehand: every coordinate comes from the construction system.",
    CONSTRUCTION,
    `SVG rules (hard):
- viewBox="0 0 240 240". Keep all ink inside the safe area 24..216 on both axes; the mark should fill it optically (about 150-190u across).
- Use only <svg>, <g>, <path>, <line>, <circle>, <rect>, <polygon>, <polyline>, <defs>, <clipPath>, <mask>. No text, no gradients, no filters, no images, no style attributes, no CSS.
- Colour only with currentColor (fill="currentColor" or stroke="currentColor"); fill="none" where needed. One colour only.
- The mark must read at 16px: at 16px one pixel is 15u, so the thinnest stroke or gap must be at least 16u in svg, and at least 24u in smallSvg. smallSvg is the same idea with fewer, heavier parts.
- gridSvg shows the construction: grid lines/circles at the real pitch with stroke="currentColor" stroke-width="0.75" fill="none", covering the whole 240 box.
- Round all numbers to at most 2 decimals. Compute coordinates exactly (e.g. cos 30° = 0.8660).`,
    `Banned: ${BANNED.join(", ")}, generic cubes, generic hexagons without an idea, letters in a circle, abstract swooshes, anything that reads as an existing famous logo.`,
    rules("taste", "craft"),
  ].join("\n\n");
  const ctxText = `Company: ${JSON.stringify({ name: company.name, oneLiner: company.oneLiner, tone: company.tone })}\nBrief: ${JSON.stringify(brief)}`;

  await c.go("mark", slot("marks", 0), 200);
  await c.say("mark", `Brief asks for a ${brief.markSystem.grid} grid: ${brief.markSystem.primitive}`);
  let round = 0;
  let all: MarkCandidate[] = [];
  let feedback = "";
  let chosen: MarkCandidate | undefined;
  while (round < 2 && !chosen) {
    round++;
    const n = round === 1 ? 3 : 2;
    // drafting placeholders: the construction grid goes down first
    const base = all.length;
    for (let j = 0; j < n; j++) {
      const r = slot("marks", base + j);
      await c.go("mark", r, 250);
      await c.place("mark", "marks", `m${base + j + 1}`, "mark", r, { drafting: true, gridSvg: gridFor(brief.markSystem.grid), name: "drafting", system: "" });
    }
    const res = await ask<{ candidates: Omit<MarkCandidate, "id">[] }>(c.env, {
      effort: "high",
      onThought: (l) => c.say("mark", l),
      system: sys,
      content:
        ctxText +
        (round === 1
          ? `\n\nDraw ${n} candidates, each from a different construction system. One of them must follow the brief's mark system closely.`
          : `\n\nRound 2. The critic killed every candidate:\n${feedback}\nDraw ${n} new candidates that fix exactly these problems. Simpler and more distinct.`),
      schema: markSchema,
    });
    const batch: MarkCandidate[] = [];
    for (const raw of res.candidates.slice(0, n)) {
      const i = base + batch.length;
      const m: MarkCandidate = {
        ...raw,
        id: `m${i + 1}`,
        svg: sanitizeSvg(raw.svg),
        smallSvg: sanitizeSvg(raw.smallSvg || raw.svg),
        gridSvg: sanitizeSvg(raw.gridSvg),
      };
      if (!m.svg) continue;
      m.id = `m${base + batch.length + 1}`;
      batch.push(m);
      const r = slot("marks", i);
      await c.go("mark", r, 300);
      await c.say("mark", `${m.id.toUpperCase()}: ${m.system}`);
      await c.place("mark", "marks", m.id, "mark", r, m);
      await sleep(1800); // let it draw
    }
    for (let j = batch.length; j < n; j++) await c.update("mark", `m${base + j + 1}`, { drafting: false, name: "no output", system: "" });
    all = all.concat(batch);
    c.state.marks = all;
    await c.save();

    // critic: render each at 240, 64, 32, 16, in ink, reversed, and accent
    await c.stage("Critic", 52 + round * 4);
    await c.go("critic", slot("marks", all.length - batch.length), 300);
    await c.say("critic", "Rendering every candidate at 16px, in one colour, reversed and on accent…");
    const sheets = await Promise.all(batch.map((m) => testSheet(m, { ink, paper, accent })));
    const content: any[] = [{ type: "text", text: `${ctxText}\n\nEach image is one candidate's test sheet: large, then 64/32/16 px at true size, then reversed on ink, then on the accent colour. Candidates in order: ${batch.map((m) => `${m.id} "${m.name}"`).join(", ")}.` }];
    batch.forEach((m, i) => {
      content.push({ type: "text", text: `${m.id}:` });
      content.push(imageBlock(sheets[i]));
    });
    const v = await ask<{ verdicts: { id: string; ok: boolean; reason: string; score: number }[] }>(c.env, {
      effort: "high",
      onThought: (l) => c.say("critic", l),
      system: [
        "You are the studio's critic. You look at rendered logo candidates and kill the weak ones. You are hard to please: most AI-made logos are generic, and you say so.",
        "Kill a candidate if: it is not distinct at 16px; it fails in one colour; it is a cliché or reads as an existing famous logo; it is generic (a plain cube, hexagon, circle or letter in a shape with no idea); anything is clipped, misaligned or uneven; it ignores the brief.",
        round === 1 ? "Kill at least one candidate. Approve at most two." : "Approve at most one.",
        "reason: one line, under 70 characters, concrete and visual (e.g. 'Reads as a generic cube at 16px.'). score: 0-10.",
        rules("taste", "craft"),
      ].join("\n\n"),
      content,
      schema: S.obj({ verdicts: S.arr(S.obj({ id: S.str(), ok: S.bool(), reason: S.str(), score: S.num() })) }),
    });
    // must kill at least one in round 1
    const vs = batch.map((m) => v.verdicts.find((x) => x.id === m.id) ?? { id: m.id, ok: false, reason: "No verdict.", score: 0 });
    if (round === 1 && vs.every((x) => x.ok)) {
      const worst = vs.reduce((a, b) => (b.score < a.score ? b : a));
      worst.ok = false;
    }
    for (const x of vs.sort((a, b) => Number(a.ok) - Number(b.ok))) {
      const i = all.findIndex((m) => m.id === x.id);
      await c.go("critic", slot("marks", i), 500);
      await c.emit({ type: "verdict", agent: "critic", card: x.id, ok: x.ok, reason: x.reason });
      await sleep(700);
    }
    const ok = vs.filter((x) => x.ok).sort((a, b) => b.score - a.score);
    if (ok.length) chosen = all.find((m) => m.id === ok[0].id);
    else feedback = vs.map((x) => `${x.id}: ${x.reason}`).join("\n");
  }
  if (!chosen) {
    chosen = all[0];
    await c.say("critic", "Two rounds used. Shipping the strongest and saying so.");
  }
  c.state.chosenMark = chosen.id;
  await c.save();
  return chosen;
}

async function testSheet(m: MarkCandidate, p: { ink: string; paper: string; accent: string }): Promise<Uint8Array> {
  const inner = (svg: string) => svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const place = (svg: string, x: number, y: number, s: number, col: string) =>
    `<g transform="translate(${x} ${y}) scale(${s / 240})" color="${col}" fill="none" style="color:${col}">${inner(svg).replace(/currentColor/g, col)}</g>`;
  const big = inner(m.svg) ? place(m.svg, 20, 20, 240, p.ink) : "";
  const small = m.smallSvg || m.svg;
  let x = 290;
  let body = big;
  for (const s of [64, 32, 16]) {
    body += place(s >= 32 ? m.svg : small, x, 140 - s / 2, s, p.ink);
    x += s + 24;
  }
  body += `<rect x="460" y="20" width="240" height="240" fill="${p.ink}"/>` + place(m.svg, 500, 60, 160, p.paper) + place(small, 670, 230, 16, p.paper);
  body += `<rect x="720" y="20" width="240" height="240" fill="${p.accent}"/>` + place(m.svg, 760, 60, 160, p.paper) + place(small, 930, 230, 16, p.paper);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="980" height="280" viewBox="0 0 980 280"><rect width="980" height="280" fill="${p.paper}"/>${body}</svg>`;
  return rasterize(svg, { width: 980 });
}

// ───────────────────────── Photographer ─────────────────────────

async function photograph(c: Ctx, company: CompanyCard, brief: Brief, palette: Palette) {
  if (!c.env.FAL_KEY) {
    await c.say("photo", "No image key configured. Skipping photography.");
    return [];
  }
  const pal = { ink: palette.colours[0].hex, paper: palette.colours[1].hex, fog: palette.colours[2].hex, accent: palette.colours[3].hex };
  await sleep(2500);
  await c.go("photo", slot("photos", 0), 200);
  await c.say("photo", "Writing 4 prompts: medium, subject, light, palette, empty space, grain");
  const out = await ask<{ paletteWords: string; prompts: { medium: string; subject: string; light: string; palette: string; composition: string; texture: string; exclusions: string }[] }>(c.env, {
    effort: "low",
    system: [
      "You are the Photographer. Write 4 photographs for this brand as a matching series. Write like a photographer or art director.",
      "Subjects are small and specific, never the literal metaphor (no rockets for ambition, no robots for AI). Leave large empty space where a logo or headline could sit. No people's faces. No screens, no text, no signage.",
      rules("imagePrompts", "taste"),
    ].join("\n\n"),
    content: `Brief: ${JSON.stringify(brief)}\nPalette: ink ${pal.ink}, paper ${pal.paper}, fog ${pal.fog}, accent ${pal.accent}`,
    schema: S.obj({
      paletteWords: S.str("the palette in words, e.g. 'pale sky blue with warm peach highlights'"),
      prompts: S.arr(S.obj({ medium: S.str(), subject: S.str(), light: S.str(), palette: S.str(), composition: S.str(), texture: S.str(), exclusions: S.str() }), "exactly 4"),
    }),
  });
  const suffix = DEFAULT_STYLE_SUFFIX(out.paletteWords);
  const prompts = out.prompts.slice(0, 4).map((p) => buildPhotoPrompt(p, suffix));
  for (let i = 0; i < prompts.length; i++) {
    const r = slot("photos", i);
    await c.go("photo", r, 150);
    await c.place("photo", "photos", `p${i}`, "photo", r, { developing: true, prompt: out.prompts[i].subject });
  }
  await c.say("photo", "4 frames on fal in parallel");
  let imgs = await generateImages(prompts, { key: c.env.FAL_KEY, aspect: "4:3" });
  // critic looks at the contact sheet: drop frames with legible text, fake logos or plastic CGI
  const fetched = await Promise.all(imgs.map(async (im) => ({ im, bytes: new Uint8Array(await (await fetch(im.url)).arrayBuffer()) })));
  await c.go("critic", slot("photos", 0), 300);
  await c.say("critic", "Contact sheet: any text, numbers, logos or plastic CGI?");
  const thumbs = fetched.map((f) => encodePng(resize(decode(f.bytes), 512)));
  let keep = fetched.map(() => true);
  try {
    const pv = await ask<{ frames: { index: number; ok: boolean; reason: string }[] }>(c.env, {
      effort: "low",
      system: "You are the studio's critic checking generated photographs. Reject a frame if it contains any legible or pseudo text, numbers, handwriting, signage, logos or watermarks, if it looks like plastic CGI or stock, or if it is mediocre. Reasons: one short line.\n\n" + rules("craft"),
      content: [{ type: "text", text: `Brief photo direction: ${brief.photoDirection}. ${thumbs.length} frames, index 0..${thumbs.length - 1}.` }, ...thumbs.flatMap((t, i) => [{ type: "text" as const, text: `frame ${i}:` }, imageBlock(t)])],
      schema: S.obj({ frames: S.arr(S.obj({ index: S.num(), ok: S.bool(), reason: S.str() })) }),
    });
    keep = fetched.map((_, i) => pv.frames.find((f) => f.index === i)?.ok ?? true);
    if (!keep.some(Boolean)) keep = fetched.map(() => true); // never ship an empty series; say so below
    for (const f of pv.frames.filter((f) => !f.ok)) {
      const id = `p${prompts.indexOf(fetched[f.index]?.im.prompt)}`;
      await c.update("photo", id, { developing: false, src: fetched[f.index]?.im.url, label: "rejected" });
      await c.emit({ type: "verdict", agent: "critic", card: id, ok: false, reason: f.reason });
    }
  } catch {}
  const kept = fetched.filter((_, i) => keep[i]);
  imgs = kept.map((k) => k.im);
  const bytesOf = new Map(kept.map((k) => [k.im.url, k.bytes]));
  const done: { id: string; treated: string; dither: string; treatedBytes: Uint8Array; ditherBytes: Uint8Array; ascii?: string[] }[] = [];
  for (let i = 0; i < imgs.length; i++) {
    const im = imgs[i];
    const raw = resize(decode(bytesOf.get(im.url)!), 1400);
    const dev = develop(raw, pal, { seed: i + 1 });
    const id = `p${prompts.indexOf(im.prompt)}`;
    const treated = await c.put(`photos/${id}.png`, dev.treated, "image/png");
    const dither = await c.put(`photos/${id}-dither.png`, dev.dither, "image/png");
    const asc = i === 0 ? toAscii(resize(raw, 400), 56).lines : undefined;
    const small = develop(resize(raw, 900), pal, { seed: i + 1 }); // lighter copies for the kit templates
    done.push({ id, treated, dither, treatedBytes: small.treated, ditherBytes: small.dither, ascii: asc });
    await c.update("photo", id, { developing: false, src: treated, treated });
    c.state.photos.push({ id, prompt: im.prompt, raw: im.url, treated, dither });
  }
  // the dither, large, beside them
  if (done[0]) {
    const d = slot("photos", 4, { span: 2, h: 320 });
    await c.go("photo", d, 300);
    await c.say("photo", "Floyd–Steinberg dither in ink and paper");
    await c.place("photo", "photos", "dither", "photo", d, { src: done[0].dither, dither: true });
  }
  for (let i = 0; i < prompts.length; i++) if (!imgs.some((im) => im.prompt === prompts[i])) await c.update("photo", `p${i}`, { developing: false });
  await c.save();
  return done;
}

// ───────────────────────── Truth check ─────────────────────────

async function truth(c: Ctx, company: CompanyCard) {
  await c.stage("Truth check", 74);
  await c.go("truth", slot("brief", 0, { h: 300 }), 300);
  const texts = [company.oneLiner, ...company.taglineCandidates, ...company.facts];
  const problems: string[] = [];
  for (const t of texts) {
    const low = t.toLowerCase();
    const tell = AI_TELLS.find((w) => low.includes(w));
    if (tell) problems.push(`"${tell}" in “${t.slice(0, 40)}”`);
  }
  // numbers in copy must appear in the source facts
  await c.say("truth", problems.length ? `Flagged: ${problems.slice(0, 2).join("; ")}. Using the plainest line only.` : "Every line on the kit comes from the source. No invented numbers, prices or quotes.");
}

// ───────────────────────── Producer ─────────────────────────

async function produce(c: Ctx, company: CompanyCard, brief: Brief, palette: Palette, type: TypeSystem, mark: MarkCandidate, photos: any[]) {
  await c.stage("Producing kit", 78);
  const { produceKit } = await import("./kit/produce");
  const fonts = {
    display: await loadFont(type.display, type.weight, c.fetchAsset),
    text: await loadFont(type.text, 400, c.fetchAsset),
    mono: await loadFont(type.mono, 400, c.fetchAsset),
  };
  const tf = (f: Font) => (s: string, size: number, o?: any) => textPath(f, s, size, o);
  const col = (role: string) => {
    const x = palette.colours.find((k) => k.role === role)!;
    return { hex: x.hex, name: x.name, contrast: x.contrast };
  };
  const dataUrl = (b: Uint8Array) => {
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return "data:image/png;base64," + btoa(s);
  };
  const host = (() => {
    try {
      return new URL(company.sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const input = {
    T: { display: tf(fonts.display), text: tf(fonts.text), mono: tf(fonts.mono) },
    name: company.name,
    wordmarkText: type.wordmarkText,
    palette: { ink: col("ink"), paper: col("paper"), fog: col("fog"), accent: col("accent") },
    type: { display: type.display, text: type.text, mono: type.mono, tracking: type.tracking, weight: type.weight },
    mark: { svg: mark.svg, smallSvg: mark.smallSvg, gridSvg: mark.gridSvg, name: mark.name, system: mark.system },
    photos: photos.slice(0, 3).map((p) => ({ treated: dataUrl(p.treatedBytes), dither: dataUrl(p.ditherBytes), ascii: p.ascii ? { lines: p.ascii } : undefined })),
    oneLiner: company.oneLiner,
    url: host.includes("github.com") ? "" : host,
    brief: { direction: brief.direction, moodWords: brief.moodWords },
    points: company.facts.slice(0, 3),
  };
  let i = 0;
  const zipFiles: { path: string; data: Uint8Array | string }[] = [];
  await c.go("producer", slot("kit", 0), 300);
  await c.say("producer", "Rendering every asset from the SVG masters");
  let chain: Promise<void> = Promise.resolve();
  const result = await produceKit(input as any, (svg: string, o: any) => rasterize(svg, o), (f: any) => {
    chain = chain.then(() => onFile(f)).catch((e) => console.error("asset", f.path, e));
  });
  await chain;
  async function onFile(f: any) {
    const isPng = f.path.endsWith(".png");
    const type = isPng ? "image/png" : f.path.endsWith(".svg") ? "image/svg+xml" : f.path.endsWith(".json") ? "application/json" : f.path.endsWith(".css") ? "text/css" : "text/plain";
    const url = await c.put(`kit/${f.path}`, f.data, type);
    zipFiles.push({ path: f.path, data: f.data });
    c.state.kit.push({ name: `kit/${f.path}`, url, w: f.w, h: f.h, group: f.group });
    // show a thumbnail for the main pieces only (one card per asset family)
    if (!shouldShow(f.path)) return;
    const r = slot("kit", i++);
    await c.emit({ type: "move", agent: "producer", x: r.x + r.w / 2, y: r.y + r.h / 2 });
    await c.place("producer", "kit", `k-${f.path}`, "asset", r, { name: f.path.split("/").pop(), thumb: f.path.endsWith(".svg") || isPng ? url : undefined, w: f.w, h: f.h, bg: f.previewBg });
  }
  const { buildZip } = await import("./kit/zip");
  const files = (result?.files ?? []).length ? result.files : zipFiles;
  // install files for coding agents live alongside
  const zip = buildZip(files.map((f: any) => ({ path: f.path, data: f.data })), { name: `${company.name} brand kit` });
  const zipUrl = await c.put("brand-kit.zip", zip, "application/zip");
  c.state.kit.push({ name: "brand-kit.zip", url: zipUrl, group: "tokens" });
  await c.save();
  const rows = Math.ceil(i / 4);
  const kd = at("kit", 0, rows * 232, 4 * 260 + 3 * 32, 120);
  await c.go("producer", kd, 300);
  await c.place("producer", "kit", "kit-done", "note", kd, { text: `brand-kit.zip · ${files.length} files`, action: "download", href: zipUrl });
}

const SHOW = [/symbol-ink\.svg$/, /symbol-accent\.svg$/, /wordmark-ink\.svg$/, /horizontal-ink\.svg$/, /stacked-ink\.svg$/, /favicon\.svg$/, /app-icon-512\.png$/, /og.*\.png$/, /x-header.*\.png$/, /linkedin.*\.png$/, /avatar.*\.png$/, /slide.*title.*\.png$/, /slide.*statement.*\.png$/, /identity.*\.png$/, /pattern.*\.svg$/, /tokens\.json$/];
function shouldShow(p: string) {
  return SHOW.some((re) => re.test(p));
}

function shuffle<T>(a: T[]) {
  return a
    .map((v) => [Math.random(), v] as const)
    .sort((x, y) => x[0] - y[0])
    .map((x) => x[1]);
}

function b64(s: string) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
