import { AGENTS, type AgentId, BrandState, Card, GuestId, RunEvent, Who } from "../shared/types";

export interface CursorState {
  agent: AgentId | GuestId;
  /** guests only: display identity */
  who?: Who;
  x: number;
  y: number;
  /** counts move events; the cursor simulation retargets when it changes */
  mv: number;
  /** id of the card this agent is currently working on (drives idle drifting) */
  card?: string;
  think?: { text: string; at: number; wall: number };
  lastAt: number; // run clock, seconds
  wall: number; // wall clock ms of the last event from this agent
}

/** Display identity (name, colour, role) for an agent or a guest id. */
export function identity(id: string, who?: Who): { name: string; colour: string; role?: string } {
  const a = (AGENTS as Record<string, { name: string; colour: string }>)[id];
  if (a) return a;
  return { name: who?.name ?? id.replace(/^guest:/, ""), colour: who?.colour ?? "#7C5CFF", role: who?.role };
}

export interface Verdict {
  ok: boolean;
  reason: string;
  at: number;
}

export interface ChatLine {
  from: "user" | "director";
  text: string;
  t: number;
}

export interface View {
  cards: Card[];
  cursors: Partial<Record<AgentId | GuestId, CursorState>>;
  verdicts: Record<string, Verdict>;
  chats: ChatLine[];
  stage: string;
  pct: number;
  status: "idle" | "running" | "done" | "error";
  error?: string;
  input?: BrandState["input"];
  state: Partial<BrandState>;
  log: RunEvent[];
  focus?: { x: number; y: number; w: number; h: number; at: number };
  t: number;
}

export const emptyView = (): View => ({
  cards: [],
  cursors: {},
  verdicts: {},
  chats: [],
  stage: "",
  pct: 0,
  status: "idle",
  state: {},
  log: [],
  t: 0,
});

const now = () => Date.now();

export function apply(v: View, e: RunEvent): View {
  const n: View = { ...v, log: v.log.length > 400 ? [...v.log.slice(-300), e] : [...v.log, e], t: e.t };
  const cur = (agent: AgentId | GuestId, x = 0, y = 0): CursorState => v.cursors[agent] ?? { agent, x, y, mv: 0, lastAt: e.t, wall: now() };
  switch (e.type) {
    case "run":
      n.status = e.status === "started" ? "running" : e.status;
      if (e.input) n.input = e.input;
      if (e.error) n.error = e.error;
      break;
    case "stage":
      n.stage = e.stage;
      n.pct = e.pct;
      break;
    case "move": {
      const c = cur(e.agent);
      n.cursors = { ...v.cursors, [e.agent]: { ...c, ...(e.who ? { who: e.who } : {}), x: e.x, y: e.y, mv: c.mv + 1, lastAt: e.t, wall: now() } };
      break;
    }
    case "think": {
      const c = cur(e.agent);
      n.cursors = { ...v.cursors, [e.agent]: { ...c, ...(e.who ? { who: e.who } : {}), think: { text: e.text, at: e.t, wall: now() }, lastAt: e.t, wall: now() } };
      break;
    }
    case "place": {
      const others = v.cards.filter((c) => c.id !== e.card.id);
      n.cards = [...others, e.card];
      n.focus = { x: e.card.x, y: e.card.y, w: e.card.w, h: e.card.h, at: e.t };
      const cx = e.card.x + e.card.w * 0.5,
        cy = e.card.y + e.card.h * 0.45;
      const c = cur(e.agent, cx, cy);
      const fresh = !v.cursors[e.agent];
      n.cursors = { ...v.cursors, [e.agent]: { ...c, ...(fresh ? { x: cx, y: cy, mv: c.mv + 1 } : {}), card: e.card.id, lastAt: e.t, wall: now() } };
      break;
    }
    case "update": {
      n.cards = v.cards.map((c) => (c.id === e.id ? { ...c, ...e.patch, data: e.patch.data ? { ...c.data, ...e.patch.data } : c.data } : c));
      const c = v.cursors[e.agent];
      if (c) n.cursors = { ...v.cursors, [e.agent]: { ...c, card: e.id, lastAt: e.t, wall: now() } };
      break;
    }
    case "verdict": {
      n.verdicts = { ...v.verdicts, [e.card]: { ok: e.ok, reason: e.reason, at: e.t } };
      const c = v.cursors[e.agent];
      if (c) n.cursors = { ...v.cursors, [e.agent]: { ...c, card: e.card, lastAt: e.t, wall: now() } };
      break;
    }
    case "chat":
      n.chats = [...v.chats, { from: e.from, text: e.text, t: e.t }];
      break;
    case "state":
      n.state = { ...v.state, ...e.patch };
      break;
  }
  return n;
}

export function reduceAll(events: RunEvent[]): View {
  return events.reduce(apply, emptyView());
}
