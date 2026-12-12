import { browserId } from "../shared/types";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Board } from "./Board";
import { DirectorDrawer } from "./Director";
import { fakeScript } from "./fake";
import { useRun } from "./useRun";

interface RunSummary {
  runId: string;
  name: string;
  link: string;
  identity?: string;
  direction?: string;
  at: number;
}

export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 240 240" width={size} height={size}>
      <rect x="36" y="36" width="168" height="168" fill="none" stroke="currentColor" strokeWidth="24" />
      <circle cx="132" cy="120" r="36" fill="currentColor" />
    </svg>
  );
}

const split = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

export function Landing() {
  const [links, setLinks] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [brief, setBrief] = useState("");
  const [showBrief, setShowBrief] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const commit = (s = draft) => {
    const add = split(s).filter((l) => !links.includes(l));
    if (add.length) setLinks([...links, ...add]);
    setDraft("");
  };
  const build = async (b = brief, ls = links) => {
    const all = [...ls, ...split(draft)];
    if (!all.length) return setErr("Add at least one link first.");
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ links: all, brief: b.trim() || undefined, uid: browserId() }) });
      if (!r.ok) throw new Error(await r.text());
      const { runId } = (await r.json()) as { runId: string };
      location.href = `/r/${runId}`;
    } catch (e: any) {
      setErr(e.message || "Could not start the run.");
      setBusy(false);
    }
  };

  return (
    <div className="ui min-h-screen bg-[#0E0E0F] text-[#F2F0EA]" style={{ fontSize: 14, lineHeight: 1.5 }}>
      <nav className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-6">
        <a href="/" className="flex items-center gap-2.5 text-[#F2F0EA]">
          <Mark size={20} />
          <span className="font-display text-[19px] font-medium tracking-[-0.02em]">imperfect</span>
        </a>
        <div className="flex items-center gap-1 text-[13px] text-white/60">
          <a href="/projects" className="rounded-[7px] px-3 py-1.5 hover:bg-white/[.06] hover:text-white">Projects</a>
          <a href="#gallery" className="rounded-[7px] px-3 py-1.5 hover:bg-white/[.06] hover:text-white">Gallery</a>
          <a href="/demo" className="rounded-[7px] px-3 py-1.5 hover:bg-white/[.06] hover:text-white">Live demo</a>
          <a href="#how" className="rounded-[7px] px-3 py-1.5 hover:bg-white/[.06] hover:text-white">How it works</a>
          <button onClick={() => setDrawer(true)} className="ml-2 rounded-[8px] bg-white px-3.5 py-1.5 font-medium text-black hover:bg-[#e6e6e6]">Talk to the Director</button>
        </div>
      </nav>

      <header className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[640px]" style={{ background: "radial-gradient(60% 60% at 50% 0%, rgba(232,68,28,.16), transparent 70%)" }} />
        <div className="relative mx-auto max-w-[1100px] px-6 pb-14 pt-20 text-center">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] py-1 pl-1.5 pr-3 text-[12px] text-white/70">
            <span className="flex items-center gap-1 rounded-full bg-[#2D3BF5] px-2 py-0.5 text-[10.5px] font-semibold text-white">NEW</span>
            Brand identities for startups, made by agents you can watch
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mt-7 font-display text-[clamp(52px,9.2vw,116px)] font-medium leading-[0.96] tracking-[-0.045em]">
            One link.
            <br />
            <span className="text-white/40">A whole identity.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mx-auto mt-7 max-w-[640px] text-[19px] leading-[1.45] text-white/60">
            Paste your startup's site or repo. A studio of AI designers researches your market, proposes three directions, draws the logo, makes the imagery and composes a full brand board and kit while you watch their cursors move. Then your coding agent pulls it into your repo.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="mx-auto mt-10 max-w-[760px] text-left">
            <div className="rounded-[16px] border border-white/12 bg-[#18181A] p-2 shadow-[0_30px_80px_rgba(0,0,0,.55),0_0_0_1px_rgba(255,255,255,.03)] focus-within:border-white/30">
              <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-1 pt-2" onClick={() => input.current?.focus()}>
                {links.map((l) => (
                  <motion.span key={l} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.07] py-1 pl-3 pr-2 text-[13px]">
                    <span className="max-w-[260px] truncate">{l.replace(/^https?:\/\//, "")}</span>
                    <button onClick={(e) => (e.stopPropagation(), setLinks(links.filter((x) => x !== l)))} className="flex h-4 w-4 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white">×</button>
                  </motion.span>
                ))}
                <input
                  ref={input}
                  autoFocus
                  value={draft}
                  onChange={(e) => (/[\s,]$/.test(e.target.value) ? commit(e.target.value) : setDraft(e.target.value))}
                  onPaste={(e) => {
                    const t = e.clipboardData.getData("text");
                    if (/[\s,]/.test(t.trim())) {
                      e.preventDefault();
                      commit(t);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      draft.trim() ? commit() : links.length && build();
                    }
                    if (e.key === "Backspace" && !draft && links.length) setLinks(links.slice(0, -1));
                  }}
                  onBlur={() => draft.trim() && commit()}
                  placeholder={links.length ? "Add another link" : "github.com/you/repo, yourcompany.com, a Figma or Notion link"}
                  className="min-w-[200px] flex-1 bg-transparent px-1 py-2 text-[16px] text-white outline-none placeholder:text-white/35"
                />
              </div>
              {showBrief && (
                <motion.textarea initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 84 }} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Optional brief: who is it for, how should it feel, what must it never look like?" className="mx-2.5 mb-1 mt-1 block w-[calc(100%-20px)] resize-none rounded-[10px] border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-white outline-none placeholder:text-white/30 focus:border-white/30" />
              )}
              <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-1.5">
                <div className="flex items-center gap-1.5">
                  <button onClick={() => setShowBrief(!showBrief)} className={`rounded-[8px] px-2.5 py-1.5 text-[13px] hover:bg-white/[.07] ${showBrief ? "text-white" : "text-white/55"}`}>{showBrief ? "Hide brief" : "+ Add a brief"}</button>
                  <button onClick={() => setDrawer(true)} className="flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[13px] text-white/55 hover:bg-white/[.07] hover:text-white">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#141414] text-[8px] font-semibold ring-1 ring-white/30">A</span>
                    Speak to the Director
                  </button>
                </div>
                <button onClick={() => build()} disabled={busy} className="flex h-10 items-center gap-2 rounded-[10px] bg-[#2D3BF5] px-5 text-[14px] font-semibold text-white transition hover:bg-[#F2542C] disabled:opacity-60">
                  {busy ? "Starting…" : "Build identity"}
                  <span aria-hidden>→</span>
                </button>
              </div>
            </div>
            {err && <div className="mt-3 text-center text-[13px] text-[#FF7A5C]">{err}</div>}
            <div className="mt-4 text-center text-[12.5px] text-white/35">Paste several links at once. Takes about six minutes. You can steer it while it runs.</div>
          </motion.div>
        </div>
      </header>

      <Preview />

      <section id="how" className="mx-auto max-w-[1280px] px-6 py-24">
        <div className="grid gap-px overflow-hidden rounded-[16px] border border-white/10 bg-white/10 md:grid-cols-4">
          {[
            ["01", "Research", "Screenshots your site and its peers, reads the copy and the code, and finds the colours to avoid."],
            ["02", "Directions", "Three distinct ideas, each with a palette, type, imagery recipe and logo idea. You choose, or the Director does."],
            ["03", "Make", "Logos are drawn as vectors and critiqued at 16px. Images are generated, then composed into layered layouts."],
            ["04", "Ship", "A kit with logos, tokens, social and slide assets, installable into your repo through MCP. Fork any result into a branch."],
          ].map(([n, t, d]) => (
            <div key={n} className="bg-[#0E0E0F] p-7">
              <div className="font-mono text-[12px] text-white/35">{n}</div>
              <div className="mt-8 font-display text-[26px] font-medium tracking-[-0.03em]">{t}</div>
              <p className="mt-2 text-[14px] leading-[1.55] text-white/55">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <ConnectAgent />

      <Gallery />

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-6 py-6 text-[12px] text-white/40">
          <span className="flex items-center gap-2"><Mark size={14} /> imperfect</span>
          <span>Claude · fal · Firecrawl · Cloudflare · MCP at /mcp</span>
        </div>
      </footer>

      <DirectorDrawer open={drawer} onClose={() => setDrawer(false)} links={[...links, ...split(draft)]} setLinks={setLinks} busy={busy} onBuild={(b) => (setBrief(b), build(b, [...links, ...split(draft)]))} />
    </div>
  );
}

/** A looping, read-only run of the scripted demo, shown inside a window frame. */
function Preview() {
  const script = useMemo(() => fakeScript, []);
  const { view, restart } = useRun({ script, speed: 2.4 });
  useEffect(() => {
    if (view.status !== "done") return;
    const t = setTimeout(restart, 7000);
    return () => clearTimeout(t);
  }, [view.status]);
  return (
    <section className="mx-auto max-w-[1280px] px-6">
      <div className="relative overflow-hidden rounded-[14px] border border-white/12 bg-canvas shadow-[0_40px_120px_rgba(0,0,0,.6)]">
        <div className="flex h-9 items-center justify-between border-b border-line bg-panel px-3">
          <div className="flex items-center gap-2 text-[12px]">
            <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-white/15" /><i className="h-2.5 w-2.5 rounded-full bg-white/15" /><i className="h-2.5 w-2.5 rounded-full bg-white/15" /></span>
            <span className="ml-3 text-dim">Kiln Club</span>
            <span className="text-dimmer">/ Brand identity</span>
          </div>
          <div className="flex items-center gap-2 text-[12px]">
            <span className={`h-1.5 w-1.5 rounded-full ${view.status === "running" ? "animate-[blink_1.2s_infinite] bg-[#14AE5C]" : "bg-dimmer"}`} />
            <span className="text-txt">{view.stage || "Starting"}</span>
            <div className="h-[3px] w-24 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-sel transition-[width] duration-700" style={{ width: `${view.pct}%` }} /></div>
          </div>
          <a href="/demo" className="rounded-[5px] bg-sel px-2.5 py-1 text-[11px] font-medium text-white">Open full demo</a>
        </div>
        <div className="h-[min(640px,62vh)] min-h-[420px]">
          <Board view={view} follow={true} setFollow={() => {}} interactive={false} />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0E0E0F]/70 to-transparent" />
      </div>
    </section>
  );
}

