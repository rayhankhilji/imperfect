// The studio pipeline (v2). One run = research → three directions → (logo ∥ type ∥ colour ∥ image studio)
// → compositions (layered in code, critiqued, revised) → kit. Forks reuse the parent's work.
import type { Run } from "./run";
import type { Env } from "./env";
import type { AgentId, BrandState, Card, CompanyCard, ZoneId } from "../shared/types";
import type { Comp, CompAssets, Direction, GenImage, StudioColour, TasteRef } from "../shared/studio";
import { at, slot } from "../shared/layout";
import { contrast, ensureContrast } from "../shared/colour";
import { FONTS, getFont } from "../shared/fonts";
import { ask, imageBlock, S, source } from "./agents/claude";
import { rules, BANNED } from "./agents/rules";
import { gatherSource } from "./sources/research";
import * as delightful from "./sources/delightful";
import { screenshot } from "./sources/screenshot";
import { pickRefs, studioRefs, TASTE_RULES } from "./taste/library";
import { OWNER_TASTE, PORTRAYING, IMAGERY_RULES, ANTI_DEFAULTS, CRITIQUE_RUBRIC, IMAGE_LOOP, PROMPT_PATTERNS } from "./agents/studio-rules";
import { generate, symbolCandidates, PROMPT_GUIDE } from "./gen";
import { renderComp, COMP_GUIDE } from "./compose";
import { sanitizeSvg } from "./render/sanitize";
import { rasterize } from "./render/raster";
import { loadFont, textPath, wordmarkSvg, type Font } from "./render/text";
import { indexRun, putAsset, getAsset } from "./store";
import { decode, resize, encodePng } from "./photo/treat";
import jpeg from "jpeg-js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Rect = { x: number; y: number; w: number; h: number };

type StudioState = BrandState & {
  links: string[];
  shots: { title: string; url: string; src: string; peer: boolean }[];
  taste: TasteRef[];
  directions: Direction[];
  chosen?: number;
  direction?: Direction;
  logo?: { svg: string; name: string; wordmarkSvg: string };
  gens: GenImage[];
  comps: { id: string; name: string; url: string; spec: Comp }[];
};

