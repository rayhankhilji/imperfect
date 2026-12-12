import type { AgentId, Card, RunEvent, ZoneId } from "../shared/types";
import { at, slot } from "../shared/layout";

// A scripted run in the real event format, using the v2 card kinds.
// Powers /demo and the landing preview; no backend needed. All imagery is generated SVG.

const url = (svg: string) => "data:image/svg+xml;utf8," + encodeURIComponent(svg);
const NOISE = `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .2 0"/></filter>`;

const P = { clay: "#C4562B", bone: "#F1EBDD", ink: "#1B1A17", moss: "#6E7B4F", sky: "#9DB7C4", butter: "#E8C768", rose: "#D98E7C" };

/** a fake website screenshot */
function shot(bg: string, fg: string, accent: string, head: string, variant = 0) {
  const blocks = variant === 1
    ? `<rect x="40" y="190" width="150" height="110" rx="6" fill="${fg}" opacity=".08"/><rect x="205" y="190" width="150" height="110" rx="6" fill="${fg}" opacity=".08"/><rect x="370" y="190" width="150" height="110" rx="6" fill="${accent}" opacity=".9"/>`
    : `<circle cx="470" cy="210" r="86" fill="${accent}"/><rect x="40" y="250" width="260" height="10" rx="5" fill="${fg}" opacity=".25"/><rect x="40" y="272" width="200" height="10" rx="5" fill="${fg}" opacity=".18"/>`;
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 360"><rect width="560" height="360" fill="${bg}"/><rect x="40" y="26" width="46" height="10" rx="5" fill="${fg}"/><g fill="${fg}" opacity=".35"><rect x="340" y="26" width="38" height="8" rx="4"/><rect x="392" y="26" width="38" height="8" rx="4"/><rect x="444" y="26" width="38" height="8" rx="4"/></g><rect x="492" y="20" width="30" height="20" rx="10" fill="${accent}"/><text x="40" y="150" font-family="Helvetica,Arial" font-weight="700" font-size="42" letter-spacing="-1.5" fill="${fg}">${head}</text>${blocks}</svg>`);
}

function scene(kind: number, a: string, b: string, c: string, w = 420, h = 300) {
  const shapes = [
    `<circle cx="${w * 0.68}" cy="${h * 0.38}" r="${h * 0.22}" fill="${c}"/><path d="M0 ${h * 0.7} Q ${w * 0.3} ${h * 0.5} ${w * 0.6} ${h * 0.72} T ${w} ${h * 0.64} V${h} H0Z" fill="${b}"/>`,
    `<rect x="${w * 0.18}" y="${h * 0.22}" width="${w * 0.3}" height="${h * 0.56}" rx="${w * 0.15}" fill="${b}"/><rect x="${w * 0.52}" y="${h * 0.4}" width="${w * 0.3}" height="${h * 0.38}" rx="8" fill="${c}"/>`,
    `<path d="M0 ${h} L${w * 0.35} ${h * 0.35} L${w * 0.6} ${h * 0.75} L${w * 0.8} ${h * 0.5} L${w} ${h} Z" fill="${b}"/><circle cx="${w * 0.25}" cy="${h * 0.22}" r="${h * 0.09}" fill="${c}"/>`,
    `<g fill="${b}"><circle cx="${w * 0.3}" cy="${h * 0.5}" r="${h * 0.28}"/><circle cx="${w * 0.52}" cy="${h * 0.5}" r="${h * 0.28}" opacity=".7"/><circle cx="${w * 0.74}" cy="${h * 0.5}" r="${h * 0.28}" fill="${c}" opacity=".9"/></g>`,
    `<ellipse cx="${w * 0.5}" cy="${h * 0.62}" rx="${w * 0.26}" ry="${h * 0.12}" fill="${b}"/><path d="M${w * 0.3} ${h * 0.62} V${h * 0.3} Q${w * 0.5} ${h * 0.2} ${w * 0.7} ${h * 0.3} V${h * 0.62}Z" fill="${c}"/>`,
  ];
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}" stop-opacity=".4"/></linearGradient>${NOISE}</defs><rect width="${w}" height="${h}" fill="url(#g)"/>${shapes[kind % shapes.length]}<rect width="${w}" height="${h}" filter="url(#n)"/></svg>`);
}

