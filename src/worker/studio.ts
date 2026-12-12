// The studio pipeline (v2). One run = research → three directions → (logo ∥ type ∥ colour ∥ image studio)
// → compositions (layered in code, critiqued, revised) → kit. Forks reuse the parent's work.
import type { Run } from "./run";
import type { Env } from "./env";
import type { AgentId, BrandState, Card, CompanyCard, ZoneId } from "../shared/types";
import type { Comp, CompAssets, Direction, GenImage, Persona, StudioColour, TasteRef } from "../shared/studio";
import { at, slot } from "../shared/layout";
import { contrast, ensureContrast } from "../shared/colour";
import { FONTS, getFont } from "../shared/fonts";
import { ask, imageBlock, S, source } from "./agents/claude";
import { BANNED } from "./agents/rules";
import { gatherSource } from "./sources/research";
import * as delightful from "./sources/delightful";
import { screenshot } from "./sources/screenshot";
import { pickRefs } from "./taste/library";
import { LOOKS, IMAGE_RULES } from "./gen/looks";
import { handoverMd } from "./mcp/handover";
import { generate, symbolCandidates, PROMPT_GUIDE, mockup } from "./gen";
import { falUpload } from "./gen/fal";
import { buildBoard, budgetOf, inlineMark } from "./compose/board";
import { renderComp, COMP_GUIDE } from "./compose";
import { sanitizeSvg } from "./render/sanitize";
import { rasterize } from "./render/raster";
import { loadFont, textPath, wordmarkSvg, type Font } from "./render/text";
import { indexRun, putAsset, getAsset } from "./store";
import { decode, resize, encodePng } from "./photo/treat";
import jpeg from "jpeg-js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One pixel-heavy job at a time per isolate. Several runs can share one isolate's 128 MB,
 *  so decoding and rendering are queued here instead of happening all at once. */
let lane: Promise<unknown> = Promise.resolve();
/** Tells that make a brand look generated. Every critic hunts for them; any hit is a reject. */
const KILL_LIST = [
  "a literal metaphor of the name or the product (a bird for 'Bird', a cloud for a cloud company)",
  "an image that depicts the product, its name or its category",
  "fake cursors, selection boxes, frames around words, UI chrome used as decoration",
  "dark moody cinematic renders, charred or burnt textures, teal-and-orange",
  "more than one accent colour fighting for attention; untinted pure grey neutrals",
  "default bold condensed type doing all the work",
  "the same slogan or the same image repeated across pieces",
  "a stock shape as the mark (plain circle, generic leaf, globe, lightbulb, swoosh) or anything resembling a real brand's logo",
  "a bento grid of equal tiles with no scale contrast",
  "copy on more than three pieces",
];

