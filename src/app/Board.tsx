import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AGENTS, type AgentId } from "../shared/types";
import { BOARD, ZONES } from "../shared/layout";
import { CardView } from "./cards";
import type { CursorState, View } from "./reduce";

interface Cam {
  x: number;
  y: number;
  k: number;
}

export function Board({ view, follow, setFollow }: { view: View; follow: boolean; setFollow: (f: boolean) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<Cam>({ x: 40, y: 0, k: 0.5 });
  const [smooth, setSmooth] = useState(true);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  // fit a rect into the viewport
  const frame = useCallback((r: { x: number; y: number; w: number; h: number }, maxK = 0.9) => {
    const el = wrap.current;
    if (!el) return;
    const W = el.clientWidth,
      H = el.clientHeight;
    const k = Math.min(maxK, (W * 0.8) / r.w, (H * 0.78) / r.h);
    setSmooth(true);
    setCam({ k, x: W / 2 - (r.x + r.w / 2) * k, y: H / 2 - (r.y + r.h / 2) * k });
  }, []);

  // follow the work: frame the latest placed card's neighbourhood (its zone column)
  useEffect(() => {
    if (!follow || !view.focus) return;
    const f = view.focus;
    const z = ZONES.find((z) => f.x >= z.x - 1 && f.x < z.x + z.w + 1);
    if (!z) return;
    const contentBottom = Math.max(f.y + f.h + 60, z.y + 640);
    const r = { x: z.x - 60, y: z.y - 40, w: Math.max(z.w + 120, 900), h: Math.min(contentBottom - z.y + 80, 1300) };
    // keep the zone and its neighbour on the left in view when it is narrow
    frame(r, 0.85);
  }, [view.focus?.at, follow, frame]);

  // when the run finishes, pull back to show the whole board, then settle on the kit
  useEffect(() => {
    if (view.status !== "done" || !follow) return;
    const all = { x: -60, y: 60, w: BOARD.w + 120, h: 1200 };
    frame(all, 1);
  }, [view.status]);

  // initial: overview
  useEffect(() => {
    if (view.cards.length === 0) frame({ x: -80, y: 0, w: 2200, h: 1100 }, 0.7);
  }, [view.cards.length === 0]);

  const onWheel = (e: React.WheelEvent) => {
    setFollow(false);
    setSmooth(false);
    const el = wrap.current!;
    const rect = el.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      const mx = e.clientX - rect.left,
        my = e.clientY - rect.top;
      const k2 = Math.min(2.5, Math.max(0.08, cam.k * Math.exp(-e.deltaY * 0.01)));
      setCam({ k: k2, x: mx - ((mx - cam.x) / cam.k) * k2, y: my - ((my - cam.y) / cam.k) * k2 });
    } else {
      setCam({ ...cam, x: cam.x - e.deltaX, y: cam.y - e.deltaY });
    }
  };

  useEffect(() => {
    const el = wrap.current!;
    const prevent = (e: WheelEvent) => e.preventDefault();
    el.addEventListener("wheel", prevent, { passive: false });
    return () => el.removeEventListener("wheel", prevent);
  }, []);

  return (
    <div
      ref={wrap}
      className="board-bg relative h-full w-full cursor-grab overflow-hidden active:cursor-grabbing"
      style={{ backgroundPosition: `${cam.x}px ${cam.y}px`, backgroundSize: `${24 * cam.k}px ${24 * cam.k}px` }}
      onWheel={onWheel}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("a,button")) return;
        drag.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        setFollow(false);
        setSmooth(false);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setCam((c) => ({ ...c, x: d.cx + e.clientX - d.x, y: d.cy + e.clientY - d.y }));
      }}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={() => frame({ x: -80, y: 0, w: BOARD.w + 160, h: 1500 }, 1)}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`,
          transition: smooth ? "transform 1.4s cubic-bezier(.45,0,.15,1)" : "none",
          width: BOARD.w,
          height: BOARD.h,
        }}
      >
        <Zones view={view} />
        {view.cards.map((c) => (
          <CardView key={c.id} card={c} verdict={view.verdicts[c.id]} />
        ))}
        {(Object.values(view.cursors) as CursorState[]).map((c) => (
          <Cursor key={c.agent} c={c} k={cam.k} now={view.t} />
        ))}
      </div>
    </div>
  );
}

function Zones({ view }: { view: View }) {
  return (
    <>
      {ZONES.map((z) => {
        const has = view.cards.some((c) => c.zone === z.id);
        return (
          <div key={z.id} className="absolute" style={{ left: z.x, top: z.y, width: z.w }}>
            <div className="flex items-baseline gap-3 border-b border-ink/80 pb-3">
              <span className="font-mono text-[13px] text-ink/50">{z.index}</span>
              <span className={`font-display text-[30px] font-medium tracking-[-0.02em] transition-colors duration-700 ${has ? "text-ink" : "text-ink/30"}`}>{z.title}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}

function Cursor({ c, k, now }: { c: CursorState; k: number; now: number }) {
  const a = AGENTS[c.agent as AgentId];
  const s = 1 / Math.max(k, 0.35);
  const showThink = c.think && now - c.think.at < 4.5;
  return (
    <motion.div
      className="pointer-events-none absolute left-0 top-0 z-50"
      initial={false}
      animate={{ x: c.x, y: c.y }}
      transition={{ type: "spring", stiffness: 55, damping: 15, mass: 1 }}
    >
      <div style={{ transform: `scale(${s})`, transformOrigin: "0 0" }}>
        <svg width="18" height="22" viewBox="0 0 18 22" className="drop-shadow-[0_1px_1px_rgba(0,0,0,.2)]">
          <path d="M1 1 L1 17.5 L5.6 13.4 L8.6 20.6 L11.6 19.3 L8.6 12.2 L14.8 12.2 Z" fill={a.colour} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
        <div className="absolute left-[16px] top-[18px] flex flex-col items-start gap-1">
          <div className="whitespace-nowrap rounded-[4px] px-1.5 py-[2px] text-[11px] font-medium text-white" style={{ background: a.colour }}>
            {a.name}
          </div>
          <AnimatePresence>
            {showThink && (
              <motion.div
                key={c.think!.text}
                className="w-max max-w-[280px] rounded-[6px] border border-hair bg-paper-2 px-2.5 py-1.5 text-[12px] leading-snug text-ink shadow-[0_2px_10px_rgba(20,20,20,.08)]"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {c.think!.text}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