const SYMS = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><path d="M40 200 V110 A80 80 0 0 1 200 110 V200 Z" fill="currentColor"/><path d="M80 200 V120 A40 40 0 0 1 160 120 V200Z" fill="#F1EBDD"/></svg>`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="currentColor"><rect x="48" y="48" width="144" height="144" rx="72"/><rect x="48" y="120" width="144" height="72" fill="#F1EBDD" opacity=".0"/><circle cx="120" cy="120" r="30" fill="#F1EBDD"/></svg>`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="currentColor"><path d="M120 28 L212 120 L120 212 L28 120Z"/><path d="M120 76 L164 120 L120 164 L76 120Z" fill="#F1EBDD"/></svg>`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="currentColor"><rect x="36" y="36" width="78" height="168"/><path d="M126 204 V36 A84 84 0 0 1 126 204Z"/></svg>`,
];

function comp(i: number) {
  const defs: { bg: string; fg: string; a: string; b: string; word: string }[] = [
    { bg: P.clay, fg: P.bone, a: P.butter, b: P.ink, word: "kiln" },
    { bg: P.bone, fg: P.ink, a: P.clay, b: P.moss, word: "fired\nslow." },
    { bg: P.ink, fg: P.bone, a: P.butter, b: P.clay, word: "Kiln\nClub" },
    { bg: P.sky, fg: P.ink, a: P.bone, b: P.clay, word: "new\nglaze" },
    { bg: P.moss, fg: P.bone, a: P.butter, b: P.ink, word: "kiln" },
    { bg: P.butter, fg: P.ink, a: P.clay, b: P.bone, word: "made\nby hand" },
  ];
  const d = defs[i % defs.length];
  const lines = d.word.split("\n");
  const txt = lines.map((l, k) => `<text x="40" y="${400 + k * 92 - (lines.length - 1) * 46}" font-family="Helvetica,Arial" font-weight="700" font-size="${lines.length > 1 ? 92 : 150}" letter-spacing="-5" fill="${d.fg}">${l}</text>`).join("");
  const art = [
    `<circle cx="380" cy="150" r="96" fill="${d.a}"/><path d="M290 150 a90 90 0 0 0 180 0" fill="${d.b}"/>`,
    `<rect x="300" y="60" width="170" height="250" rx="85" fill="${d.a}"/><circle cx="385" cy="150" r="40" fill="${d.b}"/>`,
    `<path d="M300 300 L385 80 L470 300Z" fill="${d.a}"/><circle cx="385" cy="220" r="34" fill="${d.b}"/>`,
    `<g fill="${d.a}"><circle cx="330" cy="140" r="60"/><circle cx="410" cy="140" r="60" fill="${d.b}"/></g><rect x="290" y="230" width="180" height="30" rx="15" fill="${d.a}"/>`,
    `<path d="M300 300 V120 A85 85 0 0 1 470 120 V300Z" fill="${d.a}"/><path d="M340 300 V130 A45 45 0 0 1 430 130 V300Z" fill="${d.b}"/>`,
    `<g fill="${d.a}"><rect x="290" y="70" width="80" height="240" rx="40"/><rect x="390" y="130" width="80" height="180" rx="40" fill="${d.b}"/></g>`,
  ][i % 6];
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520"><defs>${NOISE}</defs><rect width="520" height="520" fill="${d.bg}"/>${art}${txt}<rect x="40" y="470" width="160" height="8" rx="4" fill="${d.fg}" opacity=".35"/><rect width="520" height="520" filter="url(#n)"/></svg>`);
}

const mkLogo = (svg: string) => svg;

export function fakeScript(): RunEvent[] {
  const ev: RunEvent[] = [];
  let t = 0;
  const push = (dt: number, e: any) => {
    t += dt;
    ev.push({ ...e, t });
  };
  const move = (dt: number, agent: AgentId, r: { x: number; y: number; w?: number; h?: number }, fx = 0.55, fy = 0.45) =>
    push(dt, { type: "move", agent, x: r.x + (r.w ?? 0) * fx, y: r.y + (r.h ?? 0) * fy });
  const think = (dt: number, agent: AgentId, text: string) => push(dt, { type: "think", agent, text });
  const place = (dt: number, agent: AgentId, zone: ZoneId, id: string, kind: Card["kind"], r: any, data: any) =>
    push(dt, { type: "place", agent, card: { id, kind, zone, ...r, data } });
  const upd = (dt: number, agent: AgentId, id: string, data: any) => push(dt, { type: "update", agent, id, patch: { data } });
  const stage = (dt: number, s: string, pct: number) => push(dt, { type: "stage", stage: s, pct });
  const chat = (dt: number, from: "user" | "director", text: string) => push(dt, { type: "chat", from, text });

  push(0, { type: "run", status: "started", input: { link: "kilnclub.co", links: ["kilnclub.co", "instagram.com/kilnclub"], mode: "fresh", brief: "Warm, handmade, a little irreverent. Ceramics by subscription." } });
  chat(0.2, "user", "Kiln Club: ceramics by subscription. Warm, handmade, a little irreverent. Not another beige wellness brand.");
  chat(0.8, "director", "Got it. I will read the site and two peers, then bring you three directions. Say the word if you want to steer.");
  stage(0.3, "Research", 4);

  // research
  const shots: [string, string, string, string, string, string, number][] = [
    ["kilnclub.co", "#F4EFE6", "#1B1A17", "#C4562B", "Pots, on repeat.", "Your site", 0],
    ["Peer · Fable & Clay", "#E6EDE4", "#223024", "#6E7B4F", "Slow ceramics.", "fableclay.com", 1],
    ["Peer · Atelier Nine", "#1C1C1C", "#EDEDED", "#E8C768", "Objects for life.", "ateliernine.com", 0],
  ];
  shots.forEach(([title, bg, fg, ac, head, src, v], i) => {
    const r = slot("research", i);
    move(0.4, "researcher", r);
    if (i === 0) think(0.2, "researcher", "Screenshotting kilnclub.co and two peers");
    place(0.7, "researcher", "research", `s${i}`, "shot", r, { url: shot(bg, fg, ac, head, v), title, src });
  });
  const co = slot("research", 3, { span: 2, h: 260 });
  move(0.4, "researcher", co);
  think(0.3, "researcher", "Peers own sage green and beige. Staying out of both.");
  place(1.0, "researcher", "research", "company", "company", co, {
    name: "Kiln Club",
    oneLiner: "Hand-thrown ceramics that arrive every month.",
    audience: "Design-minded people who cook at home",
    tone: ["warm", "playful", "tactile"],
    competitors: [
      { name: "Fable & Clay", colours: ["#6E7B4F", "#E6EDE4"] },
      { name: "Atelier Nine", colours: ["#E8C768"] },
    ],
  });

  // directions
  stage(0.6, "Directions", 18);
  const dirs = [
    { name: "Fired Slow", idea: "Kiln heat as a colour system: everything glows a little at the edges.", world: "Terracotta, raking afternoon light, soot on white glaze, a workshop at dusk.", pal: [P.ink, P.bone, P.clay, P.butter, P.rose], font: "Fraunces", feel: "soft serif, ink-trap" },
    { name: "Studio Pop", idea: "A potter's shelf as a poster: flat shapes, loud pairings, honest imperfection.", world: "Cut-paper shapes, glaze samples, a flea-market table in full sun.", pal: [P.ink, P.bone, P.sky, P.butter, P.clay, P.moss], font: "Bricolage Grotesque", feel: "wide grotesque, tight" },
    { name: "Wheel & Line", idea: "Throwing lines on a wheel become the grid: calm, rhythmic, precise.", world: "Bone paper, hairline rules, one terracotta stroke, quiet museum labels.", pal: [P.ink, P.bone, P.clay], font: "Inter Tight", feel: "neutral grotesque, mono labels" },
  ];
  dirs.forEach((d, i) => {
    const r = slot("directions", i);
    move(0.5, "director", r, 0.5, 0.25);
    if (i === 0) think(0.2, "director", "Three directions, each with a different idea of warmth.");
    place(0.9, "director", "directions", `d${i}`, "direction", r, {
      index: i,
      name: d.name,
      idea: d.idea,
      world: d.world,
      palette: d.pal.map((hex, k) => ({ name: ["Ink", "Bone", "Clay", "Butter", "Rose", "Moss"][k] ?? "Tone", hex, role: k === 0 ? "ink" : k === 1 ? "paper" : k === 2 ? "primary" : "accent" })),
      type: { display: d.font, text: "Inter Tight", mono: "JetBrains Mono", weight: 600, feel: d.feel },
      imagery: { kind: "material", recipe: "35mm, raking light, matte glaze" },
      graphics: ["Flat arch and circle shapes", "Hard offset shadows", "Dither on photos", "Oversized cropped type"],
      logoIdea: ["A kiln arch with a bright core", "A wheel seen from above", "Two shapes sharing a profile"][i],
      never: ["sage green", "beige minimalism"],
      refs: [],
    });
  });
  chat(0.6, "director", "Pick a direction to continue. I will choose if you stay quiet.");
  stage(1.2, "Waiting for your pick", 26);
  push(2.5, { type: "chat", from: "user", text: "Studio Pop." });
  upd(0.3, "director", "d1", { chosen: true });
  chat(0.4, "director", "Studio Pop it is. Marks, type and colour next.");

  // marks
  stage(0.4, "Logo", 38);
  const lg = [0, 1, 2, 3].map((i) => ({ id: `l${i}`, name: ["Arch", "Disc", "Diamond", "Half moon"][i], svg: mkLogo(SYMS[i]) }));
  lg.forEach((l, i) => {
    const r = slot("marks", i);
    move(0.3, "mark", r);
    if (i === 0) think(0.2, "mark", "Four candidates. Arch first: it is the kiln and the cup.");
    place(0.5, "mark", "marks", l.id, "logo", r, { name: l.name, developing: true });
  });
  lg.forEach((l, i) => {
    move(0.2, "mark", slot("marks", i));
    upd(1.2, "mark", l.id, { svg: l.svg, developing: false });
  });
  const vd: [string, boolean, string][] = [
    ["l1", false, "A circle with a dot. Reads as a camera lens at 16px."],
    ["l2", false, "Too close to a rhombus bank mark."],
    ["l0", true, "The arch holds at 16px and says kiln and cup at once."],
  ];
  vd.forEach(([id, ok, reason]) => {
    const i = lg.findIndex((l) => l.id === id);
    move(0.4, "critic", slot("marks", i));
    think(0.5, "critic", ok ? "Checking at 16px, one colour, clichés." : "Rendering at 16px.");
    push(0.8, { type: "verdict", agent: "critic", card: id, ok, reason });
  });

  // type + colour
  stage(0.6, "Type and colour", 52);
  const ty = slot("type", 0);
  move(0.3, "type", ty);
  think(0.3, "type", "Bricolage Grotesque 700 for the wordmark, Inter Tight for text.");
  place(1.0, "type", "type", "type", "type", ty, { display: "Bricolage Grotesque", text: "Inter Tight", mono: "JetBrains Mono", wordmarkText: "kiln", weight: 700, tracking: -0.03, rationale: "Wide and a little wonky, like a hand-thrown rim." });
  const pc = slot("colour", 0);
  move(0.3, "colour", pc);
  think(0.3, "colour", "Six colours: ink, bone, clay as the lead, then sky, butter and moss.");
  place(1.0, "colour", "colour", "palette", "palette", pc, {
    colours: [P.ink, P.bone, P.clay, P.sky, P.butter, P.moss].map((hex, i) => ({ hex, name: ["Soot", "Bone", "Clay", "Glaze blue", "Butter", "Moss"][i], role: ["ink", "paper", "primary", "secondary", "accent", "support"][i] })),
    rationale: "Clay leads. Sky and butter are the playful pair; moss is held back as support.",
  });

  // images
  stage(0.6, "Image studio", 64);
  const gens = [scene(0, "#F2D6B8", "#C4562B", "#E8C768"), scene(1, "#DCE6EA", "#6E7B4F", "#C4562B"), scene(2, "#E9C9B5", "#1B1A17", "#E8C768"), scene(3, "#F1EBDD", "#C4562B", "#9DB7C4"), scene(4, "#9DB7C4", "#F1EBDD", "#C4562B"), scene(1, "#E8C768", "#1B1A17", "#F1EBDD")];
  const prompts = ["Terracotta bowl on bone linen, raking light", "Glazed mugs, flat afternoon sun, moss backdrop", "Kiln glow in a dark workshop, soot hands", "Three cups, butter and sky glaze", "Vase on blue paper, hard shadow", "Shelf of pots, flat colour"];
  gens.forEach((g, i) => {
    const r = slot("images", i);
    move(0.3, "photo", r);
    if (i === 0) think(0.2, "photo", "Six images on fal in parallel. Flat light, matte glaze.");
    place(0.4, "photo", "images", `g${i}`, "gen", r, { url: g, prompt: prompts[i], model: "fal-ai/flux-pro", job: ["hero", "lifestyle", "abstract", "product", "landscape", "texture"][i], developing: true });
  });
  gens.forEach((_, i) => {
    if (i < 3) move(0.4, "photo", slot("images", i));
    upd(i === 0 ? 1.6 : 0.5, "photo", `g${i}`, { developing: false });
  });

  // comps
  stage(0.6, "Compositions", 78);
  for (let i = 0; i < 6; i++) {
    const r = slot("comps", i);
    move(0.4, "composer", r);
    if (i === 0) think(0.2, "composer", "Layering shapes, type and the arch mark. Flat colour, big crop.");
    if (i === 3) think(0.2, "composer", "Trying a darker variant for the club poster.");
    place(0.5, "composer", "comps", `c${i}`, "comp", r, { name: ["Hero lockup", "Poster", "Club card", "Glaze drop", "Social square", "Shelf"][i], experiment: i + 1, developing: true });
    upd(1.3, "composer", `c${i}`, { url: comp(i), developing: false });
  }
  think(0.3, "composer", "Rendering the two strongest as a kit.");

  // kit
  stage(0.5, "Producing kit", 92);
  const names = ["symbol.svg", "wordmark.svg", "lockup.svg", "favicon.svg", "app-icon.png", "og.png", "social-x.png", "slides.png"];
  names.forEach((name, i) => {
    const r = slot("kit", i);
    push(0.12, { type: "move", agent: "producer", x: r.x + r.w / 2, y: r.y + r.h / 2 });
    place(0.25, "producer", "kit", `k${i}`, "asset", r, { name, svg: name.includes("symbol") || name.includes("favicon") || name.includes("icon") ? SYMS[0] : undefined, bg: i % 3 === 0 ? P.clay : i % 3 === 1 ? P.bone : P.ink });
  });
  const kd = at("kit", 0, 2 * 232, 4 * 260 + 3 * 32, 120);
  place(0.4, "producer", "kit", "kit-done", "note", kd, { text: "brand-kit.zip · 48 files", action: "download" });
  stage(0.3, "Done", 100);
  chat(0.3, "director", "The kit is ready. Fork any composition to explore a change.");
  push(0.2, { type: "run", status: "done" });
  return ev;
}

export const FAKE_TREE = [
  { runId: "demo", name: "Kiln Club", status: "done" },
  { runId: "demo-b", parent: "demo", note: "Warmer, more butter", name: "Kiln Club · warmer", status: "done" },
  { runId: "demo-c", parent: "demo", note: "Try a serif wordmark", name: "Kiln Club · serif", status: "running" },
];
