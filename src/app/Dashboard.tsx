import { useEffect, useRef, useState } from "react";
import { browserId } from "../shared/types";
import { Mark } from "./Landing";
import { navigate } from "./nav";

interface Project {
  root: string;
  title: string;
  name?: string;
  cover?: string;
  created: number;
  lastRun: number;
  latest: string;
  runs: { id: string; parent?: string; note?: string; created?: number; status?: string }[];
}

const ago = (t: number) => {
  const s = Math.max(1, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

export function Dashboard() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    document.title = "Projects · Imperfect";
    fetch(`/api/projects?uid=${encodeURIComponent(browserId())}`)
      .then((r) => r.json())
      .then((j: any) => setProjects(j.projects ?? []))
      .catch(() => setProjects([]));
  }, []);

  return (
    <div className="ui flex h-screen bg-[#0E0E0F] text-[#F2F0EA]" style={{ fontSize: 13 }}>
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-white/[.07] px-3 py-4">
        <a href="/" className="mb-6 flex items-center gap-2.5 px-2 text-[#F2F0EA]">
          <Mark size={18} />
          <span className="font-display text-[17px] font-medium tracking-[-0.02em]">imperfect</span>
        </a>
        <button onClick={() => setAdding(true)} className="mb-4 flex h-8 items-center gap-2 rounded-[8px] bg-white px-3 text-[13px] font-medium text-black hover:bg-[#e6e6e6]">
          <span className="text-[16px] leading-none">+</span> New brand
        </button>
        <nav className="space-y-0.5 text-[13px]">
          <div className="flex items-center justify-between rounded-[6px] bg-white/[.07] px-2.5 py-1.5 text-white">
            Projects <span className="text-[11px] text-white/40">{projects?.length ?? ""}</span>
          </div>
          <a href="/demo" className="block rounded-[6px] px-2.5 py-1.5 text-white/50 hover:bg-white/[.05] hover:text-white">Live demo</a>
          <a href="/#gallery" className="block rounded-[6px] px-2.5 py-1.5 text-white/50 hover:bg-white/[.05] hover:text-white">Gallery</a>
        </nav>
      </aside>

      <main className="scroll-thin min-w-0 flex-1 overflow-y-auto px-10 py-8">
        <div className="mx-auto max-w-[1100px]">
          <div className="mb-7 flex items-end justify-between">
            <h1 className="font-display text-[26px] font-medium tracking-[-0.025em]">Projects</h1>
            {!!projects?.length && <span className="text-[12px] text-white/40">Sorted by last edited</span>}
          </div>

          {projects === null && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
              {[0, 1, 2].map((i) => <div key={i} className="aspect-[4/3.1] animate-pulse rounded-[12px] bg-white/[.04]" />)}
            </div>
          )}

          {projects && projects.length === 0 && (
            <div className="flex flex-col items-center rounded-[16px] border border-dashed border-white/[.12] px-6 py-24 text-center">
              <div className="mb-6 flex -space-x-3">
                {[12, 200, 330].map((h, i) => (
                  <span key={i} className="h-14 w-14 rounded-[14px] border-2 border-[#0E0E0F] shadow-lg" style={{ background: `linear-gradient(135deg, hsl(${h} 70% 62%), hsl(${h + 40} 60% 38%))`, transform: `rotate(${(i - 1) * 7}deg)` }} />
                ))}
              </div>
              <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">Your first brand starts with a link</h2>
              <p className="mt-2 max-w-[380px] text-[14px] leading-relaxed text-white/50">Paste a site or a reference and a team of agents will build a full identity live, then branch it however you like.</p>
              <button onClick={() => setAdding(true)} className="mt-7 h-9 rounded-[9px] bg-white px-5 text-[13px] font-medium text-black hover:bg-[#e6e6e6]">New brand</button>
            </div>
          )}

          {!!projects?.length && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-5 gap-y-7">
              {projects.map((p) => {
                const n = p.runs.length;
                const h = hue(p.root);
                return (
                  <a key={p.root} href={`/r/${p.latest}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate(`/r/${p.latest}`); }} className="group block">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] border border-white/[.08] bg-[#17171A] transition group-hover:border-white/25 group-hover:shadow-[0_10px_30px_rgba(0,0,0,.5)]" style={p.cover ? undefined : { background: `linear-gradient(135deg, hsl(${h} 45% 22%), hsl(${h + 50} 40% 12%))` }}>
                      {p.cover ? <img src={p.cover} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <span className="absolute inset-0 flex items-center justify-center text-white/30"><Mark size={34} /></span>}
                    </div>
                    <div className="mt-2.5 px-0.5">
                      <div className="truncate text-[14px] font-medium">{p.name || p.title}</div>
                      <div className="mt-0.5 text-[12px] text-white/45">{n} {n === 1 ? "branch" : "branches"} · {ago(p.lastRun)}</div>
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {adding && <Onboarding onClose={() => setAdding(false)} />}
    </div>
  );
}

const FEELS = ["Playful colour", "Quiet & editorial", "Raw & technical", "Warm & human", "Loud & graphic", "Archival / analog", "Soft & dreamy", "Precise & Swiss", "Weird & surprising"];
const split = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

function Onboarding({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [links, setLinks] = useState("");
  const [feel, setFeel] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), [step]);

  const go = async () => {
    const ls = split(links);
    if (!ls.length) {
      setStep(0);
      return setErr("Add at least one link to start.");
    }
    setBusy(true);
    setErr("");
    const text = [feel.length ? `Feel: ${feel.join(", ")}.` : "", note.trim()].filter(Boolean).join(" ");
    try {
      const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ links: ls, note: text || undefined, uid: browserId() }) });
      if (!r.ok) throw new Error(await r.text());
      navigate(`/r/${((await r.json()) as { runId: string }).runId}`);
    } catch (e: any) {
      setErr(e.message || "Could not start.");
      setBusy(false);
    }
  };
  const next = () => {
    if (step === 0 && !split(links).length) return setErr("Paste a link, or several separated by spaces.");
    setErr("");
    step < 2 ? setStep(step + 1) : go();
  };
  const toggle = (f: string) => setFeel(feel.includes(f) ? feel.filter((x) => x !== f) : feel.length < 3 ? [...feel, f] : feel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="w-[560px] max-w-[92vw] rounded-[16px] border border-white/10 bg-[#161618] p-7 shadow-[0_30px_80px_rgba(0,0,0,.6)]">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`h-1 w-8 rounded-full transition-colors ${i <= step ? "bg-white" : "bg-white/15"}`} />)}</div>
          <button onClick={onClose} className="text-[12px] text-white/40 hover:text-white">Esc</button>
        </div>

        {step === 0 && (
          <>
            <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">What is it about?</h2>
            <p className="mb-4 mt-1 text-[13px] text-white/50">Paste one or more links: the product, a reference, a competitor.</p>
            <input ref={ref} value={links} onChange={(e) => setLinks(e.target.value)} onKeyDown={(e) => e.key === "Enter" && next()} placeholder="acme.com, are.na/channel, …" className="h-11 w-full rounded-[10px] border border-white/10 bg-black/30 px-3.5 text-[14px] outline-none placeholder:text-white/25 focus:border-white/40" />
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">What should it feel like?</h2>
            <p className="mb-4 mt-1 text-[13px] text-white/50">Pick up to three. {feel.length}/3</p>
            <div className="flex flex-wrap gap-2">
              {FEELS.map((f) => (
                <button key={f} onClick={() => toggle(f)} className={`rounded-full border px-3.5 py-1.5 text-[13px] transition ${feel.includes(f) ? "border-white bg-white text-black" : "border-white/15 text-white/70 hover:border-white/40 hover:text-white"}`}>{f}</button>
              ))}
            </div>
            <input ref={ref} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && next()} placeholder="Anything else? (optional)" className="mt-4 h-10 w-full rounded-[10px] border border-white/10 bg-black/30 px-3.5 text-[13px] outline-none placeholder:text-white/25 focus:border-white/40" />
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">Ready when you are</h2>
            <p className="mb-4 mt-1 text-[13px] text-white/50">The team will research, explore directions and build live. You can branch any result.</p>
            <div className="space-y-1.5 rounded-[10px] border border-white/10 bg-black/20 p-3.5 text-[13px] text-white/70">
              <div className="truncate"><span className="text-white/35">Links </span>{split(links).join(", ")}</div>
              <div><span className="text-white/35">Feel </span>{feel.join(", ") || "Surprise me"}{note.trim() ? ` · ${note.trim()}` : ""}</div>
            </div>
          </>
        )}

        {err && <div className="mt-3 text-[12px] text-[#FF7A5C]">{err}</div>}
        <div className="mt-6 flex items-center justify-between">
          <button onClick={() => (step ? setStep(step - 1) : onClose())} className="text-[13px] text-white/45 hover:text-white">{step ? "Back" : "Cancel"}</button>
          <div className="flex items-center gap-4">
            {step === 1 && <button onClick={() => { setFeel([]); setNote(""); setStep(2); }} className="text-[13px] text-white/45 hover:text-white">Skip</button>}
            <button ref={step === 2 ? (ref as any) : undefined} disabled={busy} onClick={next} className="h-9 rounded-[9px] bg-white px-5 text-[13px] font-medium text-black hover:bg-[#e6e6e6] disabled:opacity-50">{step === 2 ? (busy ? "Starting…" : "Build brand") : "Continue"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
