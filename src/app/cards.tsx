import { motion } from "motion/react";
import { createContext, memo, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Card } from "../shared/types";
import type { Verdict } from "./reduce";

export const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** What cards can do: choose a direction, fork a composition. Provided by the run page. */
export interface RunActions {
  runId?: string;
  readOnly?: boolean;
  choose?: (index: number) => void;
  fork?: (cardId: string, note: string) => Promise<void> | void;
}
export const ActionsCtx = createContext<RunActions>({});

export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`font-ui text-[10px] font-medium uppercase tracking-[0.07em] text-black/45 ${className}`}>{children}</div>;
}

function Frame({ card, children, pad = true, verdict, className = "", outline, overlay }: { card: Card; children: React.ReactNode; pad?: boolean; verdict?: Verdict; className?: string; outline?: boolean; overlay?: React.ReactNode }) {
  const killed = verdict && !verdict.ok;
  return (
    <motion.div
      className="group absolute"
      style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      initial={reduced ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
    >
      <div className="font-ui pointer-events-none absolute -top-[18px] left-0 hidden whitespace-nowrap text-[10px] text-[#0D99FF] group-hover:block" style={{ transform: "scale(var(--inv,1))", transformOrigin: "0 100%" }}>
        {card.data?.name || card.data?.title || card.kind} <span className="opacity-60">{card.w}×{card.h}</span>
      </div>
      <motion.div
        className={`relative h-full w-full overflow-hidden rounded-[4px] bg-white text-[#17171A] shadow-[0_0_0_1px_rgba(0,0,0,.07),0_1px_2px_rgba(0,0,0,.05)] transition-shadow group-hover:shadow-[0_0_0_1px_#0D99FF] ${pad ? "p-5" : ""} ${className}`}
        style={outline ? { boxShadow: "0 0 0 2px #0D99FF" } : undefined}
        animate={{ opacity: killed ? 0.55 : 1 }}
        transition={{ duration: 0.5, delay: killed ? 0.4 : 0 }}
      >
        {children}
        {verdict && <VerdictStrip v={verdict} />}
      </motion.div>
      {killed && <Strike w={card.w} h={card.h} />}
      {overlay}
    </motion.div>
  );
}

function Strike({ w, h }: { w: number; h: number }) {
  return (
    <svg className="pointer-events-none absolute inset-0 overflow-visible" width={w} height={h}>
      <motion.line x1={0} y1={0} x2={w} y2={h} stroke="#F24822" strokeWidth={1.5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: [0.7, 0, 0.3, 1] }} />
      <motion.line x1={w} y1={0} x2={0} y2={h} stroke="#F24822" strokeWidth={1.5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.1, ease: [0.7, 0, 0.3, 1] }} />
    </svg>
  );
}