export class Ctx {
  t0: number;
  state: StudioState;
  private beats = new Map<AgentId, number>();
  constructor(public run: Run, public env: Env, input: any, t0: number) {
    this.t0 = t0;
    const links: string[] = (input.links?.length ? input.links : [input.link]).filter(Boolean).slice(0, 4);
    this.state = {
      runId: input.runId,
      input: { ...input, link: links[0] ?? "", mode: input.mode ?? "fresh" },
      links,
      refs: [],
      marks: [],
      photos: [],
      kit: [],
      shots: [],
      taste: [],
      directions: [],
      gens: [],
      comps: [],
      stage: "Starting",
      pct: 0,
      status: "running",
    };
  }
  get t() {
    return Math.round((Date.now() - this.t0) / 100) / 10;
  }
  get storage() {
    return (this.run as any).ctx.storage as DurableObjectStorage;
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
    const t = text.length > 140 ? text.slice(0, 137).replace(/\s+\S*$/, "") + "…" : text;
    await this.emit({ type: "think", agent, text: t });
  }
  async chat(text: string) {
    await this.emit({ type: "chat", from: "director", text });
  }
  async go(agent: AgentId, r: Rect, wait = 500) {
    await this.emit({ type: "move", agent, x: Math.round(r.x + r.w * (0.35 + Math.random() * 0.3)), y: Math.round(r.y + r.h * (0.3 + Math.random() * 0.35)) });
    if (wait) await sleep(wait);
  }
  /** keep an agent's cursor alive inside a rect while a long step runs */
  async busy<T>(agent: AgentId, r: Rect, p: Promise<T>): Promise<T> {
    const id = (this.beats.get(agent) ?? 0) + 1;
    this.beats.set(agent, id);
    let live = true;
    (async () => {
      while (live && this.beats.get(agent) === id) {
        await sleep(1400 + Math.random() * 1600);
        if (!live || this.beats.get(agent) !== id) break;
        await this.emit({ type: "move", agent, x: Math.round(r.x + r.w * (0.15 + Math.random() * 0.7)), y: Math.round(r.y + r.h * (0.15 + Math.random() * 0.7)) }).catch(() => {});
      }
    })();
    try {
      return await p;
    } finally {
      live = false;
    }
  }
  async place(agent: AgentId, zone: ZoneId, id: string, kind: Card["kind"], r: Rect, data: any) {
    await this.emit({ type: "place", agent, card: { id, kind, zone, ...r, data } });
  }
  async update(agent: AgentId, id: string, data: any) {
    await this.emit({ type: "update", agent, id, patch: { data } });
  }
  async verdict(card: string, ok: boolean, reason: string) {
    await this.emit({ type: "verdict", agent: "critic", card, ok, reason });
  }
  async save() {
    await this.storage.put("state", this.state);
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

// ───────────────────────── entry ─────────────────────────

export async function runStudio(run: Run) {
  const R = run as any as { ctx: DurableObjectState; env: Env };
  const input = (await R.ctx.storage.get<any>("input"))!;
  const t0 = (await R.ctx.storage.get<number>("t0")) ?? Date.now();
  if (await R.ctx.storage.get("started")) {
    // the DO restarted mid-run: say so instead of leaving a frozen canvas
    const st = await R.ctx.storage.get<any>("state");
    if (st && st.status === "running") {
      st.status = "error";
      st.error = "The run was interrupted. Fork it to continue.";
      await R.ctx.storage.put("state", st);
      await run.emit({ t: Math.round((Date.now() - t0) / 100) / 10, type: "run", status: "error", error: st.error } as any);
    }
    return;
  }
  await R.ctx.storage.put("started", true);
  const c = new Ctx(run, R.env, input, t0);
  await node(c, { status: "running" });
  try {
    await studio(c);
    c.state.status = "done";
    await c.stage("Done", 100);
    await c.emit({ type: "run", status: "done" });
    await node(c, { status: "done" });
    await indexRun(c.env, { ...(c.state as any), identity: c.state.comps[0]?.url }).catch((e) => console.error("index", e));
  } catch (e: any) {
    console.error(e);
    c.state.status = "error";
    c.state.error = String(e?.message ?? e);
    await c.save();
    await c.emit({ type: "run", status: "error", error: c.state.error });
    await node(c, { status: "error" });
  }
}

/** branch tree bookkeeping in KV: node/<id> → {root,...}; tree/<root>/<id> → node */
async function node(c: Ctx, patch: Record<string, any>) {
  const id = c.state.runId;
  const parent = c.state.input.parent;
  let root = id;
  if (parent) {
    const p = (await c.env.KV.get(`node/${parent}`, "json")) as any;
    root = p?.root ?? parent;
  }
  const prev = ((await c.env.KV.get(`node/${id}`, "json")) as any) ?? {};
  const n = {
    ...prev,
    runId: id,
    root,
    parent,
    note: c.state.input.note,
    name: c.state.company?.name ?? prev.name,
    direction: c.state.direction?.name ?? prev.direction,
    thumb: c.state.comps[0]?.url ?? prev.thumb,
    at: prev.at ?? Date.now(),
    ...patch,
  };
  await c.env.KV.put(`node/${id}`, JSON.stringify(n));
  await c.env.KV.put(`tree/${root}/${id}`, JSON.stringify(n));
}

async function studio(c: Ctx) {
  const parent = c.state.input.parent ? await loadParent(c) : null;
  if (parent) return forkStudio(c, parent);
  const company = await research(c);
  const dirs = await direct(c, company);
  const d = await choose(c, dirs);
  await build(c, company, d, { logo: true, images: true });
}

// ───────────────────────── Coordinator ─────────────────────────

async function research(c: Ctx): Promise<CompanyCard> {
  await c.stage("Research", 4);
  const cardRect = slot("research", 0, { h: 300 });
  await c.go("researcher", cardRect, 200);
  await c.say("researcher", `Reading ${c.state.links.map((l) => l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)).join(", ")}`);

  // every input link: text + a real screenshot, in parallel
  const [sources, shots] = await Promise.all([
    Promise.all(c.state.links.map((l) => gatherSource(l, c.env).catch(() => null))),
    Promise.all(c.state.links.map((l) => screenshot(c.env, l).catch(() => null))),
  ]);
  let si = 0;
  const shotImgs: Uint8Array[] = [];
  for (const s of shots) {
    if (!s) continue;
    const url = await c.put(`shots/in-${si}.png`, s.png, "image/png");
    c.state.shots.push({ title: s.title ?? hostOf(s.url), url, src: s.url, peer: false });
    shotImgs.push(thumb(s.png, 900));
    const r = slot("research", 1 + si);
    await c.go("researcher", r, 150);
    await c.place("researcher", "research", `shot-in-${si}`, "shot", r, { url, title: s.title ?? hostOf(s.url), src: s.url });
    si++;
  }
  const text = sources
    .filter(Boolean)
    .map((s) => `URL: ${s!.url}\nTitle: ${s!.title ?? ""}\n\n${s!.text.slice(0, 14000)}`)
    .join("\n\n---\n\n");
  const userBrief = c.state.input.brief ? `\n\nThe client's own brief (from their chat with the Director):\n${c.state.input.brief.slice(0, 3000)}` : "";

  type R = Omit<CompanyCard, "competitors" | "existingColours" | "sourceUrl"> & {
    niche: string;
    peers: { name: string; url: string }[];
    tasteTags: string[];
    searchQuery: string;
  };
  const out = await c.busy(
    "researcher",
    cardRect,
    ask<R>(c.env, {
      effort: "low",
      system: [
        "You are the Coordinator of a world-class brand studio. You read everything about one company and write the card the whole team works from.",
        "Quote or condense only what the sources say. Never invent customers, numbers, prices or claims.",
        "niche: the specific space it competes in, in a few words (e.g. 'agent-native web browser', 'boutique beach hotels').",
        "peers: 4 real companies in the same niche or adjacent with strong, well-known brands, with homepage URLs. The team will screenshot them to see what the niche already looks like, so the new identity can stand apart.",
        "tasteTags: 4-6 tags for the kind of identity work this company deserves, chosen from: bold-colour, saturated, pastel, muted, monochrome, single-accent, type-led, big-type, custom-type, serif, grotesk, illustration, line-art, painterly, hand-drawn, 3d, character, mascot, gradient, photography, landscape, sky, abstract, dither, pixel, halftone, collage, crafted, retro, editorial, playful, minimal, geometric, technical, warm, dark, light, consumer, devtools, ai, fintech, infra, productivity, ui-in-brand, case-study, plus colour words (blue, green, orange, pink, purple, yellow, red).",
        "searchQuery: a short query for a design-reference library to find identities in this space.",
        "taglineCandidates: only exact short phrases that appear in the sources (verbatim).",
        rules("truth", "words"),
      ].join("\n\n"),
      content: [
        ...(shotImgs[0] ? [{ type: "text" as const, text: "Screenshot of the first link:" }, imageBlock(shotImgs[0])] : []),
        { type: "text" as const, text: source(text || c.state.links.join("\n")) + userBrief },
      ],
      schema: S.obj({
        name: S.str("product name exactly as the source writes it (keep its casing)"),
        oneLiner: S.str("one plain sentence from the source: what it is"),
        audience: S.str(),
        tone: S.arr(S.str(), "exactly 3 single words"),
        facts: S.arr(S.str(), "3-5 short true facts from the source"),
        taglineCandidates: S.arr(S.str()),
        niche: S.str(),
        peers: S.arr(S.obj({ name: S.str(), url: S.str() })),
        tasteTags: S.arr(S.str()),
        searchQuery: S.str(),
      }),
    }),
  );
  const company: CompanyCard & { niche?: string } = {
    name: out.name,
    oneLiner: out.oneLiner,
    audience: out.audience,
    tone: out.tone.slice(0, 3),
    facts: out.facts,
    taglineCandidates: out.taglineCandidates,
    competitors: out.peers.map((p) => ({ name: p.name, colours: [] })),
    existingColours: [],
    sourceUrl: c.state.links[0] ?? "",
    niche: out.niche,
  };
  c.state.company = company;
  await c.place("researcher", "research", "company", "company", cardRect, company);
  await c.say("researcher", `${out.niche}. Screenshotting ${out.peers.map((p) => p.name).join(", ")} to see what the space looks like.`);

  // peers (what the niche already looks like) ∥ taste references (the bar)
  const peerShots = (async () => {
    const res = await Promise.all(out.peers.slice(0, 4).map((p) => screenshot(c.env, p.url).catch(() => null)));
    let i = 0;
    for (const [k, s] of res.entries()) {
      if (!s) continue;
      const url = await c.put(`shots/peer-${k}.png`, s.png, "image/png");
      c.state.shots.push({ title: out.peers[k].name, url, src: s.url, peer: true });
      const r = slot("research", 1 + si + i++);
      await c.go("researcher", r, 120);
      await c.place("researcher", "research", `shot-peer-${k}`, "shot", r, { url, title: `${out.peers[k].name} · the niche today`, src: s.url });
    }
  })();
  const taste = (async () => {
    const refs: TasteRef[] = pickRefs(out.tasteTags, 6, await studioRefs(c.env.KV));
    if (c.env.DELIGHTFUL_KEY) {
      try {
        const found = await delightful.searchReferences(c.env, out.searchQuery, 4);
        for (const f of found) {
          const full = await delightful.getReference(c.env, f.id).catch(() => null);
          if (full?.imageUrl) refs.unshift({ id: `dl-${f.id}`, title: f.title, image: full.imageUrl, tags: [], moves: [full.note.slice(0, 200)], source: "delightful" });
        }
      } catch (e: any) {
        await c.say("director", `Delightful unavailable (${String(e.message ?? e).slice(0, 50)}). Using the house library.`);
      }
    }
    c.state.taste = refs.slice(0, 8);
    await c.go("director", slot("directions", 0), 200);
    await c.say("director", `Pulled ${c.state.taste.length} references to set the bar: ${c.state.taste.slice(0, 3).map((r) => r.title).join(", ")}…`);
    for (const [i, r] of c.state.taste.slice(0, 6).entries()) {
      const rect = at("research", (i % 3) * (360 + 32), 2 * (260 + 32) + 40 + Math.floor(i / 3) * (260 + 32), 360, 260);
      await c.place("director", "research", `ref-${i}`, "shot", rect, { url: r.image, title: r.title, src: r.source, ref: true, moves: r.moves });
    }
  })();
  await Promise.all([peerShots, taste]);
  await c.save();
  return company;
}

// ───────────────────────── Director: three directions ─────────────────────────

const FONT_LIST = () => FONTS.map((f) => `${f.id} (${f.category}, weights ${f.weights.join("/")}): ${f.note}`).join("\n");

async function imageOf(c: Ctx, url: string, max = 800): Promise<Uint8Array | null> {
  try {
    let bytes: Uint8Array;
    if (url.startsWith("/a/")) {
      const a = await getAsset(c.env, url.slice(3));
      if (!a) return null;
      bytes = new Uint8Array(a.data);
    } else if (url.startsWith("/")) bytes = new Uint8Array(await c.fetchAsset(url));
    else bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    return thumb(bytes, max);
  } catch {
    return null;
  }
}

function thumb(bytes: Uint8Array, max: number): Uint8Array {
  try {
    let img = decode(bytes);
    if (img.width > max || img.height > max) img = resize(img, max);
    // JPEG keeps memory (and request bodies) ~10x smaller than PNG; the DO has 128 MB
    return new Uint8Array(jpeg.encode({ data: img.data as unknown as Uint8Array, width: img.width, height: img.height }, 88).data);
  } catch {
    return bytes;
  }
}

const DIRECTION_SCHEMA = S.obj({
  name: S.str("1-3 words"),
  idea: S.str("one sentence: the idea behind it, rooted in something true about this company"),
  world: S.str("2-3 sentences: the visual world: materials, light, place, era, energy"),
  palette: S.arr(S.obj({ name: S.str(), hex: S.str("#RRGGBB"), role: S.enum(["ink", "paper", "primary", "secondary", "accent", "support"]) }), "3-8 colours; exactly one ink and one paper"),
  type: S.obj({ display: S.str("font id"), text: S.str("font id"), mono: S.str("font id"), weight: S.num(), feel: S.str() }),
  imagery: S.obj({ kind: S.enum(["landscape", "abstract", "material", "lifestyle", "product", "illustration", "mixed"]), recipe: S.str("the image world in plain words: what is in the pictures, the place, the colour that owns the frame, the light, the finish, where the calm space for the logo is") }),
  graphics: S.arr(S.str(), "4-8 concrete layering moves the Composer will use, each specific enough to draw"),
  logoIdea: S.str("one sentence: what the symbol is and why"),
  never: S.arr(S.str(), "4-6 things this direction must never do"),
  refs: S.arr(S.str(), "ids of the references this direction borrows from"),
});

async function direct(c: Ctx, company: CompanyCard & { niche?: string }): Promise<Direction[]> {
  await c.stage("Directions", 18);
  const r0 = slot("directions", 0);
  await c.go("director", r0, 200);
  await c.chat(`I've read ${company.name}. I'm drawing up three directions: one excellent and expected, two braver.`);
  const content: any[] = [];
  for (const s of c.state.shots.filter((s) => !s.peer).slice(0, 2)) {
    const img = await imageOf(c, s.url, 900);
    if (img) content.push({ type: "text", text: `The company's own site (${s.src}):` }, imageBlock(img));
  }
  for (const s of c.state.shots.filter((s) => s.peer).slice(0, 4)) {
    const img = await imageOf(c, s.url, 700);
    if (img) content.push({ type: "text", text: `Peer in the niche, ${s.title}. This is what the space already looks like; do not look like this:` }, imageBlock(img));
  }
  for (const r of c.state.taste.slice(0, 6)) {
    const img = await imageOf(c, r.image, 900);
    if (img) content.push({ type: "text", text: `Reference ${r.id}, "${r.title}" (the craft bar; moves: ${r.moves.join("; ")}):` }, imageBlock(img));
  }
  content.push({
    type: "text",
    text:
      `Company card:\n${JSON.stringify(company, null, 1)}` +
      (c.state.input.brief ? `\n\nThe client's brief from their conversation with you:\n${c.state.input.brief.slice(0, 3000)}` : "") +
      `\n\nFonts you may use (ids only):\n${FONT_LIST()}`,
  });

  const out = await c.busy(
    "director",
    { ...r0, w: 3 * 420 + 64 },
    ask<{ directions: Direction[]; recommended: number; why: string }>(c.env, {
      effort: "high",
      onThought: (l) => c.say("director", l),
      maxTokens: 40000,
      system: [
        "You are the executive creative director of a world-class identity studio. You write the three routes your team will execute: they generate imagery with frontier image models (in plain-language asks, then rounds of fixes), vectorise a logo, and compose layered brand pieces in code (images under the real logo, type set big, colour fields, shapes).",
        "Most image problems are brand problems: a better prompt does not save a weak idea. So first decide the FEELING, from who the audience is (a consumer product is friendly, fun and warm; a tool for experts is calm and exact). Then find one idea per route, rooted in something true and specific about this company. Warm before clever. No house style: every brand gets its own world.",
        "Three routes a stranger could tell apart in five seconds. They are not a light/dark or bright/muted switch: each is its own world, with its own kind of imagery, its own colour idea and its own type voice. At least one route must speak the owner's language below.",
        "Invent each route's image world from this company's own material: what it makes, where it comes from, the moment its customers use it, an object or ritual only it owns, a word in its name. Do not reach for a stock route. Studios fall back on the same three moves for every client (a saturated nature series, a crew of clay characters, an old painting under a texture); use at most ONE of those across the three routes, and only if it is the truest idea for this company. Other kinds of world exist: a soft-focus photographic colour field, a toy-scale model set, paper cut-outs, a single giant object in an odd place, engraved two-ink illustration, risograph comics, a map, a uniform, a typographic system that becomes the image, packaging as a world, a strange product in an impossible place. Route 3 should be the one nobody in the niche would dare to make, and still be right.",
        "Colour: one colour idea used hard: one loud hue, a tonal partner and one accent, plus ink and paper. Name colours like a designer. Never neon on black, brutalist black and white, cold greys, bright red as the hero, or glassy purple gradients.",
        "imagery.recipe: describe the image world in plain words a creative director would say to a photographer or illustrator: what is in the pictures, the place, the colour that owns the frame, the light, the finish, where the calm space for the logo is. No jargon: never 'cinematic', 'movie grade', 'film grain', '8k', 'medium format', 'editorial', 'premium'. Grain and film looks are not a default. Never drab still lifes of ordinary objects (keyboards, desks, paper) with no point.",
        "graphics: 4-8 moves the Composer can build: e.g. 'the white logo centred on a full-bleed saturated poppy field, tagline in one flat colour below', 'headline in a light high-contrast serif, huge and tight, over a blurred colour field', 'words set in pills', 'a giant cropped wordmark in the loud hue'.",
        "The references are the bar for confidence and craft; borrow moves, never copy a brand. The peer screenshots show what the niche already looks like: stand apart from them (name the nearest neighbours in your head first).",
        "Fonts only from the list (ids). The owner loves a light high-contrast serif for headlines with a clean grotesk or rounded sans for text and mono for labels; use it where it fits, not everywhere. If the client's brief asks for something, honour it.",
        `Banned everywhere: ${BANNED.join(", ")}, glowing brains, robots, rockets, handshakes, generic blue tech waves, stock 3D blobs, people pointing at laptops.`,
        "Recommend the route (index 0-2) that is most right for the audience; when two are equally right, the one closer to the owner's taste. Say why in one plain sentence.",
        `The owner's taste (breaks ties and sets the mood; never a house style):\n${OWNER_TASTE}`,
        `How to portray a brand:\n${PORTRAYING}`,
        `Anti-defaults:\n${ANTI_DEFAULTS}`,
        rules("words"),
      ].join("\n\n"),
      content,
      schema: S.obj({ directions: S.arr(DIRECTION_SCHEMA, "exactly 3"), recommended: S.num(), why: S.str("one plain sentence") }),
    }),
  );
  const dirs = out.directions.slice(0, 3).map(fixDirection);
  c.state.directions = dirs;
  c.state.chosen = Math.max(0, Math.min(dirs.length - 1, Math.round(out.recommended)));
  for (const [i, d] of dirs.entries()) {
    const r = slot("directions", i);
    await c.go("director", r, 300);
    await c.place("director", "directions", `dir-${i}`, "direction", r, { ...d, index: i });
    await sleep(500);
  }
  await c.chat(`Three directions are on the board. I'd go with ${String.fromCharCode(65 + c.state.chosen)}, “${dirs[c.state.chosen].name}”: ${out.why} Pick one in the next 25 seconds, or I'll go ahead with mine.`);
  await c.save();
  return dirs;
}

function fixDirection(d: Direction): Direction {
  const ids = new Set(FONTS.map((f) => f.id));
  const byCat = (cat: string) => FONTS.find((f) => f.category === cat)?.id ?? FONTS[0].id;
  if (!ids.has(d.type.display)) d.type.display = byCat("sans");
  if (!ids.has(d.type.text)) d.type.text = byCat("sans");
  if (!ids.has(d.type.mono) || getFont(d.type.mono)?.category !== "mono") d.type.mono = byCat("mono");
  const f = getFont(d.type.display)!;
  d.type.weight = f.weights.reduce((a, b) => (Math.abs(b - d.type.weight) < Math.abs(a - d.type.weight) ? b : a));
  d.palette = d.palette.filter((x) => /^#[0-9a-f]{6}$/i.test(x.hex)).map((x) => ({ ...x, hex: x.hex.toUpperCase() }));
  if (!d.palette.some((x) => x.role === "ink")) d.palette.unshift({ name: "Ink", hex: "#141414", role: "ink" });
  if (!d.palette.some((x) => x.role === "paper")) d.palette.splice(1, 0, { name: "Paper", hex: "#F5F3EE", role: "paper" });
  const ink = d.palette.find((x) => x.role === "ink")!,
    paper = d.palette.find((x) => x.role === "paper")!;
  ink.hex = ensureContrast(ink.hex, paper.hex, 10);
  return d;
}

async function choose(c: Ctx, dirs: Direction[]): Promise<Direction> {
  await c.stage("Waiting for your pick", 24);
  const until = Date.now() + 25000;
  let picked: number | undefined;
  while (Date.now() < until) {
    const v = await c.storage.get<number>("choice");
    if (typeof v === "number" && v >= 0 && v < dirs.length) {
      picked = v;
      break;
    }
    await sleep(800);
  }
  const i = picked ?? c.state.chosen ?? 0;
  c.state.chosen = i;
  const d = dirs[i];
  c.state.direction = d;
  if (picked !== undefined) await c.chat(`${String.fromCharCode(65 + i)}, “${d.name}”. Good. Building it now.`);
  else await c.chat(`Going with ${String.fromCharCode(65 + i)}, “${d.name}”. You can fork any piece later.`);
  for (const [k] of dirs.entries()) await c.update("director", `dir-${k}`, { ...dirs[k], index: k, chosen: k === i });
  await c.save();
  return d;
}

// ───────────────────────── build: logo ∥ type ∥ colour ∥ images → compositions → kit ─────────────────────────

async function build(c: Ctx, company: CompanyCard, d: Direction, redo: { logo: boolean; images: boolean }, compNote?: string) {
  await c.stage("Building", 30);
  const typeP = typography(c, company, d);
  const colourP = colour(c, d);
  const logoP = redo.logo || !c.state.logo ? logo(c, company, d) : Promise.resolve(c.state.logo);
  const imagesP = redo.images || !c.state.gens.length ? images(c, company, d) : Promise.resolve(c.state.gens);
  const [type] = await Promise.all([typeP, colourP]);
  const [lg, gens] = await Promise.all([logoP.then(async (l) => ({ ...l!, wordmarkSvg: type.wordmarkSvg })), imagesP]);
  c.state.logo = lg;
  await c.save();
  await compose(c, company, d, lg, gens, compNote);
  await produce(c, company, d, lg);
}

async function typography(c: Ctx, company: CompanyCard, d: Direction) {
  await sleep(600);
  const r = slot("type", 0, { h: 340 });
  await c.go("type", r, 200);
  const fd = getFont(d.type.display)!,
    ft = getFont(d.type.text)!,
    fm = getFont(d.type.mono)!;
  await c.say("type", `${fd.family} ${d.type.weight} for display, ${ft.family} for text. ${d.type.feel}`.slice(0, 140));
  const font = await loadFont(d.type.display, d.type.weight, c.fetchAsset);
  const wmText = company.name;
  const tracking = fd.category === "serif" ? -0.01 : -0.03;
  const wm = wordmarkSvg(font, wmText, { sizePx: 200, tracking });
  const wmUrl = await c.put("type/wordmark.svg", wm.svg, "image/svg+xml");
  const nearest = (f: typeof fd, w: number) => f.files[f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))];
  c.state.type = { display: d.type.display, text: d.type.text, mono: d.type.mono, wordmarkText: wmText, tracking, weight: d.type.weight, rationale: d.type.feel };
  await c.place("type", "type", "type", "type", r, {
    display: fd.family,
    text: ft.family,
    mono: fm.family,
    displayUrl: nearest(fd, d.type.weight),
    textUrl: nearest(ft, 400),
    wordmarkText: wmText,
    wordmarkSvg: wm.svg,
    wordmarkUrl: wmUrl,
    weight: d.type.weight,
    tracking,
    rationale: d.type.feel,
  });
  return { wordmarkSvg: wm.svg };
}

async function colour(c: Ctx, d: Direction) {
  await sleep(1200);
  const r = slot("colour", 0);
  await c.go("colour", r, 200);
  const paper = d.palette.find((x) => x.role === "paper")!;
  const colours = d.palette.map((x) => ({ ...x, contrast: contrast(x.hex, x.role === "paper" ? d.palette.find((k) => k.role === "ink")!.hex : paper.hex) }));
  await c.say("colour", `${colours.length} colours. Ink on paper ${colours.find((x) => x.role === "ink")!.contrast}:1.`);
  await c.place("colour", "colour", "palette", "palette", r, { colours, rationale: d.world, avoided: [] });
}

async function logo(c: Ctx, company: CompanyCard, d: Direction): Promise<{ svg: string; name: string; wordmarkSvg: string }> {
  await c.stage("Logo", 34);
  const r0 = slot("marks", 0);
  await c.go("mark", r0, 200);
  await c.say("mark", `Symbol idea: ${d.logoIdea}`.slice(0, 140));
  for (let i = 0; i < 4; i++) await c.place("mark", "marks", `m${i + 1}`, "logo", slot("marks", i), { developing: true, name: "drafting" });
  const p = await c.busy(
    "mark",
    { ...r0, w: 4 * 260 + 96 },
    ask<{ candidates: { name: string; prompt: string }[] }>(c.env, {
      effort: "low",
      onThought: (l) => c.say("mark", l),
      system: [
        "You are the Mark Designer at a world-class identity studio. You brief an image model to draw logo symbol candidates; each result is vectorised into a real SVG, so it must be a clean, flat, single-colour silhouette.",
        "Write 4 prompts, each a DIFFERENT interpretation of the direction's logo idea: e.g. one built from the initial letter, one abstract geometric, one from a specific object or gesture tied to the idea, one using negative space. Each must be simple enough to read at 16px, distinctive enough to own, and not resemble any famous logo.",
        `How to write for the symbol model:\n${PROMPT_GUIDE.symbol}`,
        "Every prompt ends with: flat solid black shape on a pure white background, centred, no text, no letters unless the concept is a letterform, no gradients, no shadows, no outlines of a container, no mockup.",
        `Never: ${BANNED.join(", ")}, letters inside circles, generic hexagons or cubes, swooshes.`,
      ].join("\n\n"),
      content: `Company: ${company.name}: ${company.oneLiner}\nDirection: ${JSON.stringify({ name: d.name, idea: d.idea, world: d.world, logoIdea: d.logoIdea, graphics: d.graphics })}`,
      schema: S.obj({ candidates: S.arr(S.obj({ name: S.str("2-3 words"), prompt: S.str() }), "exactly 4") }),
    }),
  );
  const cands = p.candidates.slice(0, 4);
  for (const [i, k] of cands.entries()) await c.update("mark", `m${i + 1}`, { developing: true, name: k.name });
  await c.say("mark", "4 symbols drawing in parallel, then vectorising each to SVG");
  const res = await c.busy("mark", { ...r0, w: 4 * 260 + 96 }, symbolCandidates(c.env, cands.map((k) => k.prompt)).catch(() => []));
  const ink = d.palette.find((x) => x.role === "ink")!.hex,
    paper = d.palette.find((x) => x.role === "paper")!.hex;
  const primary = (d.palette.find((x) => x.role === "primary") ?? d.palette.find((x) => x.role === "accent") ?? { hex: ink }).hex;
  const ok: { i: number; svg: string; name: string }[] = [];
  for (const [i, x] of res.entries()) {
    const svg = x.svg ? sanitizeSvg(x.svg) : "";
    if (!svg) {
      await c.update("mark", `m${i + 1}`, { developing: false, name: cands[i]?.name ?? "candidate", killed: true });
      await c.verdict(`m${i + 1}`, false, "Did not vectorise cleanly.");
      continue;
    }
    ok.push({ i, svg, name: cands[i]?.name ?? `m${i + 1}` });
    await c.go("mark", slot("marks", i), 250);
    await c.update("mark", `m${i + 1}`, { developing: false, name: cands[i]?.name, svg });
  }
  if (!ok.length) {
    await c.say("mark", "No candidate vectorised. Falling back to a lettermark from the display face.");
    const font = await loadFont(d.type.display, d.type.weight, c.fetchAsset);
    const letter = wordmarkSvg(font, company.name.slice(0, 1).toUpperCase(), { sizePx: 200, tracking: 0 });
    return { svg: fitSymbol(letter.svg), name: "Lettermark", wordmarkSvg: "" };
  }
  // critic: every candidate rendered big, at 32 and 16px, reversed and on the primary colour
  await c.stage("Critic: logo", 46);
  await c.go("critic", slot("marks", ok[0].i), 300);
  await c.say("critic", "Rendering each symbol at 16px, reversed and on colour…");
  const sheets = await Promise.all(ok.map((m) => testSheet(m.svg, { ink, paper, accent: primary })));
  const v = await c.busy(
    "critic",
    { ...r0, w: 4 * 260 + 96 },
    ask<{ verdicts: { id: string; ok: boolean; score: number; reason: string }[] }>(c.env, {
      effort: "medium",
      onThought: (l) => c.say("critic", l),
      system: [
        "You are the studio's critic. You judge logo symbols the way a design director at a top studio would before a client presentation. Most AI logos are generic; you say so.",
        "Kill a candidate if: it is generic or clip-art; it reads as an existing famous logo; it falls apart at 16px; it has wobbly, uneven or traced-looking edges; it ignores the direction's idea; it is too detailed for a symbol.",
        "Approve at most two. score 0-10. reason: one concrete visual line under 80 characters.",
      ].join("\n\n"),
      content: [
        { type: "text", text: `Company: ${company.name}. Direction: ${d.name}: ${d.idea}. Logo idea: ${d.logoIdea}. Candidates: ${ok.map((m) => `m${m.i + 1} "${m.name}"`).join(", ")}.` },
        ...ok.flatMap((m, k) => [{ type: "text" as const, text: `m${m.i + 1}:` }, imageBlock(sheets[k])]),
      ],
      schema: S.obj({ verdicts: S.arr(S.obj({ id: S.str(), ok: S.bool(), score: S.num(), reason: S.str() })) }),
    }),
  );
  const vs = ok.map((m) => ({ m, v: v.verdicts.find((x) => x.id === `m${m.i + 1}`) ?? { id: `m${m.i + 1}`, ok: false, score: 0, reason: "No verdict." } }));
  const best = [...vs].sort((a, b) => Number(b.v.ok) - Number(a.v.ok) || b.v.score - a.v.score)[0];
  for (const x of vs.sort((a, b) => Number(a.v.ok) - Number(b.v.ok))) {
    await c.go("critic", slot("marks", x.m.i), 400);
    const win = x === best;
    await c.verdict(`m${x.m.i + 1}`, win, (win ? "Chosen. " : "") + x.v.reason);
    if (!win) await c.update("mark", `m${x.m.i + 1}`, { svg: x.m.svg, name: x.m.name, killed: true });
    await sleep(500);
  }
  c.state.chosenMark = `m${best.m.i + 1}`;
  return { svg: best.m.svg, name: best.m.name, wordmarkSvg: "" };
}

/** normalise any currentColor svg to viewBox 0 0 240 240 (already done by the vectoriser; this is the lettermark fallback) */
function fitSymbol(svg: string): string {
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const vb = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number) ?? [0, 0, 240, 240];
  const s = 168 / Math.max(vb[2], vb[3]);
  const tx = 120 - (vb[0] + vb[2] / 2) * s,
    ty = 120 - (vb[1] + vb[3] / 2) * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><g fill="currentColor" transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})">${inner}</g></svg>`;
}