function heavy<T>(fn: () => T | Promise<T>): Promise<T> {
  const next = lane.then(fn, fn);
  lane = next.catch(() => {});
  return next;
}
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
  personas?: Persona[];
  profile?: string;
  ledger?: string[];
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
  /** a persona (ICP judge) shown as a guest cursor with a name tag */
  async guest(p: Persona, r: Rect, text?: string) {
    const agent = `guest:${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`;
    const who = { name: `${p.name}, ${p.age}`, colour: p.colour, role: `${p.role} · ${p.city}` };
    await this.emit({ type: "move", agent, who, x: Math.round(r.x + r.w * (0.25 + Math.random() * 0.5)), y: Math.round(r.y + r.h * (0.25 + Math.random() * 0.5)) });
    if (text) {
      await sleep(400);
      await this.emit({ type: "think", agent, who, text: text.slice(0, 140) });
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
  const c = new Ctx(run, R.env, input, t0);
  if (await R.ctx.storage.get("started")) {
    // the DO restarted mid-run (a crash or a deploy): resume from the last finished step instead of dying
    const st = await R.ctx.storage.get<StudioState>("state");
    if (!st || st.status !== "running") return;
    const tries = ((await R.ctx.storage.get<number>("resumes")) ?? 0) + 1;
    await R.ctx.storage.put("resumes", tries);
    c.state = st;
    if (tries > 2) {
      c.state.status = "error";
      c.state.error = "The run was interrupted twice. Fork it to continue.";
      await c.save();
      await c.emit({ type: "run", status: "error", error: c.state.error });
      return;
    }
    await c.say("director", "Picking up where we left off.");
    return finish(c, () => resume(c));
  }
  await R.ctx.storage.put("started", true);
  await node(c, { status: "running" });
  return finish(c, () => studio(c));
}

async function finish(c: Ctx, work: () => Promise<void>) {
  try {
    await work();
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

/** continue a run from what its saved state already holds */
async function resume(c: Ctx) {
  if (c.state.input.parent && !c.state.direction) {
    const p = await loadParent(c);
    if (p) return forkStudio(c, p);
  }
  const company = c.state.company ?? (await research(c));
  const dirs = c.state.directions.length ? c.state.directions : await direct(c, company);
  const d = c.state.direction ?? (await choose(c, dirs));
  await build(c, company, d, { logo: !c.state.logo, images: !c.state.gens.length });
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
    personas: Omit<Persona, "colour">[];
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
        "personas: 3 believable people from this company's real audience who will judge the work (the ideal customer profile). Each: first name, age, city, role, 2-3 real companies with brands they admire (the best-performing brands in or near this field), and notices: one sentence on what makes them trust or ignore a brand. Make them different from each other (age, place, taste).",
        "taglineCandidates: only exact short phrases that appear in the sources (verbatim).",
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
        personas: S.arr(S.obj({ name: S.str(), age: S.num(), city: S.str(), role: S.str(), loves: S.arr(S.str()), notices: S.str() }), "exactly 3"),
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
  const tags = ["#F24E1E", "#A259FF", "#1ABCFE", "#0ACF83", "#FFC700", "#FF7262"];
  c.state.personas = (out.personas ?? []).slice(0, 3).map((p, i) => ({ ...p, age: Math.round(p.age), colour: tags[(i * 2 + 1) % tags.length] }));
  for (const [i, p] of c.state.personas.entries()) {
    const r = slot("research", 6 + i);
    await c.place("researcher", "research", `persona-${i}`, "persona", r, p);
    await c.guest(p, r, p.notices);
  }
  await c.place("researcher", "research", "company", "company", cardRect, company);
  await c.say("researcher", `${out.niche}. Screenshotting ${out.peers.map((p) => p.name).join(", ")} to see what the space looks like.`);

  // peers (what the niche already looks like) ∥ taste references (the bar)
  const peerShots = (async () => {
    const res = await Promise.all(out.peers.slice(0, 3).map((p) => screenshot(c.env, p.url).catch(() => null)));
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
    const refs: TasteRef[] = pickRefs(out.tasteTags, 6);
    if (c.env.DELIGHTFUL_KEY) {
      try {
        const found = await delightful.searchReferences(c.env, out.searchQuery, 6);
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
      const rect = slot("research", 10 + i);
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
    return await heavy(() => thumb(bytes, max));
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
  palette: S.arr(S.obj({ name: S.str(), hex: S.str("#RRGGBB") }), "4-7 colours, loudest first"),
  grounds: S.arr(S.str("#RRGGBB"), "2-4 of the palette colours the pieces sit on as full backgrounds"),
  type: S.obj({ display: S.str("font id"), text: S.str("font id"), mono: S.str("font id"), weight: S.num(), feel: S.str() }),
  imagery: S.obj({ kind: S.enum(["landscape", "abstract", "material", "lifestyle", "product", "illustration", "mixed"]), look: S.enum(LOOKS.map((l) => l.id)), recipe: S.str("the image world in plain words: what is in the pictures, the place, the colour that owns the frame, the light, the finish, where the calm space for the logo is") }),
  graphics: S.arr(S.str(), "4-8 concrete layering moves the Composer will use, each specific enough to draw"),
  logoIdea: S.str("one sentence: what the symbol is and why"),
  never: S.arr(S.str(), "4-6 things this direction must never do"),
  refs: S.arr(S.str(), "ids of the references this direction borrows from"),
  rule: S.str("the idea written as a rule the whole system obeys, e.g. 'everything is built from one 8px stroke' or 'every image is seen through frosted glass'"),
  register: S.str("2-3 words: where the brand sits, e.g. 'quiet technical', 'warm editorial', 'loud playful'"),
  layout: S.enum(["collage", "swiss", "editorial"]),
  line: S.str("the one voice line, 5 words max, said once, never a slogan pun on the name"),
  descriptor: S.str("2-4 lowercase words: what the company is, plainly"),
  hero: S.str("#RRGGBB: the ONE hero colour from the palette; everything else is tinted neutrals and at most one support colour"),
  markGrammar: S.enum(["solid", "inline", "outline"]),
  treatment: S.enum(["grain", "duotone", "halftone", "dither"]),
  ui: S.obj({ title: S.str("a real screen title from the product"), rows: S.arr(S.obj({ label: S.str("a real item from the product, 2-5 words"), status: S.str("one word") }), "exactly 4"), prompt: S.str("placeholder text for the product's input, 3-7 words") }),
});

async function direct(c: Ctx, company: CompanyCard & { niche?: string }): Promise<Direction[]> {
  await c.stage("Directions", 18);
  const r0 = slot("directions", 0);
  await c.go("director", r0, 200);
  c.state.profile = await profileFor(c);
  await c.chat(c.state.profile ? `I've read ${company.name}, and what I've learned about your taste: ${c.state.profile.slice(0, 220)}${c.state.profile.length > 220 ? "…" : ""}` : `I've read ${company.name}. I'm drawing up three directions: one right, one braver, one nobody in the niche would dare.`);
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
      (c.state.profile ? `\n\nClient taste profile (learned from their past decisions):\n${c.state.profile}` : "") +
      (c.state.personas?.length ? `\n\nThe audience panel who will judge the work:\n${c.state.personas.map((p) => `${p.name}, ${p.age}, ${p.role} in ${p.city}; loves ${p.loves.join(", ")}; ${p.notices}`).join("\n")}` : "") +
      `\n\nThe looks library: imagery systems reverse-engineered from real identities. Each route takes a different one as imagery.look, chosen because it fits this company, and the recipe makes it specific:\n${LOOKS.map((l) => `${l.id}: ${l.name}. Fits: ${l.fits}`).join("\n")}` +
      `\n\nFonts you may use (ids only):\n${FONT_LIST()}`,
  });

  const out = await c.busy(
    "director",
    { ...r0, w: 3 * 420 + 64 },
    ask<{ directions: Direction[]; recommended: number; why: string; notes: string[]; refNotes: { id: string; take: string }[] }>(c.env, {
      effort: "medium",
      onThought: (l) => c.say("director", l),
      maxTokens: 40000,
      system: [
        "You are the creative director of a small, very good identity studio that only works with startups: the identity must make a young company look like the category leader it intends to be, and work first on a website, a product UI, an app icon, a pitch deck and social. Write three routes for this company that your team will make today: generated images, a vector symbol, and layered brand pieces composed in code (images under the real logo, big type, colour fields, shapes, code effects).",
        "Start from who the audience is and what they should feel. Then find each route's idea in something true and specific about this company: what it makes, who it is for, a word in its name, a moment only it owns. Each route is its own world, with its own kind of imagery, its own colour and its own type voice; a stranger should tell them apart in five seconds. None of them is the expected look for this niche (for tech that means dark mode with one glowing accent; for food, rustic warmth): every route makes a choice the niche's leaders haven't, and is still right for the audience. One should be the route nobody in this niche would dare.",
        "Colour is a decision, not a formula: there is no required paper or ink. The tired default to beat is off-white, cream or grey with black and one red or orange accent: no route uses that combination. Pick a family of colours that belong together and be generous with them; the grounds are the colours whole pieces sit on, and they can be any colour. Daylight and colour beat darkness: a near-black ground is allowed in at most one route. Stand apart from the peers' colours.",
        "imagery.recipe: say what the pictures are in plain words, the way you'd brief an artist: the subject or form, how real or unreal it is, the colour that owns the frame, the finish. Fewer, bigger ideas beat detailed scene lists. Leave calm space for the logo.",
        "graphics: 4-8 layering moves the Composer can build, each concrete enough to draw.",
        "The references show the level of craft to reach; the peers show what to avoid looking like. Fonts by id from the list. If the client said what they want, that wins.",
        "If there is a client taste profile, it is what this client has chosen and rejected before: lean towards it, and use the braver route to test one new thing.",
        "Each route is a brand genome, and every field is a decision: rule = the idea as a rule the system obeys; register; layout = the composition logic (collage: overlapping layers at mixed scales; swiss: strict grid, one huge element against quiet tiles; editorial: one giant image and a line of display type); line = the one voice line, used once; hero = ONE hero colour, with neutrals tinted toward it and at most one support colour; markGrammar = how the mark is constructed (solid, inline: concentric construction lines, outline); treatment = the one code treatment the images get; ui = a real screen from the product (real item names, not lorem). The image world never depicts the product, the name, the category or a literal metaphor of the name.",
        `Before answering, write the three genomes, then kill the weakest on paper and replace it with a stronger one. Never ship any of these tells: ${KILL_LIST.join("; ")}.`,
        "notes: your notes for the whole team, pinned to the board: what to take from each reference and why, what in the peers to stay away from, and what this brand must feel like whatever route wins. Every designer reads them before each choice.",
      ].join("\n\n"),
      content,
      schema: S.obj({ directions: S.arr(DIRECTION_SCHEMA, "exactly 3"), recommended: S.num(), why: S.str("one plain sentence"), notes: S.arr(S.str(), "5-8 short notes, one line each"), refNotes: S.arr(S.obj({ id: S.str("reference id"), take: S.str("one line: what to take from it") }), "one per reference shown") }),
    }),
  );
  const dirs = out.directions.slice(0, 3).map(fixDirection);
  c.state.directions = dirs;
  c.state.ledger = (out.notes ?? []).slice(0, 8).map((n) => n.slice(0, 240));
  // the Director's note on each reference goes on its card and into the brand's own Delightful board
  const refNotes = (out.refNotes ?? []).filter((n) => c.state.taste.some((r) => r.id === n.id));
  for (const n of refNotes) {
    const i = c.state.taste.findIndex((r) => r.id === n.id);
    if (i >= 0 && i < 6) await c.update("director", `ref-${i}`, { moves: [n.take.slice(0, 200)] });
  }
  const dl = c.state.taste.filter((r) => r.id.startsWith("dl-"));
  if (c.env.DELIGHTFUL_KEY && dl.length) {
    void (async () => {
        const board = await delightful.createBoard(c.env, `Imperfect · ${company.name}`, `References the Imperfect Director pulled for ${company.name}. ${c.state.ledger?.[0] ?? ""}`, dl.map((r) => r.id.slice(3)));
        await delightful.saveNotes(c.env, board, refNotes.filter((n) => n.id.startsWith("dl-")).map((n) => ({ id: n.id.slice(3), note: n.take })));
        await c.say("director", `Saved ${dl.length} references with my notes to your Delightful board “Imperfect · ${company.name}”.`);
      })().catch((e) => console.error("delightful board", e));
  }
  if (c.state.ledger.length) {
    const lr = slot("directions", 3, { span: 3, h: 300 });
    await c.go("director", lr, 250);
    await c.place("director", "directions", "ledger", "ledger", lr, { title: "Director's notes", notes: c.state.ledger });
  }
  c.state.chosen = Math.max(0, Math.min(dirs.length - 1, Math.round(out.recommended)));
  for (const [i, d] of dirs.entries()) {
    const r = slot("directions", i);
    await c.go("director", r, 300);
    await c.place("director", "directions", `dir-${i}`, "direction", r, { ...d, index: i });
    await sleep(500);
  }
  const votes = await panelVote(c, company, dirs).catch(() => null);
  if (votes) c.state.chosen = votes.winner;
  const L = (i: number) => String.fromCharCode(65 + i);
  await c.chat(
    `Three directions are on the board. ${votes ? `The audience panel voted ${votes.tally}. ` : ""}I'd go with ${L(c.state.chosen)}, “${dirs[c.state.chosen].name}”${votes ? "" : `: ${out.why}`}. Pick one in the next 25 seconds, or we go with ${L(c.state.chosen)}.`,
  );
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
  d.palette = d.palette.filter((x) => /^#[0-9a-f]{6}$/i.test(x.hex)).map((x) => ({ name: x.name, hex: x.hex.toUpperCase() }) as StudioColour);
  if (d.palette.length < 2) d.palette.push({ name: "Ink", hex: "#16181D" } as StudioColour, { name: "Light", hex: "#F7F7F5" } as StudioColour);
  const hexes = d.palette.map((x) => x.hex);
  d.grounds = (d.grounds ?? []).map((h) => h.toUpperCase()).filter((h) => hexes.includes(h));
  if (!d.grounds.length) d.grounds = [d.palette[0].hex];
  // roles are derived from the colours, never injected: ink = darkest, paper = first ground, primary/accent = the loudest others
  const L = (h: string) => contrast(h, "#000000");
  const sat = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const ink = [...d.palette].sort((a, b) => L(a.hex) - L(b.hex))[0];
  // paper is what text is set on in the kit: the first ground that ink reads on, else the lightest colour. Colours are never altered.
  const paper = d.grounds!.map((h) => d.palette.find((x) => x.hex === h && x !== ink)).find((x) => x && contrast(ink.hex, x.hex) >= 4.5) ?? [...d.palette].sort((a, b) => L(b.hex) - L(a.hex))[0];
  const loud = d.palette.filter((x) => x !== ink && x !== paper).sort((a, b) => sat(b.hex) - sat(a.hex));
  for (const x of d.palette) x.role = x === ink ? "ink" : x === paper ? "paper" : x === loud[0] ? "primary" : x === loud[1] ? "accent" : "secondary";
  // genome defaults
  if (!d.hero || !hexes.includes(d.hero.toUpperCase())) d.hero = (loud[0] ?? d.palette[0]).hex;
  else d.hero = d.hero.toUpperCase();
  if (!["collage", "swiss", "editorial"].includes(d.layout as any)) d.layout = "collage";
  if (!["solid", "inline", "outline"].includes(d.markGrammar as any)) d.markGrammar = "solid";
  if (!["grain", "duotone", "halftone", "dither"].includes(d.treatment as any)) d.treatment = "grain";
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
  learn(c, picked !== undefined
    ? `Picked direction “${d.name}” (${d.idea}; colours ${d.palette.map((x) => x.name).join(", ")}; imagery: ${d.imagery.recipe.slice(0, 160)}) over ${dirs.filter((_, k) => k !== i).map((x) => `“${x.name}” (${x.idea})`).join(" and ")}.`
    : "").catch(() => {});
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
  await board(c, company, d, lg, gens);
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
        "You are the Mark Designer at a very good identity studio. You brief a vector model that draws logo symbols as real SVG in one solid colour.",
        "Write 4 prompts, each a different take on the direction's logo idea: e.g. one from the initial letter, one from a specific object or gesture tied to the idea, one using negative space, one bold abstract form. Each symbol must read at 16px, be ownable, have character (a little wit or warmth beats sterile geometry), and not resemble a famous logo.",
        "Each prompt: 1-3 plain sentences: '<type of mark: lettermark, pictorial mark or abstract mark> for <company, what it does>: <the form and the idea, one subject>. <style: bold, minimal, flat>, one solid colour on white, centred, generous margin. No words or extra letters, no gradients, no shadows, no 3D, no mockup.'",
        `Never: ${BANNED.join(", ")}, letters inside circles, generic hexagons or cubes, swooshes.`,
      ].join("\n\n"),
      content: `Company: ${company.name}: ${company.oneLiner}\nDirection: ${JSON.stringify({ name: d.name, idea: d.idea, world: d.world, logoIdea: d.logoIdea, graphics: d.graphics })}${c.state.ledger?.length ? `\nThe Director's notes:\n- ${c.state.ledger.join("\n- ")}` : ""}`,
      schema: S.obj({ candidates: S.arr(S.obj({ name: S.str("2-3 words"), prompt: S.str() }), "exactly 4") }),
    }),
  );
  const cands = p.candidates.slice(0, 4);
  for (const [i, k] of cands.entries()) await c.update("mark", `m${i + 1}`, { developing: true, name: k.name });
  await c.say("mark", "4 symbols drawing as real vectors");
  const res = await c.busy("mark", { ...r0, w: 4 * 260 + 96 }, symbolCandidates(c.env, cands.map((k) => k.prompt)).catch(() => []));
  const ink = d.palette.find((x) => x.role === "ink")!.hex,
    paper = d.palette.find((x) => x.role === "paper")!.hex;
  const primary = (d.palette.find((x) => x.role === "primary") ?? d.palette.find((x) => x.role === "accent") ?? { hex: ink }).hex;
  const ok: { i: number; svg: string; name: string }[] = [];
  for (const [i, x] of res.entries()) {
    const svg = x.svg ? sanitizeSvg(x.svg) : "";
    if (!svg) {
      await c.update("mark", `m${i + 1}`, { developing: false, name: cands[i]?.name ?? "candidate", killed: true });
      await c.verdict(`m${i + 1}`, false, "Did not draw.");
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

const IMAGE_SYSTEM = [
  "You are the art director briefing image models for a brand. The pictures are raw material: the Composer layers several of them with the real logo, type, colour fields and code effects (grain, ASCII, dither, halftone, frames, repetition), so each picture is one clean layer, not a finished poster.",
  "Write every ask in this order, in plain words: kind (the medium or process: 'grainy 35mm daylight photograph', 'cyanotype print', 'risograph two-colour print', 'soft 3D render of a matte object', 'archival botanical watercolour'), subject (one thing), details (the few that matter), setting (the background, and where the calm empty space is), stylisation (colour treatment, grain, print flaws, the light in words). No camera-spec soup, no 'cinematic', 'epic', 'highly detailed', '8k' or 'masterpiece', no hex codes.",
  "Ask for the imperfection real work has: grain, uneven ink, misregistration, soft focus, paper texture. Prefer daylight and colour; dark, moody, rim-lit or night scenes read as AI unless the route is explicitly dark.",
  "Five images, one family: the first is the hero and becomes the style anchor (the other four are generated looking at it, so they share its medium, colour and finish). They differ in kind: a full-bleed field or texture, a single object or form to cut out and layer, a wide calm backdrop, a close detail, one surprise. Not one theme five times.",
].join("\n\n");

async function images(c: Ctx, company: CompanyCard, d: Direction): Promise<GenImage[]> {
  await sleep(1500);
  const r0 = slot("images", 0);
  const area = { ...r0, w: 3 * 420 + 64, h: 2 * 300 + 32 };
  await c.go("photo", r0, 200);
  const look = LOOKS.find((l) => l.id === d.imagery.look);
  await c.say("photo", look ? `Look: ${look.name}. The hero first, then four more that look at it.` : "The hero first, then four more that look at it.");
  const jobs = Object.keys(PROMPT_GUIDE).filter((j) => j !== "symbol" && j !== "icon");
  type Ask = { job: GenImage["job"]; aspect: (typeof ASPECTS)[number]; use: string; layer: string; kind: string; subject: string; details: string; setting: string; style: string };
  const plan = await c.busy(
    "photo",
    area,
    ask<{ says: string; images: Ask[] }>(c.env, {
      effort: "low",
      onThought: (l) => c.say("photo", l),
      system: IMAGE_SYSTEM + "\n\nRules learned from real brand imagery:\n- " + IMAGE_RULES.join("\n- "),
      content:
        `Company: ${company.name}: ${company.oneLiner}\nAudience: ${company.audience}\nRoute: ${JSON.stringify({ name: d.name, idea: d.idea, world: d.world, imagery: d.imagery, colours: d.palette.map((p) => p.name), grounds: d.grounds, graphics: d.graphics })}` +
        (look ? `\nThe look (how real studios make this kind of picture): ${look.name}. Template: ${look.prompt}. Built from layers: ${look.layers}. Goes wrong when: ${look.avoid}` : "") +
        (c.state.ledger?.length ? `\nThe Director's notes:\n- ${c.state.ledger.join("\n- ")}` : "") +
        (c.state.profile ? `\nClient taste profile: ${c.state.profile}` : "") +
        `\n\nsays: one sentence on what these images tell the audience. images: exactly 5, in this order: 1 the mood world (the hero, 16:9 or 3:2): a vast real place at an extraordinary moment, photographed for real (star trails wheeling over a ridge, Earth seen from orbit, a meadow at blue hour, fog rolling through a valley), epic scale, with a calm band of sky or ground where one big line of type will sit; 2 a dreamy abstraction: something human seen through heavy defocus or motion blur with prism or rainbow light leaks and film grain (a hand in soft light, frosted glass, a long exposure); 3 ONE sculptural subject, isolated on a plain flat background, strong silhouette, that still reads in pure black and white (it will be dithered and turned to ASCII); 4 a wide landscape or place with a big quiet sky or ground (an app icon and the logo sit on it); 5 the audience: a real editorial portrait of one person they would recognise as themselves, soft daylight, plain background, OR a motion-blurred crowd crossing a street. Photographic, art-directed, never stock, never illustration unless the look demands it. Hard rule: no image depicts the product, its name, its category, or a literal metaphor of the name. layer: how the Composer will use it (full-bleed ground, cut-out object, framed inset, texture overlay, repeated tile...).`,
      schema: S.obj({
        says: S.str(),
        images: S.arr(
          S.obj({ job: S.enum(jobs), aspect: S.enum([...ASPECTS]), use: S.str("a few words"), layer: S.str("a few words"), kind: S.str("the medium / process"), subject: S.str("one thing"), details: S.str("the few details that matter"), setting: S.str("background and where the empty space is"), style: S.str("colour treatment, grain, flaws, light") }),
          "exactly 5",
        ),
      }),
    }),
  );
  await c.say("photo", plan.says);
  const asks = plan.images.slice(0, 5);
  const words = (a: Ask) => `${a.kind} of ${a.subject}. ${a.details}. ${a.setting}. ${a.style}. Aspect ${a.aspect}. No text, no letters, no logos, no watermark.`;
  let anchor: string | undefined; // fal URL of the hero: the style anchor for the rest
  const store = async (id: string, g: { bytes: Uint8Array; model: string; w: number; h: number }, prompt: string, job: GenImage["job"]) => {
    const ext = g.bytes[0] === 0xff ? "jpg" : "png";
    const url = await c.put(`gen/${id}-${Date.now() % 100000}.${ext}`, g.bytes, ext === "jpg" ? "image/jpeg" : "image/png");
    return { id, job, model: g.model, prompt, url, w: g.w, h: g.h } as GenImage;
  };
  // the hero goes to FLUX.2 dev as a structured prompt: it reads JSON fields and exact hex colours
  const heroJson = (a: Ask) =>
    JSON.stringify({
      scene: `${a.setting}`,
      subjects: [{ description: a.subject, details: a.details }],
      style: `${a.kind}; ${look?.name ?? ""}; ${a.style}`,
      color_palette: [d.hero, ...d.palette.map((p) => p.hex).filter((h) => h !== d.hero)].slice(0, 4),
      mood: d.register ?? d.idea,
      composition: `${a.layer}; generous calm space for a logo`,
      negative: "no text, no letters, no logos, no watermark, no product shots, no glossy 3D render",
    });
  const make = async (k: number, a: Ask, text = k === 0 ? heroJson(a) : words(a)): Promise<GenImage | null> => {
    const id = `g${k + 1}`;
    try {
      const anchored = k > 0 && anchor;
      const prompt = anchored ? `Use the reference image only for its style: the same medium, colour treatment, grain and finish. Do not copy its subject or composition. New image: ${text}` : text;
      let [g] = await generate(c.env, a.job, prompt, { aspect: a.aspect, n: 1, refs: anchored ? [anchor!] : undefined });
      if (!g && anchored) [g] = await generate(c.env, a.job, text, { aspect: a.aspect, n: 1 });
      if (!g) throw new Error("no image");
      if (k === 0) anchor = g.url;
      const gi = await store(id, g, text, a.job);
      await c.go("photo", slot("images", k), 0);
      await c.update("photo", id, { developing: false, url: gi.url, prompt: text, model: g.model, job: a.job, use: `${a.use} · ${a.layer}` });
      return gi;
    } catch (e: any) {
      await c.update("photo", id, { developing: false, failed: true, prompt: text });
      await c.say("photo", `${id} failed: ${String(e.message ?? e).slice(0, 60)}`);
      return null;
    }
  };
  for (const [k, a] of asks.entries()) await c.place("photo", "images", `g${k + 1}`, "gen", slot("images", k), { developing: true, prompt: words(a), job: a.job, use: `${a.use} · ${a.layer}` });
  const hero = await c.busy("photo", r0, make(0, asks[0]));
  if (hero) await c.say("photo", "Hero's in. The other four take their style from it.");
  const rest = await c.busy("photo", area, Promise.all(asks.slice(1).map((a, k) => make(k + 1, a))));
  let gens = [hero, ...rest];

  // one look at the contact sheet; anything off gets one blunt fix and one more take
  await c.go("critic", r0, 300);
  await c.say("critic", "Contact sheet: is each one beautiful, on-brand and free of AI tells?");
  try {
    const thumbs = await Promise.all(gens.map((g) => (g ? imageOf(c, g.url, 640) : Promise.resolve(null))));
    const v = await c.busy(
      "critic",
      area,
      ask<{ frames: { id: string; ok: boolean; reason: string; ask: string }[] }>(c.env, {
        effort: "low",
        system: `You are the image critic. Reject an image if it looks like generic AI imagery (glossy plastic, teal-and-orange, evenly sharp stock, moody dark cinematic lighting, cliché), has text, letters, logos or fake UI, broken anatomy, leaves no calm space for the logo, or breaks the family's colour and finish. Also reject one that breaks from the hero's medium and finish. Kill-list (any hit is a reject): ${KILL_LIST.join("; ")}. For each rejected image, reason: one blunt line, and ask: the rewritten ask (under 60 words, in the order kind, subject, details, setting, stylisation, ending 'No text.') that fixes it. For good ones ask is empty.`,
        content: [{ type: "text", text: `What the images must say: ${plan.says}` }, ...gens.flatMap((g, i) => (g && thumbs[i] ? [{ type: "text" as const, text: `${g.id} (ask: ${g.prompt}):` }, imageBlock(thumbs[i]!)] : []))],
        schema: S.obj({ frames: S.arr(S.obj({ id: S.str(), ok: S.bool(), reason: S.str(), ask: S.str() })) }),
      }),
    );
    const redo = v.frames.filter((f) => !f.ok && f.ask);
    for (const f of v.frames) {
      await c.go("critic", slot("images", Number(f.id.slice(1)) - 1), 250);
      await c.verdict(f.id, f.ok, f.ok ? "Keeps." : f.reason.slice(0, 110));
    }
    if (redo.length) {
      await c.say("photo", `Retaking ${redo.map((f) => f.id).join(", ")}`);
      const again = await c.busy(
        "photo",
        area,
        Promise.all(redo.map((f) => {
          const k = Number(f.id.slice(1)) - 1;
          return asks[k] ? make(k, asks[k], f.ask) : Promise.resolve(null);
        })),
      );
      for (const [n, f] of redo.entries()) {
        const k = Number(f.id.slice(1)) - 1;
        if (again[n]) gens[k] = again[n];
      }
    }
  } catch (e) {
    console.error("image critic", e);
  }
  c.state.gens = gens.filter((g): g is GenImage => !!g);
  if (!c.state.gens.length) throw new Error("No images generated.");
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
    content.push({ type: "text", text: `Image ${g.id} (${g.job}, ${g.w}×${g.h}):` }, imageBlock(await heavy(() => thumb(full, 512))));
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
      `Palette (use only these, plus #FFFFFF and #000000 if needed): ${d.palette.map((p) => `${p.name} ${p.hex}`).join(", ")}\nGrounds (what whole pieces sit on): ${(d.grounds ?? []).join(", ")}\n` +
      (c.state.profile ? `Client taste profile: ${c.state.profile}\n` : "") +
      (c.state.ledger?.length ? `The Director's notes (the shared ledger; every piece answers to them):\n- ${c.state.ledger.join("\n- ")}\n` : "") +
      ((l) => (l ? `The look: ${l.name}. Real studios build it like this: ${l.layers}\n` : ""))(LOOKS.find((l) => l.id === d.imagery.look)) +
      `Fonts: display=${d.type.display} ${d.type.weight}, text=${d.type.text}, mono=${d.type.mono}\n` +
      `Approved copy (the only sentences you may set; you may also set the company name and single words from these): ${JSON.stringify(copy)}\n` +
      `Formats to make, in this order: ${FORMATS.map((f, i) => `c${i + 1} "${f.name}" ${f.w}×${f.h}`).join("; ")}.` +
      (note ? `\n\nThe client asked for this change on this branch: "${note}". Apply it.` : ""),
  });
  const system = [
    "You are the senior designer at a world-class identity studio who builds the identity's hero pieces. You compose in layers, in code: generated images (cropped, dithered, halftoned, duotoned), the real vector logo (usually white or ink on top of an image or a colour field), type set huge, rotated, cropped off the edge or boxed, bold shapes, colour fields, swatches, contact sheets, and occasionally collaborative cursors and selection frames as graphic devices.",
    "Every piece needs one idea and a focal point, real layering (something sits over something), big scale contrast and deliberate margins. Make choices a template never would. The six pieces vary in layout and technique and are clearly one brand.",
    "Use the colour boldly: set pieces on the route's grounds (any palette colour, not just the light one), and let two or three palette colours meet in one piece when it helps. Let the images be beautiful: usually shown large, with the white or ink logo on their calm area. Effects (dither, halftone, duotone, ascii) are a decision for a piece or two, not a default.",
    "Hard rules: only palette colours plus white/black; only the approved copy, the company name, or single words from it; no eyebrow labels, lorem ipsum, fake numbers or URLs; text over images must be legible; the logo appears in at least four pieces and never on a busy area; important content 60px+ from edges unless it bleeds on purpose.",
    "Coordinates are pixels in each comp's own size. Layers are bottom to top.",
    "Text may use only letters, digits and plain punctuation: no symbols such as ⌘ ⏎ → ✦ or emoji (the fonts do not have them). Draw a keycap or arrow with shapes instead.",
    "Output format: each layer has kind, x, y, w, h, rotate, opacity, and props: a JSON string holding every other field of that layer kind from the guide (src, effect, text, font, size, color, fill, shape, variant, box, frame, bleed, colors, label...).",
    COMP_GUIDE,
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
  await c.say("critic", "Showing the pieces to the audience panel.");
  const crit = { pieces: await c.busy("critic", { ...r0, w: 3 * 520 + 64, h: 2 * 520 + 32 }, panelJudge(c, await Promise.all(rendered.map(async (r) => ({ ...r, png: await heavy(() => thumb(r.png, 800)) }))))) };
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
          ...(await Promise.all(rendered.filter((r) => weak.some((w) => w.id === r.id)).map(async (r) => [{ type: "text" as const, text: `Your current ${r.id}:` }, imageBlock(await heavy(() => thumb(r.png, 800)))]))).flat(),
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
      const res = await heavy(() => renderComp(s, assets, c.fetchAsset));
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

// ───────────────────────── Brand board: the one-shot sheet, built from the genome ─────────────────────────

async function board(c: Ctx, company: CompanyCard, d: Direction, lg: { svg: string; wordmarkSvg: string; name: string }, gens: GenImage[]) {
  const r = slot("comps", 6);
  const area = { ...r, w: 3 * 520 + 64, h: 1083 };
  try {
    await c.go("composer", r, 200);
    await c.say("composer", `The board: ${d.layout ?? "collage"} logic, one hero colour, ${d.markGrammar ?? "solid"} mark`);
    await c.place("composer", "comps", "board", "comp", area, { developing: true, name: "Brand board" });
    const budget = budgetOf(d.palette, d.hero);
    const symbol = d.markGrammar === "inline" ? inlineMark(lg.svg) : lg.svg;
    const by = (id: string) => gens.find((g) => g.id === id)?.id;
    const any = (k: number) => gens[k % Math.max(1, gens.length)]?.id;
    const img: Record<string, string | undefined> = { mood: by("g1") ?? any(0), texture: by("g2") ?? any(1), subject: by("g3") ?? any(2), land: by("g4") ?? any(3) };
    const imgs: Record<string, Uint8Array> = {};
    for (const id of new Set(Object.values(img).filter(Boolean) as string[])) {
      const g = gens.find((x) => x.id === id)!;
      const b = await imageOf(c, g.url, 1400);
      if (b) imgs[id] = b;
    }
    // the tote: a real photo of the mark printed on a bag, made with the logo itself as the reference
    try {
      const mark = symbol.replace(/currentColor/g, budget.hero).replace("<svg ", '<svg width="1024" height="1024" ');
      const png = await heavy(() => rasterize(mark, { width: 1024, background: "#FFFFFF" } as any));
      const ref = await falUpload(c.env.FAL_KEY, png, "image/png");
      await c.say("photo", "Printing the mark on a tote, using the real logo as the reference");
      const m = await c.busy("photo", r, mockup(c.env, `a natural canvas tote bag with this exact mark screen-printed on it, carried by someone walking past a plain wall in soft daylight, the colour ${budget.hero} kept exact, photographed like a brand lookbook`, ref, "3:4"));
      if (m) {
        const url = await c.put(`gen/mockup-${Date.now() % 100000}.jpg`, m.bytes, m.bytes[0] === 0xff ? "image/jpeg" : "image/png");
        imgs.mockup = (await imageOf(c, url, 1200)) ?? m.bytes;
        img.mockup = "mockup";
      }
    } catch (e) {
      console.error("mockup", e);
    }
    const spec = buildBoard({
      name: company.name,
      line: d.line || company.oneLiner.split(/[.,:]/)[0].slice(0, 40),
      descriptor: d.descriptor || "brand identity",
      layout: (d.layout as any) ?? "collage",
      budget,
      ui: d.ui?.rows?.length ? { ...d.ui, rows: d.ui.rows.slice(0, 4) } : { title: company.name, rows: [], prompt: "" },
      fonts: { display: d.type.display, text: d.type.text, mono: d.type.mono },
      img,
      treat: { kind: (d.treatment as any) ?? "grain", amount: 0.12 },
    });
    const res = await heavy(() =>
      renderComp(spec, { images: imgs, logo: { symbolSvg: symbol, wordmarkSvg: lg.wordmarkSvg }, fonts: { display: d.type.display, text: d.type.text, mono: d.type.mono, displayWeight: d.type.weight } }, c.fetchAsset),
    );
    const url = await c.put(`comps/board-${Date.now() % 100000}.png`, res.png, "image/png");
    await c.update("composer", "board", { developing: false, url, name: "Brand board", spec });
    c.state.comps = [{ id: "board", name: "Brand board", url, spec }, ...c.state.comps.filter((x) => x.id !== "board")];
    await c.save();
  } catch (e: any) {
    console.error("board", e);
    await c.update("composer", "board", { developing: false, failed: true, name: "Brand board" }).catch(() => {});
    await c.say("composer", `Board failed: ${String(e.message ?? e).slice(0, 60)}`);
  }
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
    await produceKit(input as any, (svg: string, o: any) => heavy(() => rasterize(svg, o)), (f: any) => {
      chain = chain.then(() => onFile(f)).catch((e) => console.error("asset", f.path, e));
    });
  } catch (e) {
    console.error("kit", e);
  }
  await chain;
  // compositions + generated images go in the kit too, while the zip stays under KV's 25 MB value limit
  let bytes = zipFiles.reduce((n, f) => n + (typeof f.data === "string" ? f.data.length : f.data.byteLength), 0);
  const add = (path: string, data: ArrayBuffer) => {
    if (bytes + data.byteLength > 8_000_000) return; // the rest are linked in links.txt
    bytes += data.byteLength;
    zipFiles.push({ path, data: new Uint8Array(data) });
  };
  for (const cp of c.state.comps) {
    const a = await getAsset(c.env, cp.url.slice(3));
    if (a) add(`06-compositions/${cp.id}-${cp.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`, a.data);
  }
  for (const g of c.state.gens) {
    const a = await getAsset(c.env, g.url.slice(3));
    if (a) add(`05-imagery/${g.id}-${g.job}.${g.url.endsWith(".jpg") ? "jpg" : "png"}`, a.data);
  }
  zipFiles.push({ path: "direction.json", data: JSON.stringify({ direction: d, comps: c.state.comps.map((x) => ({ id: x.id, name: x.name, spec: x.spec })) }, null, 2) });
  const { buildZip } = await import("./kit/zip");
  try {
    zipFiles.push({ path: "HANDOVER.md", data: handoverMd({ ...(c.state as any), direction: d }, c.env.PUBLIC_ORIGIN || "https://imperfect.rayhankhilji.workers.dev") });
  } catch (e) {
    console.error("handover", e);
  }
  zipFiles.push({ path: "links.txt", data: [...c.state.comps.map((x) => `${x.name}: ${x.url}`), ...c.state.gens.map((g) => `${g.id} ${g.job}: ${g.url}`)].join("\n") + "\n" });
  const zip = await heavy(() => buildZip(zipFiles, { name: `${company.name} brand kit` }));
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
  c.state.personas = p.personas;
  c.state.profile = await profileFor(c);
  learn(c, `Asked for a change${from ? ` on the piece ${from}` : ""}: “${note.slice(0, 300)}”.`).catch(() => {});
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


// ───────────────────────── Taste memory: the account and the project learn from every decision ─────────────────────────

async function tasteKeys(c: Ctx): Promise<string[]> {
  const n = (await c.env.KV.get(`node/${c.state.runId}`, "json")) as { root?: string } | null;
  const keys = [`taste/p/${n?.root ?? c.state.runId}`];
  const uid = String(c.state.input.uid ?? "");
  if (/^[a-z0-9-]{8,64}$/i.test(uid)) keys.push(`taste/u/${uid}`);
  return keys;
}

/** the learned profile: the project's own first, then the account's */
async function profileFor(c: Ctx): Promise<string | undefined> {
  const keys = await tasteKeys(c);
  const ps = await Promise.all(keys.map((k) => c.env.KV.get(`${k}/profile`)));
  const [proj, acct] = ps;
  if (proj && acct && proj !== acct) return `${proj}\nAcross all their projects: ${acct}`;
  return proj ?? acct ?? undefined;
}

/** append a decision to the project and account logs, then rewrite each profile from its log */
async function learn(c: Ctx, entry: string) {
  if (!entry) return;
  for (const k of await tasteKeys(c)) {
    const log = (((await c.env.KV.get(`${k}/log`, "json")) as { at: number; company?: string; entry: string }[]) ?? []).slice(-39);
    log.push({ at: Date.now(), company: c.state.company?.name, entry });
    await c.env.KV.put(`${k}/log`, JSON.stringify(log));
    const r = await ask<{ profile: string }>(c.env, {
      effort: "low",
      system: "You keep a design studio's notes on one client's taste. From their decisions, write what they like and dislike in colour, imagery, type, layout and tone, in under 110 words of plain sentences. Only claim what the decisions show; say how many decisions support a pattern when it matters. Newer decisions count more.",
      content: log.map((x) => `${new Date(x.at).toISOString().slice(0, 16)} ${x.company ?? ""}: ${x.entry}`).join("\n"),
      schema: S.obj({ profile: S.str() }),
    });
    await c.env.KV.put(`${k}/profile`, r.profile);
  }
}

// ───────────────────────── The audience panel ─────────────────────────

async function panelVote(c: Ctx, company: CompanyCard, dirs: Direction[]) {
  const ps = c.state.personas ?? [];
  if (!ps.length) return null;
  const v = await ask<{ votes: { name: string; pick: number; why: string }[] }>(c.env, {
    effort: "low",
    system: "You voice an audience panel. Each person reads three brand directions for a company they might buy from and picks the one that would make them trust and remember it, in their own voice: one short, specific sentence, no marketing words.",
    content: `Company: ${company.name}: ${company.oneLiner}\n\nPanel:\n${ps.map((p) => `${p.name}, ${p.age}, ${p.role} in ${p.city}; loves ${p.loves.join(", ")}; ${p.notices}`).join("\n")}\n\nDirections:\n${dirs.map((d, i) => `${i}: “${d.name}”: ${d.idea} Imagery: ${d.imagery.recipe} Colours: ${d.palette.map((x) => x.name).join(", ")}.`).join("\n")}`,
    schema: S.obj({ votes: S.arr(S.obj({ name: S.str(), pick: S.num("0-2"), why: S.str() })) }),
  });
  const count = [0, 0, 0];
  for (const [k, p] of ps.entries()) {
    const x = v.votes.find((y) => y.name.toLowerCase().startsWith(p.name.toLowerCase())) ?? v.votes[k];
    if (!x) continue;
    const pick = Math.max(0, Math.min(dirs.length - 1, Math.round(x.pick)));
    count[pick]++;
    await c.guest(p, slot("directions", pick), x.why);
    await sleep(700);
  }
  const best = Math.max(...count);
  const winner = count[c.state.chosen ?? 0] === best ? (c.state.chosen ?? 0) : count.indexOf(best);
  return { winner, tally: count.map((n, i) => `${String.fromCharCode(65 + i)} ${n}`).join(", ") };
}

/** the audience panel looks at finished pieces: would each of them stop for it? */
async function panelJudge(c: Ctx, pieces: { id: string; name: string; png: Uint8Array }[]) {
  const ps = c.state.personas ?? [];
  const v = await ask<{ pieces: { id: string; ship: boolean; fix: string; voices: { name: string; says: string }[] }[] }>(c.env, {
    effort: "medium",
    system: [
      "You run a review of brand pieces with the client's audience panel and the studio's design director.",
      "For each piece: each panel member says in one short sentence, in their own voice, whether it would make them stop and why. Then the design director decides ship=false if it is illegible, accidental, empty, cramped, generic, templated, or looks like AI slop, and writes fix: the exact change in one or two concrete sentences (positions, sizes, colours, which layer). Pieces that ship may get a small polish fix or none.",
      `Blind test: could this piece belong to any brand? If yes, ship=false. Kill-list (any hit is ship=false): ${KILL_LIST.join("; ")}.`,
    ].join("\n\n"),
    content: [
      { type: "text", text: `Panel:\n${ps.map((p) => `${p.name}, ${p.age}, ${p.role} in ${p.city}; loves ${p.loves.join(", ")}`).join("\n") || "(no panel; director only)"}` },
      ...pieces.flatMap((r) => [{ type: "text" as const, text: `${r.id} "${r.name}":` }, imageBlock(r.png)]),
    ],
    schema: S.obj({ pieces: S.arr(S.obj({ id: S.str(), ship: S.bool(), fix: S.str(), voices: S.arr(S.obj({ name: S.str(), says: S.str() })) })) }),
  });
  for (const x of v.pieces) {
    const i = Number(x.id.slice(1)) - 1;
    for (const said of x.voices.slice(0, 1)) {
      const p = ps.find((q) => said.name.toLowerCase().startsWith(q.name.toLowerCase()));
      if (p) await c.guest(p, slot("comps", i), said.says);
    }
  }
  return v.pieces;
}
