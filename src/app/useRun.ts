import { useEffect, useReducer, useRef, useState } from "react";
import type { RunEvent } from "../shared/types";
import { apply, emptyView, type View } from "./reduce";

type Action = { type: "event"; e: RunEvent } | { type: "reset" };

function reducer(v: View, a: Action): View {
  if (a.type === "reset") return emptyView();
  return apply(v, a.e);
}

/**
 * Live: SSE from the run's Durable Object (backlog first, then live events).
 * Replay: fetch the whole log and play it back on its own clock at `speed`.
 * Script: play a local scripted list of events (design + offline fallback).
 */
export function useRun(opts: { runId?: string; replay?: boolean; speed?: number; script?: () => RunEvent[] }) {
  const [view, dispatch] = useReducer(reducer, undefined, emptyView);
  const [nonce, setNonce] = useState(0);
  const speedRef = useRef(opts.speed ?? 1);
  speedRef.current = opts.speed ?? 1;

  useEffect(() => {
    dispatch({ type: "reset" });
    let cancelled = false;
    const timers: number[] = [];

    const play = (events: RunEvent[]) => {
      // schedule on a virtual clock that respects speed changes
      let i = 0;
      let virtual = 0;
      let last = performance.now();
      const tick = () => {
        if (cancelled) return;
        const now = performance.now();
        virtual += ((now - last) / 1000) * speedRef.current;
        last = now;
        while (i < events.length && events[i].t <= virtual) dispatch({ type: "event", e: events[i++] });
        if (i < events.length) timers.push(requestAnimationFrame(tick));
      };
      tick();
    };

    if (opts.script) {
      play(opts.script());
    } else if (opts.runId && opts.replay) {
      fetch(`/api/runs/${opts.runId}/log`)
        .then((r) => r.json() as Promise<RunEvent[]>)
        .then((events: RunEvent[]) => !cancelled && play(events));
    } else if (opts.runId) {
      const es = new EventSource(`/api/runs/${opts.runId}/events`);
      es.onmessage = (m) => dispatch({ type: "event", e: JSON.parse(m.data) });
      return () => {
        cancelled = true;
        es.close();
      };
    }
    return () => {
      cancelled = true;
      timers.forEach((t) => cancelAnimationFrame(t));
    };
  }, [opts.runId, opts.replay, opts.script, nonce]);

  return { view, restart: () => setNonce((n) => n + 1) };
}
