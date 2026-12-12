import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Card } from "../shared/types";
import type { Verdict } from "./reduce";

const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`font-mono text-[10px] uppercase tracking-[0.08em] text-ink/50 ${className}`}>{children}</div>;
}

function Frame({ card, children, pad = true, verdict, className = "" }: { card: Card; children: React.ReactNode; pad?: boolean; verdict?: Verdict; className?: string }) {
  const killed = verdict && !verdict.ok;
  return (
    <motion.div
      className="absolute"
      style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 120, damping: 20 }}
    >
      <motion.div
        className={`relative h-full w-full overflow-hidden rounded-[6px] border bg-paper-2 ${pad ? "p-5" : ""} ${className} ${verdict?.ok ? "border-ink" : "border-hair"}`}
        animate={{ opacity: killed ? 0.38 : 1 }}
        transition={{ duration: 0.6, delay: killed ? 0.5 : 0 }}
      >
        {children}
      </motion.div>
      {verdict && <VerdictMark v={verdict} w={card.w} h={card.h} />}
    </motion.div>
  );
}

function VerdictMark({ v, w, h }: { v: Verdict; w: number; h: number }) {
  if (v.ok)
    return (
      <motion.div
        className="absolute -bottom-9 left-0 right-0 flex items-start gap-2 font-mono text-[11px] leading-snug text-ink"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <span className="mt-[3px] inline-block h-[7px] w-[7px] shrink-0 rounded-full bg-[var(--critic)]" style={{ background: "#141414" }} />
        <span>
          <b className="font-medium">Approved.</b> {v.reason}
        </span>
      </motion.div>
    );
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 overflow-visible" width={w} height={h}>
        <motion.line
          x1={-10}
          y1={-10}
          x2={w + 10}
          y2={h + 10}
          stroke="#E8441C"
          strokeWidth={1.25}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: [0.7, 0, 0.3, 1] }}
        />
      </svg>
      <motion.div
        className="absolute -bottom-9 left-0 right-0 font-mono text-[11px] leading-snug text-[#E8441C]"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
      >
        Killed. {v.reason}
      </motion.div>
    </>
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
  return (
    <Frame card={card}>
      <Label>Company · from the source</Label>
      <div className="mt-3 font-display text-[40px] font-semibold leading-none tracking-[-0.02em]">{d.name}</div>
      <div className="mt-3 max-w-[520px] text-[17px] leading-snug text-ink/80">{d.oneLiner}</div>
      <div className="mt-5 grid grid-cols-[110px_1fr] gap-y-2 text-[13px]">
        <Label className="pt-[2px]">For</Label>
        <div>{d.audience}</div>
        <Label className="pt-[2px]">Tone</Label>
        <div>{(d.tone ?? []).join(" · ")}</div>
        <Label className="pt-[2px]">Avoid</Label>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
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

function PaletteCard({ card }: { card: Card }) {
  const d = card.data;
  const cs: any[] = d.colours ?? [];
  return (
    <Frame card={card} pad={false}>
      <div className="px-5 pt-4">
        <Label>Palette · one accent</Label>
      </div>
      <div className="mt-3 flex flex-col gap-[6px] px-5">
        {cs.map((c, i) => (
          <motion.div
            key={c.hex + i}
            className="flex h-[104px] items-end justify-between rounded-[4px] p-3"
            style={{ background: c.hex, color: lum(c.hex) > 0.45 ? "#141414" : "#F2F1EC", boxShadow: c.role === "paper" ? "inset 0 0 0 1px rgba(20,20,20,.12)" : undefined }}
            initial={reduced ? false : { opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.25 + i * 0.28, type: "spring", stiffness: 90, damping: 16 }}
          >
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] opacity-70">{c.role}</div>
              <div className="mt-0.5 text-[15px] font-medium">{c.name}</div>
            </div>
            <div className="text-right font-mono text-[11px] leading-tight">
              <div>{c.hex.toUpperCase()}</div>
              {c.role !== "paper" && c.role !== "fog" && <div className="opacity-70">{c.contrast?.toFixed(1)}:1 {c.contrast >= 7 ? "AAA" : c.contrast >= 4.5 ? "AA" : c.contrast >= 3 ? "AA large" : ""}</div>}
            </div>
          </motion.div>
        ))}
      </div>
      {d.rationale && <div className="px-5 pt-3 text-[12.5px] leading-snug text-ink/70">{d.rationale}</div>}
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

export function CardView({ card, verdict }: { card: Card; verdict?: Verdict }) {
  switch (card.kind) {
    case "company":
      return <CompanyCard card={card} />;
    case "ref":
      return <RefCard card={card} />;
    case "brief":
      return <BriefCard card={card} />;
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
    default:
      return <NoteCard card={card} />;
  }
}

export function lum(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
