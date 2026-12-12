// Shared contract between the run engine (Durable Object), the canvas (React) and the MCP server.
// Every run is an append-only list of RunEvent. The canvas is a pure function of that list.

/** a stable anonymous id for this browser: the "account" whose taste Imperfect learns */
export function browserId(): string {
  const k = "imperfect.uid";
  let v = localStorage.getItem(k);
  if (!v) {
    v = crypto.randomUUID();
    localStorage.setItem(k, v);
  }
  return v;
}

export type AgentId =
  | "researcher"
  | "director"
  | "mark"
  | "type"
  | "colour"
  | "photo"
  | "critic"
  | "truth"
  | "producer"
  | "composer";

export type GuestId = `guest:${string}`;
export interface Who {
  name: string;
  colour: string;
  role?: string;
}

export type ZoneId = "research" | "directions" | "marks" | "type" | "colour" | "images" | "comps" | "kit";

export type Mode = "fresh" | "extract";

// ---------- brand data ----------

export interface CompanyCard {
  name: string; // product name exactly as the source writes it
  oneLiner: string; // plain, from the source
  audience: string;
  tone: string[]; // 3 words
  facts: string[]; // short facts quoted/condensed from the source only
  competitors: { name: string; colours: string[] }[];
  existingColours: string[]; // hex, found in the source (tailwind config / css / site)
  sourceUrl: string;
  taglineCandidates: string[]; // only phrases that exist in the source
}

export interface Reference {
  id: string;
  title: string;
  imageUrl?: string; // remote or /a/... asset path
  note: string; // measured design note / why it's here
  move: string; // the "move to borrow"
  source: "delightful" | "explore";
}

export interface Brief {
  direction: string; // name of the direction, 1–3 words
  idea: string; // one sentence
  moodWords: [string, string, string];
  layoutMotif: string;
  markSystem: { grid: "square" | "isometric" | "radial" | "modular"; primitive: string; strokeRule: string };
  typeDirection: string;
  colourDirection: string;
  photoDirection: string;
  movesToBorrow: string[];
  never: string[];
}

export interface PaletteColour {
  role: "ink" | "paper" | "fog" | "accent";
  name: string;
  hex: string;
  // contrast ratio against paper (for ink/accent/fog) or against ink (for paper)
  contrast: number;
}

export interface Palette {
  colours: PaletteColour[]; // exactly 4, in order ink, paper, fog, accent
  rationale: string;
  avoided: string[]; // competitor hexes avoided
}

export interface TypeSystem {
  display: string; // font id from the curated list (see src/shared/fonts.ts)
  text: string;
  mono: string;
  wordmarkText: string; // usually lowercase product name
  tracking: number; // em, e.g. -0.02
  weight: number;
  rationale: string;
}

export interface MarkCandidate {
  id: string; // m1, m2, m3 ...
  name: string; // short name of the construction, e.g. "four bands"
  system: string; // grid + primitive + rule, in words
  svg: string; // sanitised, viewBox 0 0 240 240, uses currentColor
  smallSvg?: string; // simplified 16–32px version
  gridSvg: string; // construction grid overlay, same viewBox
  rationale: string;
}

export interface PhotoAsset {
  id: string;
  prompt: string;
  raw: string; // asset url
  treated?: string; // grain + duotone
  dither?: string; // floyd–steinberg
  ascii?: string; // ascii render (one photo only)
}

export interface KitAsset {
  name: string; // e.g. "logo/symbol-ink.svg"
  url: string; // /a/<runId>/<name>
  w?: number;
  h?: number;
  group: "logo" | "icon" | "social" | "slides" | "tokens" | "identity" | "photo";
}

export interface BrandState {
  runId: string;
  input: { link: string; links?: string[]; brief?: string; mode: Mode; board?: string; parent?: string; note?: string; from?: string; uid?: string };
  company?: CompanyCard;
  refs: Reference[];
  brief?: Brief;
  palette?: Palette;
  type?: TypeSystem;
  marks: MarkCandidate[];
  chosenMark?: string; // MarkCandidate id
  photos: PhotoAsset[];
  kit: KitAsset[];
  stage: string;
  pct: number;
  status: "running" | "done" | "error";
  error?: string;
}

// ---------- canvas ----------

export type CardKind =
  | "company"
  | "ref"
  | "brief"
  | "mark"
  | "type"
  | "palette"
  | "photo"
  | "asset"
  | "lineup"
  | "note"
  | "shot"
  | "direction"
  | "gen"
  | "logo"
  | "comp"
  | "chat"
  | "persona"
  | "ledger";

export interface Card {
  id: string;
  kind: CardKind;
  zone: ZoneId;
  x: number;
  y: number;
  w: number;
  h: number;
  // kind-specific payload
  data: any;
}

// ---------- events ----------

interface Base {
  t: number; // seconds since run start
  seq?: number; // assigned by the server
}

export type RunEvent =
  | (Base & { type: "run"; status: "started" | "done" | "error"; input?: BrandState["input"]; error?: string })
  | (Base & { type: "stage"; stage: string; pct: number })
  | (Base & { type: "move"; agent: AgentId | GuestId; who?: Who; x: number; y: number })
  | (Base & { type: "think"; agent: AgentId | GuestId; who?: Who; text: string })
  | (Base & { type: "place"; agent: AgentId; card: Card })
  | (Base & { type: "update"; agent: AgentId; id: string; patch: Partial<Card> & { data?: any } })
  | (Base & { type: "verdict"; agent: "critic"; card: string; ok: boolean; reason: string })
  | (Base & { type: "chat"; from: "user" | "director"; text: string })
  | (Base & { type: "state"; patch: Partial<BrandState> }); // engine-side brand state, not drawn directly

export const AGENTS: Record<AgentId, { name: string; colour: string }> = {
  researcher: { name: "Coordinator", colour: "#2F6BFF" },
  director: { name: "Art Director", colour: "#141414" },
  mark: { name: "Mark Designer", colour: "#E8590C" },
  type: { name: "Typographer", colour: "#5C7C3A" },
  colour: { name: "Colourist", colour: "#B8860B" },
  photo: { name: "Image Maker", colour: "#0E8C8C" },
  critic: { name: "Critic", colour: "#E8441C" },
  truth: { name: "Truth check", colour: "#6B6B6B" },
  producer: { name: "Producer", colour: "#3D3DB8" },
  composer: { name: "Composer", colour: "#C026D3" },
};