function Gallery() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  useEffect(() => {
    fetch("/api/runs")
      .then((r) => (r.ok ? (r.json() as Promise<RunSummary[]>) : []))
      .then((j) => Array.isArray(j) && setRuns(j))
      .catch(() => {});
  }, []);
  if (!runs.length) return null;
  return (
    <section id="gallery" className="mx-auto w-full max-w-[1280px] px-6 pb-28">
      <div className="mb-8 flex items-end justify-between">
        <h2 className="font-display text-[44px] font-medium leading-none tracking-[-0.04em]">Made by the team</h2>
        <span className="text-[13px] text-white/40">{runs.length} brands · every one replayable</span>
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {runs.map((r, i) => (
          <a key={r.runId} href={`/r/${r.runId}?replay=1&speed=4`} className={`group block ${i === 0 ? "md:col-span-2" : ""}`}>
            <div className={`relative overflow-hidden rounded-[14px] border border-white/10 bg-[#1A1A1C] ${i === 0 ? "aspect-[21/9]" : "aspect-[3/2]"}`}>
              {r.identity && <img src={r.identity} alt={`${r.name} identity sheet`} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]" />}
              <span className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-[12px] font-medium text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">Replay the build →</span>
            </div>
            <div className="mt-3 flex items-baseline justify-between px-1">
              <span className="font-display text-[20px] font-medium tracking-[-0.02em]">{r.name}</span>
              <span className="text-[12.5px] text-white/45">{r.direction}{r.link ? ` · ${r.link.replace(/^https?:\/\//, "")}` : ""}</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

function ConnectAgent() {
  const [copied, setCopied] = useState("");
  const origin = typeof location !== "undefined" ? location.origin : "";
  const rows: [string, string, string][] = [
    ["Claude Code", `claude mcp add --transport http imperfect ${origin}/mcp`, "Run once in your terminal."],
    ["Cursor / any MCP client", JSON.stringify({ mcpServers: { imperfect: { url: `${origin}/mcp` } } }), "Paste into .cursor/mcp.json or your client's MCP config."],
    ["Then ask your agent", "Make a brand for this repo with imperfect, then install it here", "It starts a run, can take over as Director, and writes tokens, logos, fonts and docs/brand/HANDOVER.md into your repo."],
  ];
  const copy = (v: string) => { navigator.clipboard?.writeText(v); setCopied(v); setTimeout(() => setCopied(""), 1400); };
  return (
    <section id="connect" className="mx-auto max-w-[1280px] px-6 py-24">
      <div className="grid gap-10 md:grid-cols-[1fr_1.4fr]">
        <div>
          <div className="text-[12px] font-medium uppercase tracking-[0.1em] text-white/45">Connect your agent</div>
          <h2 className="mt-3 font-display text-[44px] font-medium leading-[1] tracking-[-0.035em]">Your coding agent is the Director.</h2>
          <p className="mt-4 max-w-[420px] text-[15px] leading-[1.55] text-white/55">Add the Imperfect MCP server and your own agent can start a run, answer the team mid-run on your subscription, and port the finished brand straight into your repo.</p>
        </div>
        <div className="space-y-3">
          {rows.map(([t, v, d]) => (
            <div key={t} className="rounded-[14px] border border-white/10 bg-white/[.03] p-4">
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-semibold">{t}</div>
                <button onClick={() => copy(v)} className="rounded-full border border-white/15 px-3 py-1 text-[12px] text-white/80 hover:bg-white/10">{copied === v ? "Copied" : "Copy"}</button>
              </div>
              <code className="mt-2 block break-all rounded-[8px] bg-black/40 p-3 font-mono text-[12px] leading-[1.5] text-white/85">{v}</code>
              <div className="mt-2 text-[12px] text-white/45">{d}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
