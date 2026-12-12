import type { AgentId, Card, RunEvent, ZoneId } from "../shared/types";
import { at, slot } from "../shared/layout";

// A scripted run in the real event format. Used to design the canvas and as an offline fallback.

const photo = (a: string, b: string, c: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".65" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/></filter></defs><rect width="400" height="260" fill="url(#g)"/><rect width="400" height="260" filter="url(#n)"/></svg>`,
  );

const ISO_GRID = (() => {
  let s = "";
  for (let i = -240; i <= 480; i += 20) {
    s += `<line x1="${i}" y1="0" x2="${i + 138.56}" y2="240"/>`;
    s += `<line x1="${i}" y1="0" x2="${i - 138.56}" y2="240"/>`;
  }
  for (let x = 0; x <= 240; x += 20) s += `<line x1="${x}" y1="0" x2="${x}" y2="240"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><g stroke="currentColor" stroke-width=".5">${s}</g></svg>`;
})();

const SQ_GRID = (() => {
  let s = "";
  for (let x = 0; x <= 240; x += 20) s += `<line x1="${x}" y1="0" x2="${x}" y2="240"/><line x1="0" y1="${x}" x2="240" y2="${x}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><g stroke="currentColor" stroke-width=".5">${s}<circle cx="120" cy="120" r="80" fill="none"/><circle cx="120" cy="120" r="40" fill="none"/></g></svg>`;
})();