function VerdictStrip({ v }: { v: Verdict }) {
  return (
    <motion.div
      className={`font-ui absolute inset-x-0 bottom-0 flex items-start gap-1.5 border-t px-3 py-2 text-[11px] leading-snug ${v.ok ? "border-black/10 bg-white/95 text-black/75" : "border-[#F24822]/25 bg-[#FFF3F0]/95 text-[#C4361A]"}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: v.ok ? 0 : 0.35 }}
    >
      <span className="mt-[3px] inline-block h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: v.ok ? "#14AE5C" : "#F24822" }} />
      <span>
        <b className="font-semibold">{v.ok ? "Approved" : "Killed"}</b> · {v.reason}
      </span>
    </motion.div>
  );
}

// ---------- the mark draws itself ----------

export function DrawSvg({ svg, grid, colour = "#141414", delay = 0 }: { svg: string; grid?: string; colour?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [gridOn, setGridOn] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const shapes = Array.from(el.querySelectorAll<SVGGeometryElement>("path,line,circle,rect,polygon,polyline,ellipse"));
    if (reduced) return;
    const step = Math.min(0.35, 1.8 / Math.max(1, shapes.length));
    shapes.forEach((s, i) => {
      let len = 0;
      try {
        len = s.getTotalLength();
      } catch {
        len = 600;
      }
      const cs = getComputedStyle(s);
      const filled = cs.fill !== "none" && cs.fill !== "transparent";
      const stroked = cs.stroke !== "none" && parseFloat(cs.strokeWidth || "0") > 0;
      const d0 = delay + 0.6 + i * step;
      if (stroked) {
        s.style.strokeDasharray = `${len}`;
        s.style.strokeDashoffset = `${len}`;
        s.getBoundingClientRect();
        s.style.transition = `stroke-dashoffset 0.9s cubic-bezier(.6,0,.2,1) ${d0}s`;
        requestAnimationFrame(() => (s.style.strokeDashoffset = "0"));
      }
      if (filled) {
        // outline first, then the fill arrives
        const fo = cs.fillOpacity;
        s.style.fillOpacity = "0";
        if (!stroked) {
          s.style.stroke = "currentColor";
          s.style.strokeWidth = "1.2";
          s.style.strokeDasharray = `${len}`;
          s.style.strokeDashoffset = `${len}`;
          s.style.transition = `stroke-dashoffset 0.8s cubic-bezier(.6,0,.2,1) ${d0}s, fill-opacity .5s ease ${d0 + 0.7}s, stroke-width .4s ease ${d0 + 1}s`;
          s.getBoundingClientRect();
          requestAnimationFrame(() => {
            s.style.strokeDashoffset = "0";
            s.style.fillOpacity = fo || "1";
            s.style.strokeWidth = "0";
          });
        } else {
          s.style.transition += `, fill-opacity .5s ease ${d0 + 0.7}s`;
          requestAnimationFrame(() => (s.style.fillOpacity = fo || "1"));
        }
      }
    });
  }, [svg]);
  useEffect(() => {
    const t = setTimeout(() => setGridOn(true), (delay + 0.05) * 1000);
    return () => clearTimeout(t);
  }, [delay]);
  return (
    <div className="relative h-full w-full">
      {grid && (
        <div
          className="svg-fill absolute inset-0 text-[#C9C5BA] transition-opacity duration-700"
          style={{ opacity: gridOn ? 1 : 0 }}
          dangerouslySetInnerHTML={{ __html: grid }}
        />
      )}
      <div ref={ref} className="svg-fill absolute inset-0" style={{ color: colour }} dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

// ---------- cards ----------

function CompanyCard({ card }: { card: Card }) {
  const d = card.data;
  const row = "grid grid-cols-[92px_1fr] gap-x-4 text-[14px] leading-snug";
  return (
    <Frame card={card} className="!overflow-visible">
      <Label>Company · from the source</Label>
      <div className="mt-2 font-display text-[40px] font-semibold leading-none tracking-[-0.02em]">{d.name}</div>
      <div className="mt-3 text-[17px] leading-snug text-ink/80">{d.oneLiner}</div>
      <div className="mt-4 space-y-2.5">
        <div className={row}><Label className="pt-[3px]">For</Label><div>{d.audience}</div></div>
        <div className={row}><Label className="pt-[3px]">Tone</Label><div>{(d.tone ?? []).join(" · ")}</div></div>
        {(d.facts ?? []).length > 0 && (
          <div className={row}>
            <Label className="pt-[3px]">Facts</Label>
            <ul className="space-y-1">
              {d.facts.map((f: string, i: number) => (
                <li key={i} className="relative pl-3 text-ink/85 before:absolute before:left-0 before:top-[8px] before:h-1 before:w-1 before:rounded-full before:bg-ink/40">{f}</li>
              ))}
            </ul>
          </div>
        )}
        {(d.taglineCandidates ?? []).length > 0 && (
          <div className={row}>
            <Label className="pt-[3px]">Taglines</Label>
            <ul className="space-y-1">
              {d.taglineCandidates.map((t: string, i: number) => (
                <li key={i} className="italic text-ink/80">“{t}”</li>
              ))}
            </ul>
          </div>
        )}
        <div className={row}>
          <Label className="pt-[3px]">Avoid</Label>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {(d.competitors ?? []).map((c: any) => (
              <span key={c.name} className="inline-flex items-center gap-1.5">
                {(c.colours ?? []).slice(0, 2).map((h: string) => (
                  <span key={h} className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: h }} />
                ))}
                <span className="text-ink/70">{c.name}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function PersonaCard({ card }: { card: Card }) {
  const d = card.data ?? {};
  const initials = String(d.name ?? "?").split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase();
  const col = d.colour || "#7C5CFF";
  const dark = lum(col) > 0.72;
  return (
    <Frame card={card}>
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[17px] font-semibold" style={{ background: col, color: dark ? "#111" : "#fff" }}>{initials}</div>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold leading-tight">{d.name}{d.age ? `, ${d.age}` : ""}{d.city ? ` · ${d.city}` : ""}</div>
          <div className="mt-0.5 text-[12.5px] leading-tight text-ink/60">{d.role}</div>
        </div>
      </div>
      {(d.loves ?? []).length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Label className="mr-0.5">Loves</Label>
          {d.loves.map((l: string) => (
            <span key={l} className="rounded-full bg-black/[.06] px-2 py-[2px] text-[11.5px] text-ink/80">{l}</span>
          ))}
        </div>
      )}
      {d.notices && (
        <div className="mt-3 border-l-2 pl-3 text-[13px] italic leading-snug text-ink/75" style={{ borderColor: col }}>“{d.notices}”</div>
      )}
    </Frame>
  );
}

function RefCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card} pad={false}>
      <div className="h-[150px] w-full overflow-hidden bg-fog">
        {d.imageUrl && <img src={d.imageUrl} className="h-full w-full object-cover" alt="" />}
      </div>
      <div className="p-3">
        <div className="text-[13px] font-medium leading-tight">{d.title}</div>
        <div className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-ink/60">{d.move}</div>
      </div>
    </Frame>
  );
}

function LedgerCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card}>
      <div className="flex items-baseline justify-between">
        <Label>{d.title ?? "Director's notes"}</Label>
        <Label>shared ledger · every agent reads this</Label>
      </div>
      <ol className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 text-[14px] leading-snug">
        {(d.notes ?? []).map((n: string, i: number) => (
          <li key={i} className="flex gap-3">
            <span className="font-mono text-[11px] opacity-50 pt-[3px]">{String(i + 1).padStart(2, "0")}</span>
            <span>{n}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function BriefCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card}>
      <div className="flex items-baseline justify-between">
        <Label>The brief</Label>
        <Label>{d.markSystem?.grid} grid</Label>
      </div>
      <div className="mt-3 font-display text-[44px] font-semibold leading-none tracking-[-0.025em]">{d.direction}</div>
      <div className="mt-3 text-[17px] leading-snug">{d.idea}</div>
      <div className="mt-4 flex gap-2">
        {(d.moodWords ?? []).map((w: string) => (
          <span key={w} className="rounded-full border border-ink/80 px-3 py-[3px] text-[12px]">
            {w}
          </span>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-[12.5px] leading-snug">
        <div>
          <Label>Mark</Label>
          <div className="mt-1">
            {d.markSystem?.primitive} · {d.markSystem?.strokeRule}
          </div>
        </div>
        <div>
          <Label>Type</Label>
          <div className="mt-1">{d.typeDirection}</div>
        </div>
        <div>
          <Label>Borrow</Label>
          <ul className="mt-1 space-y-0.5">
            {(d.movesToBorrow ?? []).slice(0, 3).map((m: string) => (
              <li key={m}>→ {m}</li>
            ))}
          </ul>
        </div>
        <div>
          <Label>Never</Label>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[#E8441C]">
            {(d.never ?? []).slice(0, 6).map((m: string) => (
              <span key={m} className="line-through decoration-1">
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function MarkCard({ card, verdict }: { card: Card; verdict?: Verdict }) {
  const d = card.data;
  return (
    <Frame card={card} verdict={verdict} pad={false}>
      <div className="flex items-center justify-between px-4 pt-3">
        <Label>{card.id.toUpperCase()}</Label>
        <Label>{d.name}</Label>
      </div>
      <div className="mx-auto mt-2 h-[236px] w-[236px]">
        {d.svg ? (
          <DrawSvg svg={d.svg} grid={d.gridSvg} />
        ) : (
          <div className="relative h-full w-full">
            <div className="svg-fill absolute inset-0 animate-pulse text-[#C9C5BA]" dangerouslySetInnerHTML={{ __html: d.gridSvg || "" }} />
            {d.drafting && <div className="absolute inset-x-0 bottom-2 text-center font-mono text-[10px] uppercase tracking-[0.08em] text-ink/45">drafting on the grid…</div>}
          </div>
        )}
      </div>
      <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between border-t border-hair px-4 py-3">
        <div className="max-w-[190px] font-mono text-[10px] leading-snug text-ink/60">{d.system}</div>
        <div className="flex items-end gap-2">
          {d.svg && [16, 32].map((s) => (
            <div key={s} className="svg-fill text-ink" style={{ width: s, height: s }} dangerouslySetInnerHTML={{ __html: d.smallSvg || d.svg }} />
          ))}
        </div>
      </div>
    </Frame>
  );
}

const loadedFonts = new Set<string>();
function useFont(family?: string, url?: string, weight?: number) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!family || !url) return;
    const key = family + weight;
    if (loadedFonts.has(key)) return setOk(true);
    const f = new FontFace(family, `url(${url})`, { weight: String(weight ?? 400) });
    f.load()
      .then((ff) => {
        document.fonts.add(ff);
        loadedFonts.add(key);
        setOk(true);
      })
      .catch(() => {});
  }, [family, url, weight]);
  return ok;
}

function TypeCard({ card }: { card: Card }) {
  const d = card.data;
  useFont(d.display, d.displayUrl, d.weight);
  useFont(d.text, d.textUrl, 400);
  return (
    <Frame card={card}>
      <div className="flex items-baseline justify-between">
        <Label>Wordmark · outlined</Label>
        <Label>
          {d.display} {d.weight} · {Math.round((d.tracking ?? 0) * 1000) / 10}% tracking
        </Label>
      </div>
      <div className="mt-4 flex h-[150px] items-center">
        {d.wordmarkSvg ? (
          <div className="svg-fill h-[110px] w-full text-ink" dangerouslySetInnerHTML={{ __html: d.wordmarkSvg }} />
        ) : (
          <motion.div
            className="text-[120px] leading-none"
            style={{ fontFamily: `'${d.display}', 'Inter Tight'`, fontWeight: d.weight, letterSpacing: `${d.tracking}em` }}
            initial={{ letterSpacing: "0.2em", opacity: 0 }}
            animate={{ letterSpacing: `${d.tracking}em`, opacity: 1 }}
            transition={{ duration: 1.4, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {d.wordmarkText}
          </motion.div>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4 border-t border-hair pt-4">
        {[
          ["Display", d.display, d.weight],
          ["Text", d.text, 400],
          ["Mono", d.mono, 400],
        ].map(([role, fam, w]) => (
          <div key={role as string}>
            <Label>{role}</Label>
            <div className="mt-1 text-[30px] leading-none" style={{ fontFamily: `'${fam}'`, fontWeight: w as number }}>
              Aa
            </div>
            <div className="mt-1 text-[12px] text-ink/70">{fam}</div>
          </div>
        ))}
      </div>
      {d.rationale && <div className="mt-4 text-[12.5px] leading-snug text-ink/70">{d.rationale}</div>}
    </Frame>
  );
}

function PhotoCard({ card, verdict }: { card: Card; verdict?: Verdict }) {
  const d = card.data;
  const src = d.treated || d.src;
  if (!src)
    return (
      <Frame card={card} pad={false} className="!bg-[#E9E7E0]">
        <div className="grain absolute inset-0 animate-pulse" />
        <div className="absolute inset-0 flex flex-col justify-end p-4">
          <Label>prompt · fal</Label>
          <div className="mt-1 line-clamp-4 font-mono text-[11px] leading-snug text-ink/70">{d.prompt}</div>
        </div>
      </Frame>
    );
  return (
    <Frame card={card} pad={false} className="bg-ink" verdict={verdict}>
      <motion.img
        key={src}
        src={src}
        alt=""
        className="h-full w-full object-cover"
        style={d.dither ? { imageRendering: "pixelated" } : undefined}
        initial={reduced ? false : { filter: "blur(22px) brightness(1.5) saturate(0.2)", opacity: 0.6 }}
        animate={d.developing ? { filter: "blur(14px) brightness(1.35) saturate(0.4)", opacity: 0.85 } : { filter: "blur(0px) brightness(1) saturate(1)", opacity: 1 }}
        transition={{ duration: 2.2, ease: [0.3, 0, 0.2, 1] }}
      />
      {!d.developing && !d.dither && <div className="grain pointer-events-none absolute inset-0" />}
      <div className="absolute bottom-2 left-2 rounded-[3px] bg-paper/90 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink/70">
        {d.dither ? "1-bit · Floyd–Steinberg" : d.developing ? "developing…" : d.label === "rejected" ? "raw · rejected" : d.label || "film · grain · graded"}
      </div>
    </Frame>
  );
}

function AssetCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card} pad={false}>
      <div className="flex h-[156px] items-center justify-center overflow-hidden" style={{ background: d.bg || "#EAE8E1" }}>
        {d.thumb ? (
          <img src={d.thumb} alt="" className="max-h-full max-w-full object-contain" />
        ) : d.svg ? (
          <div className="svg-fill h-[84px] w-[84px]" style={{ color: lum(d.bg || "#fff") > 0.45 ? "#141414" : "#F2F1EC" }} dangerouslySetInnerHTML={{ __html: d.svg }} />
        ) : (
          <div className="font-mono text-[10px] text-ink/40">{d.name}</div>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-hair px-3 py-2">
        <div className="truncate font-mono text-[10.5px]">{d.name}</div>
        {d.w && (
          <div className="font-mono text-[10px] text-ink/45">
            {d.w}×{d.h}
          </div>
        )}
      </div>
    </Frame>
  );
}

function NoteCard({ card }: { card: Card }) {
  const d = card.data;
  if (d.action === "download")
    return (
      <Frame card={card} className="!border-ink !bg-ink text-paper">
        <div className="flex h-full items-center justify-between">
          <div>
            <Label className="!text-paper/60">Kit ready</Label>
            <div className="mt-1 font-display text-[30px] font-semibold tracking-[-0.02em]">{d.text}</div>
          </div>
          {d.href && (
            <a href={d.href} className="rounded-full bg-paper px-5 py-2.5 text-[14px] font-medium text-ink">
              Download
            </a>
          )}
        </div>
      </Frame>
    );
  return (
    <Frame card={card}>
      <div className="text-[13px] leading-snug">{d.text}</div>
    </Frame>
  );
}

function LineupCard({ card, verdict }: { card: Card; verdict?: Verdict }) {
  const d = card.data;
  return (
    <Frame card={card}>
      <Label>{d.title || "Blind line-up · critic ranks A–D"}</Label>
      {d.items?.[0]?.text ? (
        <div className="mt-3 flex flex-col gap-2">
          {d.items.map((it: any) => (
            <div key={it.label} className={`flex gap-3 text-[13px] leading-snug ${it.rank === 1 ? "text-ink" : d.reason ? "text-ink/40" : "text-ink/80"}`}>
              <span className="w-4 font-mono text-[11px]">{it.label}</span>
              <span className={it.rank === 1 ? "font-medium" : ""}>{it.text}</span>
            </div>
          ))}
        </div>
      ) : (
      <div className="mt-3 grid grid-cols-4 gap-3">
        {(d.items ?? []).map((it: any) => (
          <div key={it.label}>
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-[4px] border border-hair bg-paper">
              {it.svg ? <div className="svg-fill h-3/4 w-3/4" dangerouslySetInnerHTML={{ __html: it.svg }} /> : it.imageUrl ? <img src={it.imageUrl} className="h-full w-full object-cover" alt="" /> : null}
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10.5px]">
              <span>{it.label}</span>
              {it.rank && <span className={it.ours ? "text-ink" : "text-ink/50"}>#{it.rank}{it.ours ? " ours" : ""}</span>}
            </div>
          </div>
        ))}
      </div>
      )}
    </Frame>
  );
}

export function lum(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// ---------- v2 cards ----------

function PaletteCard({ card }: { card: Card }) {
  const d = card.data;
  const cs: any[] = d.colours ?? d.palette ?? [];
  const cols = cs.length > 4 ? 2 : 1;
  return (
    <Frame card={card} pad={false}>
      <div className="flex h-full flex-col">
        <div className="flex items-baseline justify-between px-4 pb-2 pt-3">
          <Label>Palette</Label>
          <Label>{cs.length} colours</Label>
        </div>
        <div className="grid min-h-0 flex-1 gap-1.5 px-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridAutoRows: "1fr" }}>
          {cs.map((c, i) => (
            <motion.div
              key={c.hex + i}
              className="flex items-end justify-between rounded-[3px] p-2.5"
              style={{ background: c.hex, color: lum(c.hex) > 0.5 ? "#17171A" : "#F4F2EC", boxShadow: lum(c.hex) > 0.9 ? "inset 0 0 0 1px rgba(0,0,0,.1)" : undefined }}
              initial={reduced ? false : { opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.16, type: "spring", stiffness: 110, damping: 18 }}
            >
              <div className="min-w-0">
                <div className="font-ui text-[9.5px] uppercase tracking-[0.07em] opacity-65">{c.role}</div>
                <div className="truncate font-ui text-[13px] font-medium">{c.name}</div>
              </div>
              <div className="shrink-0 text-right font-mono text-[10px] leading-tight">
                <div>{String(c.hex).toUpperCase()}</div>
                {typeof c.contrast === "number" && <div className="opacity-70">{c.contrast.toFixed(1)}:1</div>}
              </div>
            </motion.div>
          ))}
        </div>
        <div className="px-4 pb-3 pt-2.5 font-ui text-[11.5px] leading-snug text-black/60">{d.rationale}</div>
      </div>
    </Frame>
  );
}

function ShotCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card} pad={false}>
      <div className="flex h-full flex-col">
        <div className="flex h-7 shrink-0 items-center gap-1.5 border-b border-black/[.07] bg-[#F5F5F4] px-2.5">
          <span className="h-[7px] w-[7px] rounded-full bg-black/15" />
          <span className="h-[7px] w-[7px] rounded-full bg-black/15" />
          <span className="h-[7px] w-[7px] rounded-full bg-black/15" />
          <span className="ml-2 truncate font-ui text-[10px] text-black/45">{d.src}</span>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden bg-[#EFEEEA]">{d.url ? <motion.img initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} src={d.url} alt="" className="h-full w-full object-cover object-top" /> : <div className="shimmer h-full w-full" />}</div>
        <div className="shrink-0 border-t border-black/[.07] px-3 py-2 font-ui text-[11.5px] font-medium">{d.title}</div>
      </div>
    </Frame>
  );
}

function DirectionCard({ card }: { card: Card }) {
  const d = card.data;
  const act = useContext(ActionsCtx);
  const [picked, setPicked] = useState(false);
  const chosen = d.chosen || picked;
  const pal: any[] = d.palette ?? [];
  return (
    <Frame card={card} pad={false} outline={chosen} className={d.chosen === false ? "opacity-70" : ""}>
      <div className="flex h-full flex-col">
        <div className="flex h-[76px] shrink-0">
          {pal.map((c, i) => (
            <motion.div key={c.hex + i} className="flex flex-1 items-end p-1.5" style={{ background: c.hex }} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.1 + i * 0.07 }}>
              <span className="font-mono text-[8.5px] uppercase" style={{ color: lum(c.hex) > 0.5 ? "#17171A" : "#F4F2EC", opacity: 0.7 }}>{pal.length <= 5 ? c.hex : ""}</span>
            </motion.div>
          ))}
        </div>
        <div className="flex min-h-0 flex-1 flex-col px-5 pt-4">
          <div className="flex items-center justify-between">
            <Label>Direction {String((d.index ?? 0) + 1).padStart(2, "0")}</Label>
            {chosen && <span className="font-ui flex items-center gap-1 rounded-full bg-[#0D99FF] px-2 py-[2px] text-[10px] font-medium text-white">✓ Chosen</span>}
          </div>
          <div className="mt-1.5 font-display text-[30px] font-semibold leading-[1.05] tracking-[-0.025em]">{d.name}</div>
          <div className="mt-2 font-ui text-[13px] leading-[1.4] text-black/80">{d.idea}</div>
          <div className="mt-3 font-ui text-[11.5px] leading-[1.45] text-black/50">{d.world}</div>
          <div className="mt-4 grid grid-cols-[64px_1fr] gap-y-2 font-ui text-[11.5px]">
            <Label className="pt-px">Type</Label>
            <div>{d.type?.display} <span className="text-black/45">· {d.type?.feel}</span></div>
            <Label className="pt-px">Logo</Label>
            <div>{d.logoIdea}</div>
            <Label className="pt-px">Imagery</Label>
            <div>{d.imagery?.kind} <span className="text-black/45">· {d.imagery?.recipe}</span></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {(d.graphics ?? []).slice(0, 4).map((g: string) => (
              <span key={g} className="rounded-[3px] bg-black/[.05] px-1.5 py-[2px] font-ui text-[10.5px] text-black/65">{g}</span>
            ))}
          </div>
          <div className="mt-auto flex items-center justify-between pb-4 pt-3">
            <div className="flex flex-wrap gap-x-2 font-ui text-[10.5px] text-[#C4361A]">
              {(d.never ?? []).slice(0, 3).map((n: string) => <span key={n} className="line-through decoration-1">{n}</span>)}
            </div>
            {!chosen && !act.readOnly && act.choose && (
              <button
                onClick={() => {
                  setPicked(true);
                  act.choose?.(d.index ?? 0);
                }}
                className="font-ui rounded-[5px] bg-[#0D99FF] px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#0A87E0]"
              >
                Choose
              </button>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function GenCard({ card }: { card: Card }) {
  const d = card.data;
  return (
    <Frame card={card} pad={false} className="!bg-[#ECEBE7]">
      {d.url ? (
        <motion.img
          key={d.url}
          src={d.url}
          alt={d.prompt}
          className="h-full w-full object-cover"
          initial={reduced ? false : { filter: "blur(22px) saturate(.3) brightness(1.3)", scale: 1.08 }}
          animate={d.developing ? { filter: "blur(16px) saturate(.4) brightness(1.25)", scale: 1.08 } : { filter: "blur(0px) saturate(1) brightness(1)", scale: 1 }}
          transition={{ duration: 1.8, ease: [0.3, 0, 0.2, 1] }}
        />
      ) : (
        <div className="shimmer h-full w-full" />
      )}
      {d.developing && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-ui flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] text-white backdrop-blur"><span className="h-1.5 w-1.5 animate-[blink_1s_infinite] rounded-full bg-white" />Developing</span>
        </div>
      )}
      <div className="font-ui absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-white">
        <div className="line-clamp-2 text-[11px] leading-snug opacity-95">{d.prompt}</div>
        <div className="mt-1 flex gap-2 text-[9.5px] uppercase tracking-[0.07em] opacity-60"><span>{d.job}</span><span>{String(d.model ?? "").split("/").pop()}</span></div>
      </div>
    </Frame>
  );
}

function LogoCard({ card, verdict }: { card: Card; verdict?: Verdict }) {
  const d = card.data;
  const killed = (verdict && !verdict.ok) || !!d.killed;
  const reason = typeof d.killed === "string" ? d.killed : verdict?.reason;
  const v: Verdict | undefined = verdict ?? (killed ? { ok: false, reason: reason ?? "", at: 0 } : undefined);
  return (
    <Frame card={card} pad={false} verdict={v}>
      <div className="flex items-center justify-between px-3.5 pt-3">
        <Label>{card.id.toUpperCase()}</Label>
        <Label>{d.name}</Label>
      </div>
      <div className="mx-auto mt-3 h-[170px] w-[170px]">
        {d.svg ? (
          <DrawSvg svg={d.svg} colour={killed ? "#9A9A9A" : "#1B1A17"} />
        ) : d.url ? (
          <img src={d.url} alt="" className="h-full w-full object-contain" />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center">
            <div className="shimmer absolute inset-4 rounded-full opacity-70" />
            <span className="font-ui relative text-[10px] uppercase tracking-[0.07em] text-black/45">drawing…</span>
          </div>
        )}
      </div>
      {d.svg && !killed && (
        <div className="absolute left-3.5 top-[52px] flex flex-col items-start gap-2">
          {[16, 24].map((s) => <div key={s} className="svg-fill" style={{ width: s, height: s }} dangerouslySetInnerHTML={{ __html: d.svg }} />)}
        </div>
      )}
    </Frame>
  );
}

function CompCard({ card }: { card: Card }) {
  const d = card.data;
  const act = useContext(ActionsCtx);
  const [pop, setPop] = useState<DOMRect | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <Frame card={card} pad={false} className="!bg-[#ECEBE7]">
      {d.url ? (
        <motion.img
          key={d.url}
          src={d.url}
          alt={d.name}
          className="h-full w-full object-cover"
          initial={reduced ? false : { filter: "blur(18px)", opacity: 0.6 }}
          animate={d.developing ? { filter: "blur(14px)", opacity: 0.8 } : { filter: "blur(0px)", opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.3, 0, 0.2, 1] }}
        />
      ) : (
        <div className="shimmer h-full w-full" />
      )}
      {d.developing && <div className="font-ui absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] text-white backdrop-blur"><span className="h-1.5 w-1.5 animate-[blink_1s_infinite] rounded-full bg-white" />Compositing</div>}
      <div className="font-ui absolute left-3 bottom-3 flex items-center gap-1.5 rounded-[4px] bg-black/60 px-2 py-1 text-[10.5px] text-white backdrop-blur transition-opacity group-hover:opacity-0">
        {d.name}{d.experiment ? <span className="opacity-60">· exp {d.experiment}</span> : null}
      </div>
      {!d.developing && d.url && (
        <div className="font-ui absolute bottom-3 left-3 right-3 flex items-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
          {!act.readOnly && act.fork && (
            <button ref={btn} onClick={() => setPop(btn.current!.getBoundingClientRect())} className="flex items-center gap-1.5 rounded-[5px] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-black shadow-md hover:bg-[#F2F2F2]">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3"><circle cx="3" cy="2.5" r="1.3"/><circle cx="3" cy="9.5" r="1.3"/><circle cx="9" cy="4.5" r="1.3"/><path d="M3 3.8v4.4M9 5.8c0 2-6 .8-6 2.4"/></svg>
              Fork
            </button>
          )}
          <a href={d.url} target="_blank" rel="noreferrer" className="rounded-[5px] bg-black/70 px-2.5 py-1.5 text-[11.5px] font-medium text-white backdrop-blur hover:bg-black/85">Open full size</a>
        </div>
      )}
      {pop && <ForkPopover anchor={pop} onClose={() => setPop(null)} onSubmit={(note) => act.fork?.(card.id, note)} />}
    </Frame>
  );
}

function ForkPopover({ anchor, onClose, onSubmit }: { anchor: DOMRect; onClose: () => void; onSubmit: (note: string) => Promise<void> | void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const W = 288;
  const left = Math.max(8, Math.min(innerWidth - W - 8, anchor.left));
  const top = anchor.top - 8 > 170 ? undefined : anchor.bottom + 8;
  return createPortal(
    <div className="ui fixed inset-0 z-[100]" onPointerDown={onClose}>
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute rounded-[10px] border border-line bg-panel p-3 shadow-[0_12px_40px_rgba(0,0,0,.5)]"
        style={{ left, width: W, ...(top !== undefined ? { top } : { bottom: innerHeight - anchor.top + 8 }) }}
      >
        <div className="text-[12px] font-semibold text-txt">Fork this composition</div>
        <div className="mt-0.5 text-[11px] text-dim">Starts a new branch that reuses everything so far.</div>
        <textarea
          ref={ref}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && note.trim()) {
              setBusy(true);
              Promise.resolve(onSubmit(note.trim())).finally(() => setBusy(false));
            }
          }}
          placeholder="What should change?"
          rows={3}
          className="mt-2.5 w-full resize-none rounded-[6px] border border-line bg-canvas px-2.5 py-2 text-[12px] text-txt outline-none placeholder:text-dimmer focus:border-sel"
        />
        <div className="mt-2.5 flex justify-end gap-1.5">
          <button onClick={onClose} className="rounded-[6px] px-2.5 py-1.5 text-[12px] text-dim hover:bg-hover">Cancel</button>
          <button
            disabled={!note.trim() || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSubmit(note.trim());
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-[6px] bg-sel px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-40"
          >
            {busy ? "Forking…" : "Fork"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ChatCard({ card }: { card: Card }) {
  const d = card.data;
  const me = d.from === "user";
  return (
    <Frame card={card} className={me ? "!bg-[#0D99FF]" : ""}>
      <div className={me ? "text-white" : ""}>
      <Label className={me ? "!text-white/70" : ""}>{me ? "You" : "Art Director"}</Label>
      <div className="mt-1.5 font-ui text-[13px] leading-snug">{d.text}</div>
      </div>
    </Frame>
  );
}

function CardViewInner({ card, verdict }: { card: Card; verdict?: Verdict }) {
  switch (card.kind) {
    case "company":
      return <CompanyCard card={card} />;
    case "persona":
      return <PersonaCard card={card} />;
    case "ref":
      return <RefCard card={card} />;
    case "brief":
      return <BriefCard card={card} />;
    case "ledger":
      return <LedgerCard card={card} />;
    case "mark":
      return <MarkCard card={card} verdict={verdict} />;
    case "type":
      return <TypeCard card={card} />;
    case "palette":
      return <PaletteCard card={card} />;
    case "photo":
      return <PhotoCard card={card} verdict={verdict} />;
    case "asset":
      return <AssetCard card={card} />;
    case "lineup":
      return <LineupCard card={card} verdict={verdict?.ok ? undefined : verdict} />;
    case "shot":
      return <ShotCard card={card} />;
    case "direction":
      return <DirectionCard card={card} />;
    case "gen":
      return <GenCard card={card} />;
    case "logo":
      return <LogoCard card={card} verdict={verdict} />;
    case "comp":
      return <CompCard card={card} />;
    case "chat":
      return <ChatCard card={card} />;
    default:
      return <NoteCard card={card} />;
  }
}

export const CardView = memo(CardViewInner);