async function testSheet(svg: string, p: { ink: string; paper: string; accent: string }): Promise<Uint8Array> {
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const place = (x: number, y: number, s: number, col: string) => `<g transform="translate(${x} ${y}) scale(${s / 240})" color="${col}" style="color:${col}">${inner.replace(/currentColor/g, col)}</g>`;
  let body = place(20, 20, 240, p.ink);
  let x = 290;
  for (const s of [64, 32, 16]) {
    body += place(x, 140 - s / 2, s, p.ink);
    x += s + 24;
  }
  body += `<rect x="460" y="20" width="240" height="240" fill="${p.ink}"/>` + place(500, 60, 160, p.paper) + place(670, 230, 16, p.paper);
  body += `<rect x="720" y="20" width="240" height="240" fill="${p.accent}"/>` + place(760, 60, 160, contrast(p.paper, p.accent) > contrast(p.ink, p.accent) ? p.paper : p.ink);
  return rasterize(`<svg xmlns="http://www.w3.org/2000/svg" width="980" height="280" viewBox="0 0 980 280"><rect width="980" height="280" fill="${p.paper}"/>${body}</svg>`, { width: 980 });
}

// ───────────────────────── Image studio ─────────────────────────

const ASPECTS = ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"] as const;

const IMAGE_SYSTEM = () =>
  [
    "You are the image lead at a world-class identity studio. You brief frontier image models the way the studio's owner does: a short plain ask in a few paragraphs, like a creative director talking to a photographer or illustrator, then rounds of blunt fixes. What the image says about the brand matters most; prompt wording least.",
    "Every image is raw material for the brand's pieces: the real logo and type are placed on top in code. So each image needs calm space designed in where the logo or headline will sit, and nothing in it may compete with them.",
    "The ask: say what to make and what is happening, the world, the colour that owns the frame, the light, the finish, and end with one or two sentences of hard constraints (aspect, where the empty space is, no text, no logos). No labelled lines, no parameter lists, no hex codes, no 'cinematic', 'movie grade', '8k', 'medium format', 'film grain', 'editorial', 'premium', 'award-winning'. Grain is not a default.",
    "Beautiful and specific beats moody and generic: saturated scenes, a single hue owning most of the frame, soft painterly finish, blurred photographic colour, characters with warmth, worlds that are a little unreal. Never drab still lifes of ordinary objects with no point.",
    `How the owner writes asks (copy the shape, not the content):\n${PROMPT_PATTERNS}`,
    `Imagery rules:\n${IMAGERY_RULES}`,
    `The owner's taste:\n${OWNER_TASTE}`,
  ].join("\n\n");

