import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Card } from "../shared/types";
import { identity, type CursorState } from "./reduce";
import { lum } from "./cards";

const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const QUIET_MS = 1200; // no event for this long: start working around the last card
const IDLE_MS = 45000; // no event for this long: the agent has gone idle
const BUBBLE_MS = 5000;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * One agent cursor. Position is a critically-damped spring chasing a target, integrated every frame in a
 * rAF loop writing straight to the DOM (no React renders). The target comes from `move` events; after
 * QUIET_MS without events it keeps wandering inside the bounds of the card it is working on, so a cursor
 * never freezes. Everything lives in board coordinates and is counter-scaled by --inv.
 */
export function AgentCursor({ c, cards, running }: { c: CursorState; cards: Card[]; running: boolean }) {
  const a = identity(c.agent, c.who);
  const ink = lum(a.colour) > 0.72 ? "#111" : "#fff"; // dark text on light colours
  const root = useRef<HTMLDivElement>(null);
  const live = useRef({ c, cards, running });
  live.current = { c, cards, running };
  const [bubble, setBubble] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  const [sel, setSel] = useState<{ r: { x: number; y: number; w: number; h: number }; k: number } | null>(null);

  const rectFor = (id?: string, x?: number, y?: number) => {
    const cs = live.current.cards;
    const hit = (id && cs.find((k) => k.id === id)) || (x != null && y != null ? [...cs].reverse().find((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) : undefined);
    return hit ? { x: hit.x, y: hit.y, w: hit.w, h: hit.h } : null;
  };

  useEffect(() => {
    const s = { x: c.x, y: c.y, vx: 0, vy: 0, tx: c.x, ty: c.y, mv: c.mv, next: 0, last: performance.now() };
    const el = root.current!;
    let raf = 0;
    const ph = Math.random() * 20;
    const w = reduced ? 38 : 8.5; // spring angular frequency
    const loop = (ts: number) => {
      const L = live.current;
      const dt = Math.min(0.05, (ts - s.last) / 1000);
      s.last = ts;
      if (L.c.mv !== s.mv) {
        s.mv = L.c.mv;
        s.tx = L.c.x;
        s.ty = L.c.y;
        s.next = ts + QUIET_MS + rnd(0, 600);
      }
      const quiet = Date.now() - L.c.wall;
      const idle = !L.running || quiet > IDLE_MS;
      if (!idle && !reduced && quiet > QUIET_MS && ts >= s.next) {
        const r = rectFor(L.c.card, s.tx, s.ty);
        if (r) {
          // small natural drift inside the card (never leaves its bounds)
          const nx = s.tx + rnd(-0.2, 0.2) * r.w + rnd(-12, 12);
          const ny = s.ty + rnd(-0.2, 0.2) * r.h + rnd(-12, 12);
          s.tx = Math.min(r.x + r.w * 0.88, Math.max(r.x + r.w * 0.12, nx));
          s.ty = Math.min(r.y + r.h * 0.88, Math.max(r.y + r.h * 0.12, ny));
        } else {
          s.tx += rnd(-36, 36);
          s.ty += rnd(-26, 26);
        }
        s.next = ts + rnd(1500, 3000);
        if (Math.random() < 0.3) {
          setPulse((p) => p + 1);
          if (r) setSel((o) => ({ r, k: (o?.k ?? 0) + 1 }));
        }
      }
      // spring (slightly under-damped for a natural settle)
      const zeta = 0.92;
      const ax = w * w * (s.tx - s.x) - 2 * zeta * w * s.vx;
      const ay = w * w * (s.ty - s.y) - 2 * zeta * w * s.vy;
      s.vx += ax * dt;
      s.vy += ay * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const k = ts / 1000 + ph; // tiny always-on drift so a cursor is never perfectly still
      const dx = reduced ? 0 : Math.sin(k * 0.9) * 2.2 + Math.sin(k * 2.1) * 0.8;
      const dy = reduced ? 0 : Math.cos(k * 0.7) * 2.2 + Math.sin(k * 1.7) * 0.8;
      el.style.transform = `translate3d(${(s.x + dx).toFixed(2)}px,${(s.y + dy).toFixed(2)}px,0)`;
      el.style.opacity = idle ? "0" : "1";
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // selection outline when the agent picks up a new card
  useEffect(() => {
    if (!c.card) return;
    const r = rectFor(c.card);
    if (r) setSel((o) => ({ r, k: (o?.k ?? 0) + 1 }));
  }, [c.card]);

  // the latest thought shows as a bubble for a few seconds
  useEffect(() => {
    if (!c.think || Date.now() - c.think.wall > BUBBLE_MS) return;
    setBubble(c.think.text);
    const t = setTimeout(() => setBubble(null), BUBBLE_MS);
    return () => clearTimeout(t);
  }, [c.think?.wall, c.think?.text]);

  return (
    <>
      {sel && (
        <div
          key={sel.k}
          className="pointer-events-none absolute z-40"
          style={{ left: sel.r.x, top: sel.r.y, width: sel.r.w, height: sel.r.h, boxShadow: `0 0 0 calc(1.5px * var(--inv, 1)) ${a.colour}`, animation: "sel-fade 1.6s ease-out forwards", borderRadius: 4 }}
        />
      )}
      <div ref={root} className="pointer-events-none absolute left-0 top-0 z-50 transition-opacity duration-700" style={{ willChange: "transform" }}>
        <div style={{ transform: "scale(var(--inv, 1))", transformOrigin: "0 0" }}>
          {pulse > 0 && <span key={pulse} className="absolute -left-[7px] -top-[7px] h-[14px] w-[14px] rounded-full" style={{ border: `1.5px solid ${a.colour}`, animation: "pulse-ring .8s ease-out forwards" }} />}
          <svg width="16" height="22" viewBox="0 0 16 22" className="absolute left-0 top-0 overflow-visible" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.35))" }}>
            <path d="M1 1 L1 17.2 L5.2 13.4 L8 20.2 L10.9 18.9 L8.1 12.2 L13.8 12.2 Z" fill={a.colour} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <div className="absolute left-[11px] top-[17px] flex flex-col items-start gap-1">
            <div className="font-ui whitespace-nowrap rounded-full px-2 py-1 text-[12px] font-medium leading-[14px] shadow-[0_1px_3px_rgba(0,0,0,.3),0_2px_8px_rgba(0,0,0,.18)]" style={{ background: a.colour, color: ink }}>
              {a.name}
            </div>
            <AnimatePresence>
              {bubble && (
                <motion.div
                  key={bubble}
                  className="font-ui ml-1 w-max max-w-[220px] rounded-[10px] rounded-tl-[3px] bg-white/95 px-2.5 py-1.5 text-[11.5px] leading-[1.35] text-[#1b1b1b] shadow-[0_2px_10px_rgba(0,0,0,.3)]"
                  style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                  initial={{ opacity: 0, y: -3, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.5 } }}
                  transition={{ duration: 0.2 }}
                >
                  {bubble}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  );
}
