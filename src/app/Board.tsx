import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BOARD, ZONES, type ZoneDef } from "../shared/layout";
import { CardView } from "./cards";
import { AgentCursor } from "./Cursors";
import type { CursorState, View } from "./reduce";

interface Cam {
  x: number;
  y: number;
  k: number;
}
export interface BoardApi {
  zoomIn(): void;
  zoomOut(): void;
  fit(): void;
}

const PAD = 24;
const PAUSE_MS = 8000;
const clampK = (k: number) => Math.min(2.5, Math.max(0.06, k));

interface FrameBox {
  z: ZoneDef;
  x: number;
  y: number;
  w: number;
  h: number;
  n: number;
}

function useFrames(view: View): FrameBox[] {
  return useMemo(
    () =>
      ZONES.map((z) => {
        const cs = view.cards.filter((c) => c.zone === z.id);
        const top = z.y + 72 - PAD;
        const bottom = cs.length ? Math.max(...cs.map((c) => c.y + c.h)) + PAD : top + z.cell.h + 2 * PAD;
        return { z, x: z.x - PAD, y: top, w: z.w + 2 * PAD, h: bottom - top, n: cs.length };
      }),
    [view.cards],
  );
}

export const Board = forwardRef<BoardApi, { view: View; follow: boolean; setFollow: (f: boolean) => void; onZoom?: (k: number) => void; interactive?: boolean }>(function Board(
  { view, follow, setFollow, onZoom, interactive = true },
  ref,
) {
  const wrap = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<Cam>({ x: 40, y: 0, k: 0.5 });
  const camRef = useRef(cam);
  camRef.current = cam;
  const [smooth, setSmooth] = useState(true);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const userAt = useRef(0);
  const [resume, setResume] = useState(0);
  const frames = useFrames(view);

  useEffect(() => onZoom?.(cam.k), [cam.k]);

  const touch = () => {
    userAt.current = Date.now();
    setSmooth(false);
    window.setTimeout(() => setResume((n) => n + 1), PAUSE_MS + 100);
  };

  const frame = useCallback((r: { x: number; y: number; w: number; h: number }, maxK = 0.85) => {
    const el = wrap.current;
    if (!el) return;
    const W = el.clientWidth,
      H = el.clientHeight;
    const k = clampK(Math.min(maxK, (W * 0.88) / r.w, (H * 0.86) / r.h));
    setSmooth(true);
    setCam({ k, x: W / 2 - (r.x + r.w / 2) * k, y: H / 2 - (r.y + r.h / 2) * k });
  }, []);

  const fitAll = useCallback(() => {
    const used = frames.filter((f) => f.n);
    const list = used.length ? used : frames.slice(0, 2);
    const x0 = Math.min(...list.map((f) => f.x)),
      x1 = Math.max(...list.map((f) => f.x + f.w)),
      y0 = Math.min(...list.map((f) => f.y)),
      y1 = Math.max(...list.map((f) => f.y + f.h));
    frame({ x: x0 - 40, y: y0 - 60, w: x1 - x0 + 80, h: y1 - y0 + 100 }, 1);
  }, [frames, frame]);

  const zoomBy = useCallback((f: number) => {
    const el = wrap.current!;
    const c = camRef.current;
    const mx = el.clientWidth / 2,
      my = el.clientHeight / 2;
    const k2 = clampK(c.k * f);
    setSmooth(true);
    setCam({ k: k2, x: mx - ((mx - c.x) / c.k) * k2, y: my - ((my - c.y) / c.k) * k2 });
  }, []);

  useImperativeHandle(ref, () => ({ zoomIn: () => zoomBy(1.25), zoomOut: () => zoomBy(0.8), fit: fitAll }), [zoomBy, fitAll]);

  // the active zone: where the most recently active cursor is working, else where the last card landed
  const activeZone = useMemo(() => {
    const cs = Object.values(view.cursors) as CursorState[];
    const latest = cs.sort((a, b) => b.wall - a.wall)[0];
    const pt = latest ? { x: latest.x, y: latest.y } : view.focus;
    if (!pt) return undefined;
    return frames.find((f) => pt.x >= f.x && pt.x <= f.x + f.w)?.z.id;
  }, [view.cursors, view.focus, frames]);

  // follow camera: keep the active zone framed; a user pan/zoom pauses it for 8s
  useEffect(() => {
    if (!follow || view.status === "done" || !activeZone) return;
    if (Date.now() - userAt.current < PAUSE_MS) return;
    const f = frames.find((x) => x.z.id === activeZone)!;
    frame({ x: f.x - 30, y: f.y - 50, w: f.w + 60, h: Math.min(f.h + 80, 1100) }, 0.85);
  }, [activeZone, view.focus?.at, follow, resume, frame]);

  // finished: pull back to the whole board
  useEffect(() => {
    if (view.status !== "done" || !follow) return;
    const f = frames.find((x) => x.z.id === "comps" && x.n) ?? frames.filter((x) => x.n).pop();
    if (f) frame({ x: f.x - 40, y: f.y - 60, w: f.w + 80, h: Math.min(f.h + 100, 1200) }, 0.8);
    else fitAll();
  }, [view.status]);

  // empty board: overview of the first zones
  useEffect(() => {
    if (view.cards.length === 0) frame({ x: -80, y: 0, w: 2300, h: 1000 }, 0.7);
  }, [view.cards.length === 0]);

  useEffect(() => {
    const el = wrap.current!;
    const onWheel = (e: WheelEvent) => {
      if (!interactive) return;
      e.preventDefault();
      touch();
      const rect = el.getBoundingClientRect();
      const c = camRef.current;
      if (e.ctrlKey || e.metaKey) {
        const mx = e.clientX - rect.left,
          my = e.clientY - rect.top;
        const k2 = clampK(c.k * Math.exp(-e.deltaY * 0.01));
        setCam({ k: k2, x: mx - ((mx - c.x) / c.k) * k2, y: my - ((my - c.y) / c.k) * k2 });
      } else setCam({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [interactive]);

  const running = view.status === "running";
  const inv = Math.min(3, Math.max(1, 1 / cam.k));
  const cursors = Object.values(view.cursors) as CursorState[];

  return (
    <div
      ref={wrap}
      className="canvas-bg relative h-full w-full cursor-default overflow-hidden"
      style={{ backgroundPosition: `${cam.x}px ${cam.y}px`, backgroundSize: `${24 * cam.k}px ${24 * cam.k}px`, pointerEvents: interactive ? undefined : "none" }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("a,button,input,textarea")) return;
        drag.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        touch();
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setCam((c) => ({ ...c, x: d.cx + e.clientX - d.x, y: d.cy + e.clientY - d.y }));
      }}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={(e) => {
        if (!(e.target as HTMLElement).closest("a,button,input,textarea")) fitAll();
      }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={
          {
            transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`,
            transition: smooth ? "transform 1.2s cubic-bezier(.45,0,.15,1)" : "none",
            width: BOARD.w,
            height: BOARD.h,
            "--inv": inv,
          } as React.CSSProperties
        }
      >
        {frames.map((f) => (
          <ZoneFrame key={f.z.id} f={f} active={running && activeZone === f.z.id} />
        ))}
        {view.cards.map((c) => (
          <CardView key={c.id} card={c} verdict={view.verdicts[c.id]} />
        ))}
        {cursors.map((c) => (
          <AgentCursor key={c.agent} c={c} cards={view.cards} running={running} />
        ))}
      </div>
    </div>
  );
});

function ZoneFrame({ f, active }: { f: FrameBox; active: boolean }) {
  const has = f.n > 0;
  return (
    <div className="absolute" style={{ left: f.x, top: f.y, width: f.w, height: f.h }}>
      <div
        className={`font-ui absolute -top-[22px] left-0 flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium transition-colors duration-500 ${active ? "text-[#EDEDED]" : has ? "text-[#9B9B9B]" : "text-[#5A5A5A]"}`}
        style={{ transform: "scale(var(--inv,1))", transformOrigin: "0 100%" }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1"><path d="M2.5 0v10M7.5 0v10M0 2.5h10M0 7.5h10" /></svg>
        {f.z.title}
        {has && <span className="text-[#6C6C6C]">{f.n}</span>}
      </div>
      <div className={`h-full w-full rounded-[3px] transition-colors duration-500 ${has ? "bg-[#EFEEEB]" : "border border-dashed border-white/[.09]"}`} style={has ? { boxShadow: "0 0 0 1px rgba(255,255,255,.05), 0 8px 30px rgba(0,0,0,.35)" } : undefined} />
    </div>
  );
}