async function images(c: Ctx, company: CompanyCard, d: Direction): Promise<GenImage[]> {
  await sleep(1500);
  const r0 = slot("images", 0);
  const area = { ...r0, w: 3 * 420 + 64, h: 2 * 300 + 32 };
  await c.go("photo", r0, 200);
  await c.say("photo", `What the images must say first, then one key image, then the series off it.`);
  const jobs = Object.keys(PROMPT_GUIDE).filter((j) => j !== "symbol" && j !== "icon");
  // 1 · plan: the key image and four variants that share its grammar
  const plan = await c.busy(
    "photo",
    area,
    ask<{ says: string; key: { job: GenImage["job"]; aspect: (typeof ASPECTS)[number]; ask: string }; variants: { job: GenImage["job"]; aspect: (typeof ASPECTS)[number]; use: string; ask: string }[] }>(c.env, {
      effort: "medium",
      onThought: (l) => c.say("photo", l),
      system: IMAGE_SYSTEM(),
      content: `Company: ${company.name}: ${company.oneLiner}\nAudience: ${company.audience}\nRoute: ${JSON.stringify({ name: d.name, idea: d.idea, world: d.world, imagery: d.imagery, palette: d.palette.map((p) => `${p.name} (${p.role})`), graphics: d.graphics, never: d.never })}\n\nWrite: (1) says: one or two sentences on what these images tell the audience about the brand that only this brand could show. (2) key: the ask for the key image, the one the whole series is built from (usually the hero the logo sits on, 16:9 or 3:2). (3) variants: four asks that will be made WITH THE APPROVED KEY IMAGE ATTACHED, each starting from what to keep (the same world, finish, light and colour treatment) and then what changes (subject, colour that owns the frame, framing, aspect) so the series feels like one family with range: e.g. a square, a portrait, a wide calm backdrop for product UI, and a close detail.`,
      schema: S.obj({
        says: S.str(),
        key: S.obj({ job: S.enum(jobs), aspect: S.enum([...ASPECTS]), ask: S.str() }),
        variants: S.arr(S.obj({ job: S.enum(jobs), aspect: S.enum([...ASPECTS]), use: S.str("a few words"), ask: S.str() }), "exactly 4"),
      }),
    }),
  );
  await c.say("photo", plan.says);
  const gens: GenImage[] = [];
  const store = async (id: string, g: { bytes: Uint8Array; model: string; w: number; h: number }, prompt: string, job: GenImage["job"]) => {
    const ext = g.bytes[0] === 0xff ? "jpg" : "png";
    const url = await c.put(`gen/${id}-${Date.now() % 100000}.${ext}`, g.bytes, ext === "jpg" ? "image/jpeg" : "image/png");
    return { id, job, model: g.model, prompt, url, w: g.w, h: g.h } as GenImage;
  };
  const dataUri = (png: Uint8Array) => {
    let b = "";
    for (let i = 0; i < png.length; i += 0x8000) b += String.fromCharCode(...png.subarray(i, i + 0x8000));
    return `data:image/${png[0] === 0xff ? "jpeg" : "png"};base64,${btoa(b)}`;
  };

  // 2 · key image: two takes, the critic picks, then up to two rounds of blunt fixes
  await c.place("photo", "images", "g1", "gen", r0, { developing: true, prompt: plan.key.ask, job: plan.key.job, use: "key image" });
  const takes = await c.busy("photo", area, generate(c.env, plan.key.job, plan.key.ask, { aspect: plan.key.aspect, n: 2 }));
  if (!takes.length) throw new Error("The key image failed to generate.");
  let key = takes[0];
  let keyPrompt = plan.key.ask;
  for (let round = 1; round <= 3; round++) {
    const cands = round === 1 ? takes : [key];
    await c.go("critic", r0, 300);
    await c.say("critic", round === 1 ? "Two takes of the key image. Which one, and what is wrong with it?" : `Round ${round}: looking again at full size.`);
    const v = await c.busy(
      "critic",
      r0,
      ask<{ pick: number; done: boolean; wrong: string; fixes: string[] }>(c.env, {
        effort: "medium",
        onThought: (l) => c.say("critic", l),
        system: [
          "You are the studio's image critic, working the owner's loop: look at the image, name what is wrong bluntly, ask for a few numbered fixes. Done only when the checklist is clean and the 'what it must say' sentence is true of the picture.",
          "Judge as the owner would: is it beautiful? Does it feel like this brand's world, warm and specific, or like generic AI imagery (glossy plastic, teal-and-orange, evenly sharp, drab objects, cliché)? Is there real calm space where the logo will sit? Any text, letters, fake UI, watermarks, extra fingers, broken anatomy?",
          `The loop and checklist:\n${IMAGE_LOOP}`,
          `Imagery rules:\n${IMAGERY_RULES}`,
        ].join("\n\n"),
        content: [
          { type: "text", text: `Brand: ${company.name}. What the images must say: ${plan.says}\nThe ask was: ${keyPrompt}` },
          ...cands.flatMap((t, i) => [{ type: "text" as const, text: `Take ${i}:` }, imageBlock(thumb(t.bytes, 1024))]),
          { type: "text", text: "pick: index of the better take (0 if only one). done: true if it can ship as the key image. wrong: one blunt line. fixes: 1-3 short fix phrases in the owner's style (say what is wrong, then the fix), empty if done." },
        ],
        schema: S.obj({ pick: S.num(), done: S.bool(), wrong: S.str(), fixes: S.arr(S.str()) }),
      }),
    );
    key = cands[Math.max(0, Math.min(cands.length - 1, Math.round(v.pick)))];
    const shown = await store("g1", key, keyPrompt, plan.key.job);
    await c.update("photo", "g1", { developing: false, url: shown.url, prompt: keyPrompt, model: key.model, job: plan.key.job, use: "key image", round });
    if (v.done || round === 3 || !v.fixes.length) {
      await c.verdict("g1", true, v.done ? `Key image approved. ${v.wrong}`.slice(0, 110) : `Shipping round ${round}. ${v.wrong}`.slice(0, 110));
      gens.push(shown);
      break;
    }
    await c.verdict("g1", false, v.wrong.slice(0, 110));
    const fix = `${v.wrong} ${v.fixes.map((f, i) => `${i + 1}. ${f}`).join(" ")} Keep everything else exactly as it is.`;
    await c.go("photo", r0, 200);
    await c.say("photo", `Fixing: ${v.fixes.join("; ")}`.slice(0, 140));
    await c.update("photo", "g1", { developing: true, url: shown.url, prompt: fix, job: plan.key.job, use: "key image" });
    const [next] = await c.busy("photo", r0, generate(c.env, plan.key.job, fix, { aspect: plan.key.aspect, n: 1, refs: [dataUri(thumb(key.bytes, 1280))] }));
    if (!next) {
      gens.push(shown);
      await c.update("photo", "g1", { developing: false, url: shown.url });
      break;
    }
    key = next;
    keyPrompt = fix;
  }

  // 3 · the series, made with the approved key image attached
  const keyRef = dataUri(thumb(key.bytes, 1280));
  const vs = plan.variants.slice(0, 4);
  for (const [i, im] of vs.entries()) {
    const r = slot("images", i + 1);
    await c.go("photo", r, 120);
    await c.place("photo", "images", `g${i + 2}`, "gen", r, { developing: true, prompt: im.ask, job: im.job, use: im.use });
  }
  await c.say("photo", "Series: four variants made with the approved key image attached");
  await c.busy(
    "photo",
    area,
    Promise.all(
      vs.map(async (im, i) => {
        const id = `g${i + 2}`;
        try {
          const [g] = await generate(c.env, im.job, im.ask, { aspect: im.aspect, n: 1, refs: [keyRef] });
          if (!g) throw new Error("no image");
          const gi = await store(id, g, im.ask, im.job);
          gens.push(gi);
          await c.go("photo", slot("images", i + 1), 0);
          await c.update("photo", id, { developing: false, url: gi.url, prompt: im.ask, model: g.model, job: im.job, use: im.use });
        } catch (e: any) {
          await c.update("photo", id, { developing: false, failed: true, prompt: im.ask });
          await c.say("photo", `${id} failed: ${String(e.message ?? e).slice(0, 60)}`);
        }
      }),
    ),
  );
  gens.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  // 4 · the series on one contact sheet: drop anything that breaks the family
  await c.go("critic", slot("images", 1), 300);
  await c.say("critic", "Contact sheet: does each variant belong to the key image's family?");
  try {
    const thumbs = await Promise.all(gens.map((g) => imageOf(c, g.url, 512)));
    const v = await ask<{ frames: { id: string; ok: boolean; reason: string }[] }>(c.env, {
      effort: "low",
      system: `You are the studio's image critic. g1 is the approved key image; the rest are variants made from it. Reject a variant only if it breaks the family (different finish or world), has text, letters, logos or fake UI, looks like generic AI imagery, or leaves no calm space for the logo. Reasons: one blunt line.\n\n${IMAGERY_RULES}`,
      content: [{ type: "text", text: `What the images must say: ${plan.says}` }, ...gens.flatMap((g, i) => (thumbs[i] ? [{ type: "text" as const, text: `${g.id}:` }, imageBlock(thumbs[i]!)] : []))],
      schema: S.obj({ frames: S.arr(S.obj({ id: S.str(), ok: S.bool(), reason: S.str() })) }),
    });
    const bad = new Set(v.frames.filter((f) => !f.ok && f.id !== "g1").map((f) => f.id));
    for (const f of v.frames.filter((f) => bad.has(f.id))) {
      await c.go("critic", slot("images", Number(f.id.slice(1)) - 1), 300);
      await c.verdict(f.id, false, f.reason);
    }
    c.state.gens = gens.filter((g) => !bad.has(g.id));
  } catch {
    c.state.gens = gens;
  }
  await c.save();
  return c.state.gens;
}

