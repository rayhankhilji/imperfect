import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { AGENTS, type AgentId, type RunEvent } from "../shared/types";
import { Board } from "./Board";
import { fakeScript } from "./fake";
import { useRun } from "./useRun";

export function App() {
  const path = location.pathname;
  const m = path.match(/^\/r\/([\w-]+)/);
  if (m) return <RunPage runId={m[1]} />;
  if (path.startsWith("/demo")) return <RunPage demo />;
  return <Home />;
}

export function Logo({ className = "" }: { className?: string }) {
  // placeholder until Imperfect brands itself: an open ring and one module
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 240 240" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="30">
        <path d="M 120 36 A 84 84 0 1 1 47.25 78" />
        <rect x="30" y="30" width="44" height="44" fill="currentColor" stroke="none" />
      </svg>
      <span className="font-display text-[17px] font-semibold tracking-[-0.02em]">imperfect</span>
    </span>
  );
}

function Home() {
  const [link, setLink] = useState("");
  const [mode, setMode] = useState<"fresh" | "extract">("fresh");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: link.trim(), mode }) });
      if (!r.ok) throw new Error(await r.text());
      const { runId } = (await r.json()) as { runId: string };
      location.href = `/r/${runId}`;
    } catch (e: any) {
      setErr(e.message || "Could not start the run.");
      setBusy(false);
    }
  };
  return (
    <div className="board-bg flex min-h-screen flex-col" style={{ backgroundSize: "24px 24px" }}>
      <header className="flex h-14 items-center justify-between border-b border-hair px-6">
        <Logo />
        <a href="/demo" className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink/60 hover:text-ink">
          Watch a run →
        </a>
      </header>
      <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col justify-center px-6 pb-24">
        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink/50">A brand team that never asks you a question</div>
        <h1 className="mt-4 font-display text-[64px] font-semibold leading-[0.98] tracking-[-0.035em] md:text-[84px]">
          one link in.
          <br />a whole identity out.
        </h1>
        <p className="mt-6 max-w-[560px] text-[18px] leading-snug text-ink/70">
          Agents research the company, set a direction from real references, draw the mark as geometry, pick type and colour, shoot the photography and critique every piece. You watch it happen.
        </p>
        <form onSubmit={go} className="mt-10">
          <div className="flex items-stretch overflow-hidden rounded-[8px] border border-ink bg-paper-2 shadow-[0_1px_0_rgba(20,20,20,.04)]">
            <input
              autoFocus
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="github.com/you/repo  or  yourcompany.com"
              className="min-w-0 flex-1 bg-transparent px-5 py-4 font-mono text-[15px] outline-none placeholder:text-ink/35"
            />
            <button disabled={busy} className="bg-ink px-7 text-[15px] font-medium text-paper transition-opacity disabled:opacity-60">
              {busy ? "Starting…" : "Go"}
            </button>
          </div>
          <div className="mt-4 flex items-center gap-5 text-[13px]">
            {(["fresh", "extract"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer items-center gap-2">
                <span className={`inline-block h-3.5 w-3.5 rounded-full border border-ink ${mode === m ? "bg-ink" : ""}`} />
                <input type="radio" className="hidden" checked={mode === m} onChange={() => setMode(m)} />
                <span className="font-medium">{m === "fresh" ? "Fresh" : "Extract"}</span>
                <span className="text-ink/55">{m === "fresh" ? "start every visual from zero" : "refine your existing colours and logo"}</span>
              </label>
            ))}
          </div>
          {err && <div className="mt-4 font-mono text-[12px] text-[#D7261E]">{err}</div>}
        </form>
      </main>
      <Gallery />
      <footer className="flex items-center justify-between border-t border-hair px-6 py-4 font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink/45">
        <span>Claude · fal · Firecrawl · Cloudflare</span>
        <span>MCP: /mcp</span>
      </footer>
    </div>
  );
}