const hex = (r: number) => {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    pts.push(`${(120 + r * Math.cos(a)).toFixed(2)},${(120 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
};

const M1 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="10" stroke-linejoin="round"><polygon points="${hex(92)}"/><polygon points="${hex(64)}"/><polygon points="${hex(36)}"/><line x1="120" y1="28" x2="120" y2="120"/></svg>`;
const M2 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="24"><path d="M 120 36 A 84 84 0 1 1 47.25 78" stroke-linecap="butt"/><rect x="36" y="36" width="36" height="36" fill="currentColor" stroke="none"/></svg>`;
const M3 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="currentColor"><rect x="40" y="40" width="72" height="72"/><rect x="128" y="40" width="72" height="72" rx="36"/><rect x="40" y="128" width="72" height="72" rx="36"/><rect x="128" y="128" width="72" height="72"/></svg>`;

export function fakeScript(): RunEvent[] {
  const ev: RunEvent[] = [];
  let t = 0;
  const push = (dt: number, e: any) => {
    t += dt;
    ev.push({ ...e, t });
  };
  const move = (dt: number, agent: AgentId, r: { x: number; y: number; w?: number; h?: number }) =>
    push(dt, { type: "move", agent, x: r.x + (r.w ?? 0) * 0.55, y: r.y + (r.h ?? 0) * 0.45 });
  const think = (dt: number, agent: AgentId, text: string) => push(dt, { type: "think", agent, text });
  const place = (dt: number, agent: AgentId, zone: ZoneId, id: string, kind: Card["kind"], r: any, data: any) =>
    push(dt, { type: "place", agent, card: { id, kind, zone, ...r, data } });
  const stage = (dt: number, s: string, pct: number) => push(dt, { type: "stage", stage: s, pct });

  push(0, { type: "run", status: "started", input: { link: "github.com/acme/tern", mode: "fresh", board: "tern refs" } });
  stage(0.1, "Researching", 4);
  const c0 = slot("brief", 0, { h: 300 });
  move(0.3, "researcher", c0);
  think(0.4, "researcher", "Reading README, package.json and tailwind.config");
  think(1.6, "researcher", "Competitors: two blues and a purple. Avoiding all three.");
  place(1.0, "researcher", "brief", "company", "company", c0, {
    name: "tern",
    oneLiner: "A small, fast job queue for Postgres.",
    audience: "Backend engineers who already run Postgres",
    tone: ["exact", "calm", "small"],
    competitors: [
      { name: "BullMQ", colours: ["#D94C3D"] },
      { name: "Inngest", colours: ["#5B4EE8"] },
      { name: "Temporal", colours: ["#1A2BFF"] },
    ],
  });

  stage(0.4, "Reading the board", 14);
  move(0.2, "director", slot("refs", 0));
  think(0.3, "director", "Board “tern refs”: 18 references, 6 with measured notes");
  const refs = [
    ["Swiss rail signage", "#E9E6DE", "#C8C3B6", "#7B776C", "One heavy grotesque, generous tracking, signal red only for the thing that moves."],
    ["Instrument dial", "#1C1C1C", "#3A3A38", "#8A877F", "Hairline ticks every 6°, numerals only at quarters."],
    ["Bird in flight, film", "#D8E1EA", "#B8C6D3", "#F3D9C4", "Tiny subject, huge sky. Leave the top half empty for type."],
    ["Paper ledger", "#F4F1E8", "#E3DDCF", "#BFB6A2", "Ruled lines at 8 px, numbers in mono, no boxes."],
    ["Concrete stair", "#CFCBC2", "#A9A398", "#6E695F", "Raking light, one diagonal, nothing else."],
    ["Dither poster", "#F2F1EC", "#141414", "#2F4BFF", "Same image as photo and as 1-bit, side by side."],
  ];
  refs.forEach(([title, a, b, c, move], i) => {
    const r = slot("refs", i);
    push(0.15, { type: "move", agent: "director", x: r.x + r.w * 0.5, y: r.y + r.h * 0.4 });
    place(0.35, "director", "refs", `r${i}`, "ref", r, { title, imageUrl: photo(a, b, c), move, source: "delightful" });
  });
  const b0 = slot("brief", 1, { h: 560 });
  const bb = { ...b0, y: c0.y + 300 + 32 };
  move(0.4, "director", bb);
  think(0.3, "director", "Writing the brief. Everything after follows it.");
  place(1.2, "director", "brief", "brief", "brief", bb, {
    direction: "Ledger",
    idea: "A queue is a ledger: ruled, exact, quiet, with one signal for what is moving.",
    moodWords: ["ruled", "exact", "quiet"],
    markSystem: { grid: "isometric", primitive: "line bands", strokeRule: "10u stroke, round joins" },
    typeDirection: "A grotesque with tight caps; mono for numbers.",
    photoDirection: "Tiny subjects, very large skies, film grain.",
    movesToBorrow: ["Hairline ticks only at quarters", "Same image as photo and 1-bit", "One signal colour for the moving thing"],
    never: ["birds as the logo", "purple", "gradient blobs", "rockets"],
  });

  stage(0.5, "Colour", 26);
  const p0 = slot("colour", 0);
  move(0.2, "colour", p0);
  think(0.4, "colour", "Ink, paper, fog and one accent. Checking contrast.");
  place(0.8, "colour", "colour", "palette", "palette", p0, {
    colours: [
      { role: "ink", name: "Ledger ink", hex: "#141414", contrast: 16.9 },
      { role: "paper", name: "Paper", hex: "#F2F1EC", contrast: 16.9 },
      { role: "fog", name: "Fog", hex: "#D9D7CF", contrast: 1.2 },
      { role: "accent", name: "Signal", hex: "#2F4BFF", contrast: 6.1 },
    ],
    rationale: "Competitors own red, violet and pure blue. Signal is a cooler cobalt, used only for live state.",
  });

  stage(0.6, "Drawing marks", 38);
  const ms = [
    { id: "m1", svg: M1, grid: ISO_GRID, name: "three hexes", system: "Isometric 30° · concentric line bands · 10u" },
    { id: "m2", svg: M2, grid: SQ_GRID, name: "open ring", system: "Radial · one 300° arc + one module · 24u" },
    { id: "m3", svg: M3, grid: SQ_GRID, name: "four modules", system: "Square 20u · 4 modules · 2 rounded" },
  ];
  ms.forEach((m, i) => {
    const r = slot("marks", i);
    move(0.3, "mark", r);
    think(0.3, "mark", `Candidate ${i + 1}: ${m.system}`);
    place(1.2, "mark", "marks", m.id, "mark", r, { svg: m.svg, gridSvg: m.grid, name: m.name, system: m.system });
  });
  t += 2.4;
  const verdicts: [string, boolean, string][] = [
    ["m1", false, "Reads as a generic cube at 16px."],
    ["m3", false, "Four squares: indistinct, close to Microsoft."],
    ["m2", true, "Distinct at 16px. Works in one colour. The gap is the queue."],
  ];
  verdicts.forEach(([id, ok, reason]) => {
    const i = ms.findIndex((m) => m.id === id);
    const r = slot("marks", i);
    move(0.2, "critic", r);
    think(0.4, "critic", ok ? "Checking 16px, one colour, clichés…" : "Rendering at 16px…");
    push(0.9, { type: "verdict", agent: "critic", card: id, ok, reason });
  });

  stage(0.6, "Type", 54);
  const ty = slot("type", 0, { h: 420 });
  move(0.2, "type", ty);
  think(0.3, "type", "Inter Tight 600 for the wordmark, −2% tracking. JetBrains Mono for numbers.");
  place(1.0, "type", "type", "type", "type", ty, {
    display: "Inter Tight",
    text: "Inter Tight",
    mono: "JetBrains Mono",
    wordmarkText: "tern",
    weight: 600,
    tracking: -0.02,
    rationale: "Tight caps read as exact; the mono carries every number.",
  });

  stage(0.6, "Photography", 66);
  const photos = [
    ["#DDE4EA", "#C9D4DE", "#EFD9C6"],
    ["#E9E6DE", "#BDB7AA", "#6F6A60"],
    ["#CDD8E2", "#9FB0C2", "#3B4654"],
    ["#F1EEE6", "#E0D9CB", "#A79E8C"],
  ];
  photos.forEach(([a, b, c], i) => {
    const r = slot("photos", i);
    move(0.3, "photo", r);
    if (i === 0) think(0.2, "photo", "4 prompts in parallel on fal. Medium format film, tiny subject, big sky.");
    place(0.6, "photo", "photos", `p${i}`, "photo", r, { src: photo(a, b, c), developing: true });
  });
  photos.forEach((_, i) => push(i === 0 ? 1.5 : 0.4, { type: "update", agent: "photo", id: `p${i}`, patch: { data: { developing: false } } }));
  const d = slot("photos", 4, { span: 2, h: 300 });
  move(0.3, "photo", d);
  think(0.2, "photo", "Floyd–Steinberg dither in ink and paper");
  place(0.8, "photo", "photos", "dither", "photo", d, { src: photo("#141414", "#777", "#F2F1EC"), dither: true });

  stage(0.6, "Producing kit", 80);
  const assets = [
    "symbol-ink.svg",
    "symbol-accent.svg",
    "wordmark.svg",
    "lockup-horizontal.svg",
    "lockup-stacked.svg",
    "favicon.svg",
    "app-icon-512.png",
    "og-1200x630.png",
    "x-header.png",
    "linkedin.png",
    "slides-title.png",
    "identity-sheet.png",
  ];
  assets.forEach((name, i) => {
    const r = slot("kit", i);
    push(0.12, { type: "move", agent: "producer", x: r.x + r.w / 2, y: r.y + r.h / 2 });
    place(0.25, "producer", "kit", `k${i}`, "asset", r, {
      name,
      svg: name.includes("symbol") || name.includes("favicon") || name.includes("icon") ? M2 : undefined,
      bg: name.includes("accent") || name.includes("icon") ? "#2F4BFF" : name.includes("og") ? "#141414" : "#F2F1EC",
    });
  });
  const kitDone = at("kit", 0, 3 * 232, 4 * 260 + 3 * 32, 120);
  place(0.4, "producer", "kit", "kit-done", "note", kitDone, { text: "brand-kit.zip · 48 files", action: "download" });
  stage(0.3, "Done", 100);
  push(0.2, { type: "run", status: "done" });
  return ev;
}