// ───────────────────────── Composer: layered pieces, critiqued, revised ─────────────────────────

const FORMATS = [
  { name: "Hero", w: 1600, h: 1000 },
  { name: "Poster", w: 1080, h: 1350 },
  { name: "Social square", w: 1080, h: 1080 },
  { name: "Type poster", w: 1080, h: 1350 },
  { name: "Brand graphics", w: 1600, h: 1000 },
  { name: "Colour & type", w: 1600, h: 1000 },
];

function compSchema() {
  // Structured outputs allow few optional fields, so the kind-specific fields travel as one JSON string.
  const layer = S.obj({
    kind: S.enum(["image", "rect", "shape", "text", "logo", "cursor", "swatches", "ascii", "pattern"]),
    x: S.num(),
    y: S.num(),
    w: S.num(),
    h: S.num(),
    rotate: S.num("degrees, 0 for none"),
    opacity: S.num("0-1, 1 for opaque"),
    props: S.str("JSON object with this kind's other fields, exactly as in the layer guide, e.g. {\"src\":\"g2\",\"fit\":\"cover\",\"effect\":{\"type\":\"duotone\",\"colors\":[\"#0E0E0C\",\"#FF3B1F\"]}}"),
  });
  const comp = S.obj({ id: S.str(), name: S.str(), w: S.num(), h: S.num(), bg: S.str(), grain: S.num("0 for none"), intent: S.str("one line: the move this piece makes"), layers: S.arr(layer) });
  return S.obj({ comps: S.arr(comp) });
}