interface RunSummary {
  runId: string;
  name: string;
  link: string;
  identity?: string;
  direction?: string;
  at: number;
}

function Gallery() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  useEffect(() => {
    fetch("/api/runs")
      .then((r) => (r.ok ? (r.json() as Promise<RunSummary[]>) : []))
      .then(setRuns)
      .catch(() => {});
  }, []);
  if (!runs.length) return null;
  return (
    <section className="mx-auto w-full max-w-[1280px] px-6 pb-20">
      <div className="mb-4 flex items-baseline justify-between border-b border-ink/80 pb-3">
        <span className="font-display text-[22px] font-medium tracking-[-0.02em]">Made by the team</span>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink/50">{runs.length} brands · every one replayable</span>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {runs.map((r) => (
          <a key={r.runId} href={`/r/${r.runId}?replay=1&speed=4`} className="group block">
            <div className="aspect-[3/2] overflow-hidden rounded-[6px] border border-hair bg-paper-2">
              {r.identity && <img src={r.identity} alt={`${r.name} identity sheet`} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-[15px] font-medium">{r.name}</span>
              <span className="font-mono text-[10.5px] text-ink/50">{r.direction}</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

function RunPage({ runId, demo }: { runId?: string; demo?: boolean }) {
  const params = new URLSearchParams(location.search);
  const [speed, setSpeed] = useState(Number(params.get("speed") || (demo ? 1 : 1)));
  const replay = params.get("replay") === "1";
  const script = useMemo(() => (demo ? fakeScript : undefined), [demo]);
  const { view, restart } = useRun({ runId, replay, speed, script });
  const [follow, setFollow] = useState(true);
  const [showLog, setShowLog] = useState(true);
  const done = view.status === "done";
  const zip = runId ? `/a/${runId}/brand-kit.zip` : undefined;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-paper">
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-6 border-b border-hair bg-paper px-5">
        <a href="/">
          <Logo />
        </a>
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span className="truncate font-mono text-[12px] text-ink/70">{view.input?.link ?? (runId ? `run ${runId}` : "")}</span>
          {view.input?.mode && <span className="rounded-full border border-hair px-2 py-[1px] font-mono text-[10px] uppercase tracking-[0.08em] text-ink/60">{view.input.mode}</span>}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-ink/60">{view.status === "error" ? <span className="text-[#D7261E]">error</span> : view.stage || "waiting"}</span>
          <span className="w-9 text-right tabular-nums">{Math.round(view.pct)}%</span>
        </div>
        {(replay || demo) && (
          <div className="flex items-center overflow-hidden rounded-full border border-hair font-mono text-[11px]">
            {[1, 4].map((s) => (
              <button key={s} onClick={() => setSpeed(s)} className={`px-2.5 py-1 ${speed === s ? "bg-ink text-paper" : "text-ink/60"}`}>
                {s}×
              </button>
            ))}
            <button onClick={restart} className="border-l border-hair px-2.5 py-1 text-ink/60 hover:text-ink">
              ↺
            </button>
          </div>
        )}
        {!follow && (
          <button onClick={() => setFollow(true)} className="rounded-full border border-ink px-3 py-1 font-mono text-[11px]">
            Follow
          </button>
        )}
        {done && runId && !replay && (
          <a href={`/r/${runId}?replay=1&speed=4`} className="rounded-full border border-hair px-3 py-1 font-mono text-[11px] text-ink/70 hover:text-ink">
            Replay 4×
          </a>
        )}
        {done && zip && (
          <motion.a initial={{ opacity: 0 }} animate={{ opacity: 1 }} href={zip} className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-paper">
            Download kit
          </motion.a>
        )}
        {done && runId && <McpButton runId={runId} />}
        <div className="absolute bottom-[-1px] left-0 h-[2px] bg-ink transition-[width] duration-700" style={{ width: `${view.pct}%` }} />
      </header>
      <div className="relative min-h-0 flex-1">
        <Board view={view} follow={follow} setFollow={setFollow} />
        <Roster view={view} />
        {showLog ? <Log events={view.log} onClose={() => setShowLog(false)} /> : (
          <button onClick={() => setShowLog(true)} className="absolute bottom-4 right-4 rounded-full border border-hair bg-paper-2 px-3 py-1 font-mono text-[11px]">Log</button>
        )}
        {view.error && (
          <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-[6px] border border-[#D7261E] bg-paper-2 px-4 py-2 font-mono text-[12px] text-[#D7261E]">{view.error}</div>
        )}
      </div>
    </div>
  );
}

function McpButton({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const cmd = `claude mcp add --transport http imperfect ${location.origin}/mcp`;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="rounded-full border border-ink px-4 py-1.5 text-[13px] font-medium">
        Connect MCP
      </button>
      {open && (
        <div className="absolute right-0 top-10 w-[460px] rounded-[8px] border border-ink bg-paper-2 p-4 shadow-[0_10px_30px_rgba(20,20,20,.12)]">
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink/50">1 · add the server</div>
          <pre className="mt-1.5 overflow-x-auto rounded-[4px] bg-ink p-2.5 font-mono text-[11.5px] text-paper">{cmd}</pre>
          <div className="mt-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink/50">2 · ask your agent</div>
          <pre className="mt-1.5 overflow-x-auto rounded-[4px] bg-ink p-2.5 font-mono text-[11.5px] text-paper">install imperfect run {runId} into this repo</pre>
        </div>
      )}
    </div>
  );
}

function Roster({ view }: { view: View }) {
  const active = Object.keys(view.cursors) as AgentId[];
  return (
    <div className="pointer-events-none absolute bottom-4 left-4 flex flex-col gap-1 rounded-[8px] border border-hair bg-paper-2/95 p-3 backdrop-blur">
      <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink/50">The team</div>
      {(Object.keys(AGENTS) as AgentId[]).map((id) => {
        const on = active.includes(id);
        const c = view.cursors[id];
        const recent = c && view.t - c.lastAt < 3;
        return (
          <div key={id} className={`flex items-center gap-2 text-[12px] transition-opacity ${on ? "opacity-100" : "opacity-35"}`}>
            <span className={`inline-block h-2 w-2 rounded-full ${recent && view.status === "running" ? "animate-pulse" : ""}`} style={{ background: AGENTS[id].colour }} />
            <span className="w-[96px]">{AGENTS[id].name}</span>
          </div>
        );
      })}
    </div>
  );
}

function Log({ events, onClose }: { events: RunEvent[]; onClose: () => void }) {
  const lines = events.filter((e) => e.type === "think" || e.type === "verdict" || e.type === "stage").slice(-14);
  return (
    <div className="absolute bottom-4 right-4 w-[340px] rounded-[8px] border border-hair bg-paper-2/95 p-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink/50">Log</span>
        <button onClick={onClose} className="font-mono text-[10px] text-ink/40 hover:text-ink">
          hide
        </button>
      </div>
      <div className="flex flex-col gap-1 font-mono text-[10.5px] leading-snug">
        {lines.map((e, i) => (
          <div key={(e.seq ?? 0) + "-" + i} className="flex gap-2">
            <span className="w-9 shrink-0 tabular-nums text-ink/35">{e.t.toFixed(1)}</span>
            {e.type === "stage" ? (
              <span className="text-ink">— {e.stage}</span>
            ) : e.type === "verdict" ? (
              <span style={{ color: e.ok ? "#141414" : "#D7261E" }}>
                critic: {e.ok ? "approve" : "kill"} {e.card} · {e.reason}
              </span>
            ) : e.type === "think" ? (
              <span>
                <span style={{ color: AGENTS[e.agent].colour }}>{AGENTS[e.agent].name.toLowerCase()}</span> <span className="text-ink/70">{e.text}</span>
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

type View = ReturnType<typeof useRun>["view"];
