import type { AgentId, BrandState, Card, RunEvent } from "../shared/types";

export interface CursorState {
  agent: AgentId;
  x: number;
  y: number;
  think?: { text: string; at: number };
  lastAt: number;
}

export interface Verdict {
  ok: boolean;
  reason: string;
  at: number;
}

export interface View {
  cards: Card[];
  cursors: Partial<Record<AgentId, CursorState>>;
  verdicts: Record<string, Verdict>;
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
  stage: "",
  pct: 0,
  status: "idle",
  state: {},
  log: [],
  t: 0,
});

export function apply(v: View, e: RunEvent): View {
  const n: View = { ...v, log: v.log.length > 400 ? [...v.log.slice(-300), e] : [...v.log, e], t: e.t };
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
      const c = v.cursors[e.agent];
      n.cursors = { ...v.cursors, [e.agent]: { ...(c ?? {}), agent: e.agent, x: e.x, y: e.y, lastAt: e.t } };
      break;
    }
    case "think": {
      const c = v.cursors[e.agent] ?? { agent: e.agent, x: 0, y: 0, lastAt: e.t };
      n.cursors = { ...v.cursors, [e.agent]: { ...c, think: { text: e.text, at: e.t }, lastAt: e.t } };
      break;
    }
    case "place": {
      const others = v.cards.filter((c) => c.id !== e.card.id);
      n.cards = [...others, e.card];
      n.focus = { x: e.card.x, y: e.card.y, w: e.card.w, h: e.card.h, at: e.t };
      break;
    }
    case "update":
      n.cards = v.cards.map((c) =>
        c.id === e.id ? { ...c, ...e.patch, data: e.patch.data ? { ...c.data, ...e.patch.data } : c.data } : c,
      );
      break;
    case "verdict":
      n.verdicts = { ...v.verdicts, [e.card]: { ok: e.ok, reason: e.reason, at: e.t } };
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