/** turn the model's wire format (props as a JSON string) into Comp layers */
function toComps(raw: any[]): (Comp & { intent: string })[] {
  return raw.map((c) => ({
    ...c,
    layers: (c.layers ?? []).map((l: any) => {
      let extra: any = {};
      try {
        extra = JSON.parse(l.props || "{}");
      } catch {}
      const { props, ...base } = l;
      const out: any = { ...extra, ...base };
      if (!out.rotate) delete out.rotate;
      if (out.opacity === 1 || out.opacity == null) delete out.opacity;
      return out;
    }),
  }));
}

async function compose(c: Ctx, company: CompanyCard, d: Direction, lg: { svg: string; wordmarkSvg: string; name: string }, gens: GenImage[], note?: string) {
  await c.stage("Composing", 60);
  const r0 = slot("comps", 0);
  await c.go("composer", r0, 200);
  await c.say("composer", "Laying out the hero pieces: images under the real logo, type as image, code effects");
  for (const [i, f] of FORMATS.entries()) await c.place("composer", "comps", `c${i + 1}`, "comp", slot("comps", i), { developing: true, name: f.name });

  // what the composer sees: every image, the logo, the bar
  const imgs: Record<string, Uint8Array> = {};
  const content: any[] = [];
  for (const g of gens) {
    const full = await imageOf(c, g.url, 1600);
    if (!full) continue;
    imgs[g.id] = full;
    content.push({ type: "text", text: `Image ${g.id} (${g.job}, ${g.w}×${g.h}):` }, imageBlock(thumb(full, 512)));
  }
  const ink = d.palette.find((x) => x.role === "ink")!.hex,
    paper = d.palette.find((x) => x.role === "paper")!.hex;
  const logoPng = await rasterize(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240"><rect width="480" height="240" fill="${paper}"/><g color="${ink}" style="color:${ink}">${lg.svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/currentColor/g, ink)}</g></svg>`, { width: 480 });
  content.push({ type: "text", text: "The chosen logo symbol (it is a real vector; you place it with a logo layer, in any palette colour):" }, imageBlock(logoPng));
  for (const r of c.state.taste.slice(0, 4)) {
    const img = await imageOf(c, r.image, 700);
    if (img) content.push({ type: "text", text: `Reference "${r.title}" (the bar; moves: ${r.moves.join("; ")}):` }, imageBlock(img));
  }
  const copy = [company.oneLiner, ...company.taglineCandidates].filter((s) => s && s.length < 140);
  content.push({
    type: "text",
    text:
      `Company: ${company.name}\nDirection: ${JSON.stringify({ name: d.name, idea: d.idea, world: d.world, graphics: d.graphics, never: d.never })}\n` +
      `Palette (use only these, plus #FFFFFF and #000000 if needed): ${d.palette.map((p) => `${p.name} ${p.hex} (${p.role})`).join(", ")}\n` +
      `Fonts: display=${d.type.display} ${d.type.weight}, text=${d.type.text}, mono=${d.type.mono}\n` +
      `Approved copy (the only sentences you may set; you may also set the company name and single words from these): ${JSON.stringify(copy)}\n` +
      `Formats to make, in this order: ${FORMATS.map((f, i) => `c${i + 1} "${f.name}" ${f.w}×${f.h}`).join("; ")}.` +
      (note ? `\n\nThe client asked for this change on this branch: "${note}". Apply it.` : ""),
  });
  const system = [
    "You are the senior designer at a world-class identity studio who builds the identity's hero pieces. You compose in layers, in code: generated images (cropped, dithered, halftoned, duotoned), the real vector logo (usually white or ink on top of an image or a colour field), type set huge, rotated, cropped off the edge or boxed, bold shapes, colour fields, swatches, contact sheets, and occasionally collaborative cursors and selection frames as graphic devices.",
    "Every piece needs one clear idea and a focal point, real layering (something sits over something), confident scale contrast, and generous, deliberate margins. Make choices an average template would never make. The six pieces must vary in layout and technique while clearly being one brand.",
    "Let the images be beautiful. Most of the time the image is shown as it is, full bleed or large, with the logo and a short line in one flat colour on its calm area. Effects (dither, halftone, duotone, posterize, ascii) are a deliberate choice for one or two pieces at most, only where the route calls for them; grain is not a default. Short, witty, sentence-case headlines, big and tight.",
    `The owner's taste (sets the mood):\n${OWNER_TASTE}`,
    "Hard rules: only palette colours (plus pure white/black); only the approved copy, the company name, or single words taken from it; no eyebrow labels, no all-caps captions, no lorem ipsum, no fake numbers, no URLs; text over images must be legible (use a colour field, box or darker area); the logo appears in at least four pieces; never put the logo on a busy area of an image; keep important content 60px+ from edges unless it bleeds on purpose.",
    "Coordinates are pixels in each comp's own size. Layers are bottom to top.",
    "Text may use only letters, digits and plain punctuation: no symbols such as ⌘ ⏎ → ✦ or emoji (the fonts do not have them). Draw a keycap or arrow with shapes instead.",
    "Output format: each layer has kind, x, y, w, h, rotate, opacity, and props: a JSON string holding every other field of that layer kind from the guide (src, effect, text, font, size, color, fill, shape, variant, box, frame, bleed, colors, label...).",
    COMP_GUIDE,
    TASTE_RULES ? `House layout notes (the owner's taste above wins where they disagree):\n${TASTE_RULES}` : "",
  ].join("\n\n");

  const first = await c.busy(
    "composer",
    { ...r0, w: 3 * 520 + 64, h: 2 * 520 + 32 },
    ask<{ comps: (Comp & { intent: string })[] }>(c.env, { effort: "high", onThought: (l) => c.say("composer", l), maxTokens: 48000, system, content, schema: compSchema() }),
  );
  const assets: CompAssets = {
    images: imgs,
    logo: { symbolSvg: lg.svg, wordmarkSvg: lg.wordmarkSvg },
    fonts: { display: d.type.display, text: d.type.text, mono: d.type.mono, displayWeight: d.type.weight },
  };
  let specs = toComps(first.comps).slice(0, FORMATS.length).map((s, i) => ({ ...s, id: `c${i + 1}`, name: FORMATS[i]?.name ?? s.name }));
  let rendered = await renderAll(c, specs, assets, 1);

  // critic → one revision round on the weak pieces
  await c.stage("Critic: compositions", 78);
  await c.go("critic", r0, 300);
  await c.say("critic", "Would a design director ship each of these today?");
  const ref = await Promise.all(c.state.taste.slice(0, 3).map((r) => imageOf(c, r.image, 600)));
  const crit = await c.busy(
    "critic",
    { ...r0, w: 3 * 520 + 64, h: 2 * 520 + 32 },
    ask<{ pieces: { id: string; ship: boolean; fix: string }[] }>(c.env, {
      effort: "medium",
      onThought: (l) => c.say("critic", l),
      system: [
        "You are the studio's design director reviewing compositions before they go to the client. Compare them with the references: that is the bar.",
        "ship=false if: anything is illegible or low-contrast; text collides with the logo or the edge by accident; it feels empty, cramped, generic or templated; the layering is timid; colours fight; the image treatment looks like a filter rather than a decision; it repeats another piece's layout.",
        "fix: the exact change to make, in one or two concrete sentences (positions, sizes, colours, which layer). For pieces that ship, fix may suggest a small polish or be empty.",
        `The owner's taste:\n${OWNER_TASTE}`,
        `Rubric:\n${CRITIQUE_RUBRIC}`,
      ].join("\n\n"),
      content: [
        ...ref.flatMap((img, i) => (img ? [{ type: "text" as const, text: `Reference ${i + 1}:` }, imageBlock(img)] : [])),
        ...rendered.flatMap((r) => [{ type: "text" as const, text: `${r.id} "${r.name}":` }, imageBlock(thumb(r.png, 800))]),
      ],
      schema: S.obj({ pieces: S.arr(S.obj({ id: S.str(), ship: S.bool(), fix: S.str() })) }),
    }),
  );
  const weak = crit.pieces.filter((p) => !p.ship && specs.some((s) => s.id === p.id)).slice(0, 4);
  for (const p of crit.pieces) {
    await c.go("critic", slot("comps", Number(p.id.slice(1)) - 1), 250);
    await c.verdict(p.id, p.ship, p.ship ? "Ships." : p.fix.slice(0, 110));
  }
  if (weak.length) {
    await c.stage("Revising", 84);
    await c.say("composer", `Revising ${weak.map((w) => w.id).join(", ")}: ${weak[0].fix}`.slice(0, 140));
    const rev = await c.busy(
      "composer",
      { ...r0, w: 3 * 520 + 64, h: 2 * 520 + 32 },
      ask<{ comps: (Comp & { intent: string })[] }>(c.env, {
        effort: "medium",
        onThought: (l) => c.say("composer", l),
        maxTokens: 40000,
        system,
        content: [
          ...content,
          ...rendered.filter((r) => weak.some((w) => w.id === r.id)).flatMap((r) => [{ type: "text" as const, text: `Your current ${r.id}:` }, imageBlock(thumb(r.png, 800))]),
          { type: "text", text: `Revise ONLY these pieces, keeping their id, name and size. Director's notes:\n${weak.map((w) => `${w.id}: ${w.fix}`).join("\n")}\n\nTheir current specs:\n${JSON.stringify(specs.filter((s) => weak.some((w) => w.id === s.id)))}` },
        ],
        schema: compSchema(),
      }),
    );
    const revised = toComps(rev.comps).filter((s) => weak.some((w) => w.id === s.id));
    specs = specs.map((s) => revised.find((r) => r.id === s.id) ?? s);
    const again = await renderAll(c, revised, assets, 2);
    rendered = rendered.map((r) => again.find((a) => a.id === r.id) ?? r);
    for (const a of again) await c.verdict(a.id, true, "Revised.");
  }
  c.state.comps = rendered.map((r) => ({ id: r.id, name: r.name, url: r.url, spec: specs.find((s) => s.id === r.id)! }));
  await c.save();
}

async function renderAll(c: Ctx, specs: Comp[], assets: CompAssets, experiment: number) {
  const out: { id: string; name: string; url: string; png: Uint8Array }[] = [];
  for (const s of specs) {
    const i = Number(s.id.slice(1)) - 1;
    const r = slot("comps", i);
    await c.go("composer", r, 150);
    try {
      const res = await renderComp(s, assets, c.fetchAsset);
      const url = await c.put(`comps/${s.id}-v${experiment}.png`, res.png, "image/png");
      out.push({ id: s.id, name: s.name, url, png: res.png });
      await c.update("composer", s.id, { developing: false, url, name: s.name, spec: s, experiment });
    } catch (e: any) {
      console.error("comp", s.id, e);
      await c.update("composer", s.id, { developing: false, failed: true, name: s.name });
      await c.say("composer", `${s.name} failed to render: ${String(e.message ?? e).slice(0, 60)}`);
    }
  }
  return out;
}

// ───────────────────────── Producer ─────────────────────────

async function produce(c: Ctx, company: CompanyCard, d: Direction, lg: { svg: string; wordmarkSvg: string; name: string }) {
  await c.stage("Producing kit", 90);
  const { produceKit } = await import("./kit/produce");
  const fonts = {
    display: await loadFont(d.type.display, d.type.weight, c.fetchAsset),
    text: await loadFont(d.type.text, 400, c.fetchAsset),
    mono: await loadFont(d.type.mono, 400, c.fetchAsset),
  };
  const tf = (f: Font) => (s: string, size: number, o?: any) => textPath(f, s, size, o);
  const role = (...rs: StudioColour["role"][]) => {
    for (const r of rs) {
      const x = d.palette.find((k) => k.role === r);
      if (x) return x;
    }
    return d.palette[0];
  };
  const paperC = role("paper");
  const col = (x: StudioColour) => ({ hex: x.hex, name: x.name, contrast: contrast(x.hex, paperC.hex) });
  const input = {
    T: { display: tf(fonts.display), text: tf(fonts.text), mono: tf(fonts.mono) },
    name: company.name,
    wordmarkText: c.state.type?.wordmarkText ?? company.name,
    palette: { ink: col(role("ink")), paper: col(paperC), fog: col(role("support", "secondary")), accent: col(role("primary", "accent", "secondary")) },
    type: { display: d.type.display, text: d.type.text, mono: d.type.mono, tracking: c.state.type?.tracking ?? -0.02, weight: d.type.weight },
    mark: { svg: lg.svg, smallSvg: lg.svg, gridSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"></svg>`, name: lg.name, system: d.logoIdea },
    photos: [],
    oneLiner: company.oneLiner,
    url: hostOf(company.sourceUrl).includes("github.com") ? "" : hostOf(company.sourceUrl),
    brief: { direction: d.name, moodWords: company.tone.slice(0, 3) },
    points: company.facts.slice(0, 3),
  };
  // legacy fields the MCP install path reads
  c.state.palette = {
    colours: (["ink", "paper", "fog", "accent"] as const).map((k) => {
      const x = input.palette[k];
      return { role: k, name: x.name, hex: x.hex, contrast: x.contrast };
    }),
    rationale: d.world,
    avoided: [],
  };
  c.state.marks = [{ id: "m1", name: lg.name, system: d.logoIdea, svg: lg.svg, smallSvg: lg.svg, gridSvg: "", rationale: d.logoIdea }];
  c.state.chosenMark = "m1";
  (c.state as any).brief = { direction: d.name, idea: d.idea };
  const zipFiles: { path: string; data: Uint8Array | string }[] = [];
  let i = 0;
  await c.go("producer", slot("kit", 0), 300);
  await c.say("producer", "Exporting logo files, icons and tokens from the vector masters");
  let chain: Promise<void> = Promise.resolve();
  const SHOW = [/symbol-ink\.svg$/, /horizontal-ink\.svg$/, /favicon\.svg$/, /app-icon-512\.png$/, /tokens\.json$/];
  const onFile = async (f: any) => {
    // the old template pieces (social, slides, identity sheet) are replaced by the compositions
    if (/^(06-templates|07-identity|05-imagery)\//.test(f.path)) return;
    const isPng = f.path.endsWith(".png");
    const type = isPng ? "image/png" : f.path.endsWith(".svg") ? "image/svg+xml" : f.path.endsWith(".json") ? "application/json" : f.path.endsWith(".css") ? "text/css" : "text/plain";
    const url = await c.put(`kit/${f.path}`, f.data, type);
    zipFiles.push({ path: f.path, data: f.data });
    c.state.kit.push({ name: `kit/${f.path}`, url, w: f.w, h: f.h, group: f.group });
    if (!SHOW.some((re) => re.test(f.path))) return;
    const r = slot("kit", i++);
    await c.go("producer", r, 0);
    await c.place("producer", "kit", `k-${f.path}`, "asset", r, { name: f.path.split("/").pop(), thumb: f.path.endsWith(".svg") || isPng ? url : undefined, w: f.w, h: f.h, bg: f.previewBg });
  };
  try {
    await produceKit(input as any, (svg: string, o: any) => rasterize(svg, o), (f: any) => {
      chain = chain.then(() => onFile(f)).catch((e) => console.error("asset", f.path, e));
    });
  } catch (e) {
    console.error("kit", e);
  }
  await chain;
  // compositions + generated images go in the kit too
  for (const cp of c.state.comps) {
    const a = await getAsset(c.env, cp.url.slice(3));
    if (a) zipFiles.push({ path: `06-compositions/${cp.id}-${cp.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`, data: new Uint8Array(a.data) });
  }
  for (const g of c.state.gens) {
    const a = await getAsset(c.env, g.url.slice(3));
    if (a) zipFiles.push({ path: `05-imagery/${g.id}-${g.job}.${g.url.endsWith(".jpg") ? "jpg" : "png"}`, data: new Uint8Array(a.data) });
  }
  zipFiles.push({ path: "direction.json", data: JSON.stringify({ direction: d, comps: c.state.comps.map((x) => ({ id: x.id, name: x.name, spec: x.spec })) }, null, 2) });
  const { buildZip } = await import("./kit/zip");
  const zip = buildZip(zipFiles, { name: `${company.name} brand kit` });
  const zipUrl = await c.put("brand-kit.zip", zip, "application/zip");
  c.state.kit.push({ name: "brand-kit.zip", url: zipUrl, group: "tokens" });
  await c.save();
  const kd = at("kit", 0, Math.ceil(i / 4) * 232, 4 * 260 + 3 * 32, 120);
  await c.go("producer", kd, 300);
  await c.place("producer", "kit", "kit-done", "note", kd, { text: `brand-kit.zip · ${zipFiles.length} files`, action: "download", href: zipUrl });
}

// ───────────────────────── forks ─────────────────────────

async function loadParent(c: Ctx): Promise<StudioState | null> {
  const id = c.state.input.parent!;
  const r = await c.env.RUN.get(c.env.RUN.idFromName(id)).fetch("https://run/state");
  if (!r.ok) return null;
  return (await r.json()) as StudioState;
}

async function forkStudio(c: Ctx, p: StudioState) {
  const note = c.state.input.note ?? "";
  const from = c.state.input.from;
  await c.stage("Forking", 10);
  c.state.company = p.company;
  c.state.links = p.links ?? [p.input.link];
  c.state.taste = p.taste ?? [];
  c.state.shots = p.shots ?? [];
  c.state.directions = p.directions ?? [];
  c.state.logo = p.logo;
  c.state.gens = p.gens ?? [];
  c.state.type = p.type;
  const d0 = p.direction ?? p.directions?.[p.chosen ?? 0];
  if (!p.company || !d0) throw new Error("The parent run has nothing to fork yet.");
  await c.go("director", slot("directions", 0), 200);
  await c.emit({ type: "chat", from: "user", text: note });
  const fromComp = from ? p.comps?.find((x) => x.id === from) : undefined;
  const out = await c.busy(
    "director",
    slot("directions", 0),
    ask<{ direction: Direction; redoLogo: boolean; redoImages: boolean; compNote: string; reply: string }>(c.env, {
      effort: "medium",
      onThought: (l) => c.say("director", l),
      system: [
        "You are the executive creative director. The client forked an existing identity and asked for a change. Revise the direction to honour the request while keeping everything that still works. Change only what the request implies.",
        "redoLogo: true only if the request is about the logo/symbol. redoImages: true only if it affects imagery (mood, colour, subject, light). compNote: the instruction for the Composer (layout and layering changes), in one or two sentences. reply: one or two plain sentences to the client saying what you are changing.",
        `Fonts you may use (ids only):\n${FONT_LIST()}`,
      ].join("\n\n"),
      content: [
        ...(fromComp ? [{ type: "text" as const, text: `They forked from the piece "${fromComp.name}":` }, imageBlock(thumb((await imageOf(c, fromComp.url, 800)) ?? new Uint8Array(), 800))] : []),
        { type: "text" as const, text: `Company: ${JSON.stringify(p.company)}\nCurrent direction: ${JSON.stringify(d0)}\n\nClient's request: "${note}"` },
      ],
      schema: S.obj({ direction: DIRECTION_SCHEMA, redoLogo: S.bool(), redoImages: S.bool(), compNote: S.str(), reply: S.str() }),
    }),
  );
  const d = fixDirection(out.direction);
  c.state.directions = [d];
  c.state.chosen = 0;
  c.state.direction = d;
  await c.chat(out.reply);
  await c.place("director", "directions", "dir-0", "direction", slot("directions", 0), { ...d, index: 0, chosen: true });
  // show the parent's research so the branch reads on its own
  for (const [i, s] of (p.shots ?? []).slice(0, 3).entries()) await c.place("researcher", "research", `shot-${i}`, "shot", slot("research", 1 + i), { url: s.url, title: s.title, src: s.src });
  await c.place("researcher", "research", "company", "company", slot("research", 0, { h: 300 }), p.company);
  if (!out.redoLogo && p.logo) {
    await c.place("mark", "marks", "m1", "logo", slot("marks", 0), { svg: p.logo.svg, name: p.logo.name });
  }
  if (!out.redoImages) {
    for (const [i, g] of c.state.gens.entries()) await c.place("photo", "images", g.id, "gen", slot("images", i), { url: g.url, prompt: g.prompt, model: g.model, job: g.job });
  }
  await c.save();
  await build(c, p.company, d, { logo: out.redoLogo, images: out.redoImages }, out.compNote || note);
}

function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}
