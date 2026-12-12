import { useEffect, useMemo, useRef, useState } from "react";
import { AGENTS, browserId, type AgentId, type GuestId } from "../shared/types";
import { Board, type BoardApi } from "./Board";
import { ActionsCtx, type RunActions } from "./cards";
import { FAKE_TREE, fakeScript } from "./fake";
import { identity, type CursorState, type View } from "./reduce";
import { navigate } from "./nav";
import { useRun } from "./useRun";

interface TreeNode {
  runId: string;
  parent?: string;
  note?: string;
  name?: string;
  thumb?: string;
  status?: string;
}

const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

// ---------- icons ----------
const I = {
  logo: <svg viewBox="0 0 240 240" width="16" height="16"><rect x="36" y="36" width="168" height="168" fill="none" stroke="currentColor" strokeWidth="26" /><circle cx="132" cy="120" r="38" fill="currentColor" /></svg>,
  follow: <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M3.2 2.2 3.2 12.4 5.7 10.2 7.4 14 9 13.3 7.3 9.6 10.7 9.6Z" /></svg>,
  fit: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" /></svg>,
  plus: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M8 3v10M3 8h10" /></svg>,
  minus: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M3 8h10" /></svg>,
  frame: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M4.5 2v12M11.5 2v12M2 4.5h12M2 11.5h12" /></svg>,
  branch: <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.1"><circle cx="3" cy="2.5" r="1.4" /><circle cx="3" cy="9.5" r="1.4" /><circle cx="9" cy="4.5" r="1.4" /><path d="M3 3.9v4.2M9 5.9c0 2.2-6 .9-6 2.2" /></svg>,
  chev: <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.1"><path d="M1.5 3 4 5.5 6.5 3" /></svg>,
  send: <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" /></svg>,
  mcp: <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.1"><path d="M4 3.5 1.5 6.5 4 9.5M9 3.5l2.5 3L9 9.5M7.3 2.5 5.7 10.5" /></svg>,
  dl: <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M6.5 2v7M3.5 6.5l3 3 3-3M2 11.5h9" /></svg>,
};

export function RunPage({ runId, demo }: { runId?: string; demo?: boolean }) {
  const params = new URLSearchParams(location.search);
  const [speed, setSpeed] = useState(Number(params.get("speed") || 1));
  const replay = params.get("replay") === "1";
  const script = useMemo(() => (demo ? fakeScript : undefined), [demo]);
  const { view, restart } = useRun({ runId, replay, speed, script });
  const [follow, setFollow] = useState(true);
  const [zoom, setZoom] = useState(0.5);
  const board = useRef<BoardApi>(null);
  const done = view.status === "done";
  const name = view.state.company?.name ?? view.cards.find((c) => c.kind === "company")?.data?.name ?? view.input?.link ?? (runId ? `Run ${runId}` : "Untitled");
  const tree = useTree(runId, demo, view.status);

  const actions: RunActions = useMemo(
    () => ({
      runId,
      readOnly: replay || (!runId && !demo),
      choose: (index) => {
        if (runId && !replay) post(`/api/runs/${runId}/choose`, { index }).catch(() => {});
      },
      fork: async (cardId, note) => {
        if (demo) {
          alert(`Demo: would fork from ${cardId}: ${note}`);
          return;
        }
        const r = await post(`/api/runs/${runId}/fork`, { note, from: cardId, uid: browserId() });
        if (!r.ok) throw new Error(await r.text());
        const { runId: next } = (await r.json()) as { runId: string };
        navigate(`/r/${next}`);
      },
    }),
    [runId, replay, demo],
  );

  return (
    <ActionsCtx.Provider value={actions}>
      <div className="ui flex h-screen flex-col overflow-hidden bg-canvas select-none">
        <TopBar tree={tree} view={view} name={name} runId={runId} done={done} zoom={zoom} demo={demo} replay={replay} speed={speed} setSpeed={setSpeed} restart={restart} />
        <div className="flex min-h-0 flex-1">
          <ToolRail follow={follow} setFollow={setFollow} api={board} />
          <LeftPanel view={view} tree={tree} runId={runId} />
          <div className="relative min-w-0 flex-1 border-x border-line">
            <Board ref={board} view={view} follow={follow} setFollow={setFollow} onZoom={setZoom} />
            <BottomBar api={board} follow={follow} setFollow={setFollow} zoom={zoom} />
            {view.error && <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-[8px] border border-[#F24822]/50 bg-panel px-3 py-2 text-[12px] text-[#FF7A5C]">{view.error}</div>}
          </div>
          <RightPanel view={view} runId={runId} demo={demo} replay={replay} />
        </div>
      </div>
    </ActionsCtx.Provider>
  );
}

function useTree(runId: string | undefined, demo: boolean | undefined, status: string) {
  const [nodes, setNodes] = useState<TreeNode[]>(demo ? FAKE_TREE : []);
  useEffect(() => {
    if (demo || !runId) return;
    let off = false;
    const load = () =>
      fetch(`/api/runs/${runId}/tree`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: any) => !off && j?.nodes && setNodes(j.nodes))
        .catch(() => {});
    load();
    const t = setInterval(load, 12000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [runId, demo, status === "done"]);
  return nodes;
}

// ---------- top bar ----------
function TopBar({ tree, view, name, runId, done, zoom, demo, replay, speed, setSpeed, restart }: { tree: TreeNode[]; view: View; name: string; runId?: string; done: boolean; zoom: number; demo?: boolean; replay: boolean; speed: number; setSpeed: (n: number) => void; restart: () => void }) {
  const now = useNow();
  const active = (Object.keys(view.cursors) as (AgentId | GuestId)[]).filter((id) => view.status === "running" && now - view.cursors[id]!.wall < 45000);
  const [copied, setCopied] = useState(false);
  const zip = runId ? `/a/${runId}/brand-kit.zip` : undefined;
  return (
    <header className="relative flex h-10 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <div className="flex min-w-0 items-center gap-2">
        <a href="/" title="Imperfect" className="flex h-6 w-6 items-center justify-center rounded-[5px] text-txt hover:bg-hover">{I.logo}</a>
        <span className="text-dimmer">/</span>
        <span className="max-w-[240px] truncate text-[12px] font-medium text-txt">{name}</span>
        <BranchSwitcher tree={tree} runId={runId} />
        {(demo || replay) && <span className="rounded-[3px] bg-white/10 px-1.5 py-[1px] text-[10px] font-medium uppercase tracking-[0.06em] text-dim">{demo ? "Demo" : "Replay"}</span>}
      </div>
      <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2.5 text-[12px]">
        <span className={`h-1.5 w-1.5 rounded-full ${view.status === "running" ? "animate-[blink_1.2s_infinite] bg-[#14AE5C]" : view.status === "done" ? "bg-[#14AE5C]" : view.status === "error" ? "bg-[#F24822]" : "bg-dimmer"}`} />
        <span className="text-txt">{view.status === "error" ? "Error" : view.stage || "Waiting to start"}</span>
        <div className="h-[3px] w-28 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sel transition-[width] duration-700" style={{ width: `${view.pct}%` }} /></div>
        <span className="w-8 tabular-nums text-dim">{Math.round(view.pct)}%</span>
      </div>
      <div className="ml-auto flex items-center gap-2.5">
        {(demo || replay) && (
          <div className="flex items-center overflow-hidden rounded-[5px] border border-line text-[11px]">
            {[1, 4].map((s) => (
              <button key={s} onClick={() => setSpeed(s)} className={`px-2 py-1 ${speed === s ? "bg-white/10 text-txt" : "text-dim hover:text-txt"}`}>{s}×</button>
            ))}
            <button onClick={restart} title="Restart" className="border-l border-line px-2 py-1 text-dim hover:text-txt">↺</button>
          </div>
        )}
        <div className="flex -space-x-1.5">
          {active.slice(0, 5).map((id) => (
            <span key={id} title={identity(id, view.cursors[id]!.who).name} className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-panel text-[9px] font-semibold text-white" style={{ background: identity(id, view.cursors[id]!.who).colour }}>{identity(id, view.cursors[id]!.who).name[0]}</span>
          ))}
          {active.length > 5 && <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-panel bg-hover text-[9px] text-dim">+{active.length - 5}</span>}
        </div>
        <span className="w-10 text-right tabular-nums text-dim">{Math.round(zoom * 100)}%</span>
        {done && zip ? (
          <a href={zip} className="flex h-6 items-center gap-1.5 rounded-[5px] px-2 text-[12px] text-txt hover:bg-hover">{I.dl} Download kit</a>
        ) : (
          <span className="flex h-6 items-center gap-1.5 rounded-[5px] px-2 text-[12px] text-dimmer">{I.dl} Download kit</span>
        )}
        {runId && <McpButton runId={runId} />}
        <button
          onClick={() => {
            navigator.clipboard?.writeText(location.href.split("?")[0]);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="h-6 rounded-[5px] bg-sel px-3 text-[12px] font-medium text-white hover:bg-[#0A87E0]"
        >
          {copied ? "Link copied" : "Share"}
        </button>
      </div>
    </header>
  );
}

function BranchSwitcher({ tree, runId }: { tree: TreeNode[]; runId?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const label = (n: TreeNode, i: number) => (n.note ? n.note : i === 0 ? "Original" : `Branch ${i + 1}`);
  const idx = tree.findIndex((n) => n.runId === runId);
  const cur = idx >= 0 ? label(tree[idx], idx) : "Brand identity";
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className={`flex max-w-[220px] items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[12px] text-dim hover:bg-hover ${open ? "bg-hover text-txt" : ""}`}>
        {tree.length > 1 && <span className="text-dimmer">{I.branch}</span>}
        <span className="truncate">{cur}</span> {I.chev}
      </button>
      {open && (
        <div className="absolute left-0 top-7 z-50 w-[280px] rounded-[9px] border border-line bg-panel p-1 shadow-[0_12px_32px_rgba(0,0,0,.5)]">
          <div className="px-2 pb-1 pt-1.5 text-[10.5px] uppercase tracking-[0.06em] text-dimmer">Branches</div>
          <div className="scroll-thin max-h-[320px] overflow-y-auto">
            {tree.length === 0 && <div className="px-2 py-2 text-[11px] text-dimmer">No branches yet.</div>}
            {tree.map((n, i) => (
              <button key={n.runId} onClick={() => { setOpen(false); if (!n.runId.startsWith("demo")) navigate(`/r/${n.runId}`); }} className={`flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left ${n.runId === runId ? "bg-sel/20 text-txt" : "text-dim hover:bg-hover hover:text-txt"}`}>
                {n.thumb ? <img src={n.thumb} alt="" className="h-5 w-5 shrink-0 rounded-[3px] object-cover" /> : <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-white/[.07]">{I.branch}</span>}
                <span className="min-w-0 flex-1 truncate text-[12px]">{label(n, i)}</span>
                {n.status === "running" && <span className="h-1.5 w-1.5 animate-[blink_1.2s_infinite] rounded-full bg-[#14AE5C]" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function McpButton({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const cmd = `claude mcp add --transport http imperfect ${location.origin}/mcp`;
  const msg = `install imperfect run ${runId} into this repo`;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className={`flex h-6 items-center gap-1.5 rounded-[5px] bg-sel px-2.5 text-[12px] font-medium text-white hover:brightness-110 ${open ? "brightness-110" : ""}`}>{I.mcp} Connect your agent</button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-8 z-50 w-[440px] rounded-[10px] border border-line bg-panel p-3.5 shadow-[0_12px_40px_rgba(0,0,0,.5)]">
            <div className="text-[12px] font-semibold">Connect your coding agent</div>
            <div className="mt-0.5 text-[11px] text-dim">Add the MCP server once. Your agent can direct this run, then port the brand into your repo.</div>
            {[["1 · Add the server (Claude Code)", cmd], ["Cursor / other clients: mcp.json", JSON.stringify({ mcpServers: { imperfect: { url: `${location.origin}/mcp` } } })], ["2 · Let it direct this run", `take director on imperfect run ${runId}`], ["3 · Port it into your repo", msg]].map(([l, v]) => (
              <div key={l} className="mt-3">
                <div className="text-[10px] font-medium uppercase tracking-[0.07em] text-dimmer">{l}</div>
                <div className="mt-1 flex items-start gap-2 rounded-[6px] border border-line bg-canvas p-2.5">
                  <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-[1.45] text-txt">{v}</code>
                  <button onClick={() => navigator.clipboard?.writeText(v)} className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10.5px] text-dim hover:bg-hover hover:text-txt">Copy</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- left: tool rail + team/branches ----------
function RailBtn({ on, title, onClick, children }: { on?: boolean; title: string; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button title={title} onClick={onClick} className={`flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors ${on ? "bg-sel text-white" : "text-dim hover:bg-hover hover:text-txt"}`}>
      {children}
    </button>
  );
}

function ToolRail({ follow, setFollow, api }: { follow: boolean; setFollow: (f: boolean) => void; api: React.RefObject<BoardApi | null> }) {
  return (
    <nav className="flex w-11 shrink-0 flex-col items-center gap-1 bg-panel py-2">
      <RailBtn on={follow} title="Follow the team" onClick={() => setFollow(!follow)}>{I.follow}</RailBtn>
      <RailBtn title="Fit everything" onClick={() => api.current?.fit()}>{I.fit}</RailBtn>
      <div className="my-1 h-px w-5 bg-line" />
      <RailBtn title="Zoom in" onClick={() => api.current?.zoomIn()}>{I.plus}</RailBtn>
      <RailBtn title="Zoom out" onClick={() => api.current?.zoomOut()}>{I.minus}</RailBtn>
    </nav>
  );
}

function SectionHead({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex h-8 shrink-0 items-center justify-between border-b border-line px-3">
      <span className="text-[11px] font-semibold text-txt">{children}</span>
      {right}
    </div>
  );
}

function LeftPanel({ view, tree, runId }: { view: View; tree: TreeNode[]; runId?: string }) {
  const now = useNow();
  const rows = useMemo(() => {
    const byParent = new Map<string | undefined, TreeNode[]>();
    const ids = new Set(tree.map((n) => n.runId));
    tree.forEach((n) => {
      const p = n.parent && ids.has(n.parent) ? n.parent : undefined;
      byParent.set(p, [...(byParent.get(p) ?? []), n]);
    });
    const out: { n: TreeNode; depth: number }[] = [];
    const walk = (p: string | undefined, d: number) => (byParent.get(p) ?? []).forEach((n) => (out.push({ n, depth: d }), walk(n.runId, d + 1)));
    walk(undefined, 0);
    return out;
  }, [tree]);
  const guests = Object.entries(view.cursors).filter(([id]) => id.startsWith("guest:")) as [string, CursorState][];
  return (
    <aside className="flex w-[216px] shrink-0 flex-col bg-panel">
      <SectionHead right={<span className="text-[11px] text-dimmer">{Object.keys(AGENTS).length}</span>}>Team</SectionHead>
      <div className="px-1.5 py-1.5">
        {(Object.keys(AGENTS) as AgentId[]).map((id) => {
          const c = view.cursors[id];
          const working = !!c && view.status === "running" && now - c.wall < 8000;
          const idle = !!c && !working;
          return (
            <div key={id} className="flex h-7 items-center gap-2 rounded-[5px] px-1.5 hover:bg-hover">
              <span className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-semibold text-white" style={{ background: AGENTS[id].colour, opacity: c ? 1 : 0.4 }}>{AGENTS[id].name[0]}</span>
              <span className={`min-w-0 flex-1 truncate text-[12px] ${c ? "text-txt" : "text-dimmer"}`}>{AGENTS[id].name}</span>
              <span className={`flex items-center gap-1.5 text-[10.5px] ${working ? "text-[#14AE5C]" : "text-dimmer"}`}>
                {working ? "Working" : idle ? "Idle" : ""}
                <span className={`h-1.5 w-1.5 rounded-full ${working ? "animate-[blink_1.2s_infinite] bg-[#14AE5C]" : idle ? "bg-[#5A5A5A]" : "border border-[#4a4a4a]"}`} />
              </span>
            </div>
          );
        })}
      </div>
      {guests.length > 0 && (
        <>
          <SectionHead right={<span className="text-[11px] text-dimmer">{guests.length}</span>}>Guests</SectionHead>
          <div className="px-1.5 py-1.5">
            {guests.map(([id, c]) => {
              const w = identity(id, c.who);
              const working = view.status === "running" && now - c.wall < 8000;
              return (
                <div key={id} className="flex h-7 items-center gap-2 rounded-[5px] px-1.5 hover:bg-hover">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: w.colour }} />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-txt">{w.name}{w.role && <span className="ml-1.5 text-dimmer">{w.role}</span>}</span>
                  <span className={`h-1.5 w-1.5 rounded-full ${working ? "animate-[blink_1.2s_infinite] bg-[#14AE5C]" : "bg-[#5A5A5A]"}`} />
                </div>
              );
            })}
          </div>
        </>
      )}
      <SectionHead right={<span className="text-dimmer">{I.branch}</span>}>Branches</SectionHead>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {rows.length === 0 && <div className="px-2 py-2 text-[11px] leading-snug text-dimmer">Fork any composition to explore a change. Branches appear here.</div>}
        {rows.map(({ n, depth }) => {
          const cur = n.runId === runId || (!runId && n.runId === "demo");
          return (
            <a key={n.runId} href={n.runId.startsWith("demo") ? undefined : `/r/${n.runId}`} onClick={(e) => { if (n.runId.startsWith("demo") || e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate(`/r/${n.runId}`); }} className={`flex items-center gap-2 rounded-[5px] py-1.5 pr-2 ${cur ? "bg-sel/20 text-txt" : "text-dim hover:bg-hover hover:text-txt"}`} style={{ paddingLeft: 6 + depth * 14 }}>
              {n.thumb ? <img src={n.thumb} alt="" className="h-5 w-5 shrink-0 rounded-[3px] object-cover" /> : <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] ${cur ? "bg-sel text-white" : "bg-white/[.07]"}`}>{I.branch}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px]">{n.name || n.runId}</span>
                {n.note && <span className="block truncate text-[10.5px] text-dimmer">{n.note}</span>}
              </span>
              {n.status === "running" && <span className="h-1.5 w-1.5 animate-[blink_1.2s_infinite] rounded-full bg-[#14AE5C]" />}
            </a>
          );
        })}
      </div>
    </aside>
  );
}

// ---------- bottom bar over the canvas ----------
function BottomBar({ api, follow, setFollow, zoom }: { api: React.RefObject<BoardApi | null>; follow: boolean; setFollow: (f: boolean) => void; zoom: number }) {
  return (
    <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-[9px] border border-line bg-panel p-1 shadow-[0_8px_24px_rgba(0,0,0,.45)]">
      <RailBtn title="Zoom out" onClick={() => api.current?.zoomOut()}>{I.minus}</RailBtn>
      <span className="w-11 text-center text-[11px] tabular-nums text-dim">{Math.round(zoom * 100)}%</span>
      <RailBtn title="Zoom in" onClick={() => api.current?.zoomIn()}>{I.plus}</RailBtn>
      <div className="mx-1 h-4 w-px bg-line" />
      <RailBtn title="Fit" onClick={() => api.current?.fit()}>{I.fit}</RailBtn>
      <button onClick={() => setFollow(!follow)} className={`ml-0.5 flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[11.5px] ${follow ? "bg-sel/20 text-[#5BB8FF]" : "text-dim hover:bg-hover"}`}>
        {I.follow} {follow ? "Following" : "Follow"}
      </button>
    </div>
  );
}

// ---------- right: director + activity ----------
function RightPanel({ view, runId, demo, replay }: { view: View; runId?: string; demo?: boolean; replay: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const chat = useRef<HTMLDivElement>(null);
  const act = useRef<HTMLDivElement>(null);
  useEffect(() => void chat.current?.scrollTo({ top: 1e6, behavior: "smooth" }), [view.chats.length]);
  const thinks = view.log.filter((e) => e.type === "think" || e.type === "verdict").slice(-40);
  useEffect(() => void act.current?.scrollTo({ top: 1e6 }), [thinks.length]);
  const canAsk = !!runId && !replay && !demo;
  const [msg, setMsg] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const [chatErr, setChatErr] = useState("");
  const live = canAsk && view.status !== "done" && view.status !== "error";
  const lastSent = [...view.chats].reverse().find((c) => c.from === "director")?.text ?? "";
  const external = /^Sent to your agent/.test(lastSent);
  const shown = pending.filter((p) => !view.chats.some((c) => c.from === "user" && c.text === p));
  useEffect(() => void chat.current?.scrollTo({ top: 1e6, behavior: "smooth" }), [shown.length]);
  const say = async () => {
    const t = msg.trim().slice(0, 2000);
    if (!t || !live) return;
    setMsg("");
    setChatErr("");
    setPending((p) => [...p, t]);
    try {
      const r = await post(`/api/runs/${runId}/chat`, { text: t });
      if (!r.ok) throw new Error();
    } catch {
      setPending((p) => p.filter((x) => x !== t));
      setChatErr("Message not sent. Try again.");
      setMsg(t);
    }
  };
  const send = async () => {
    if (!text.trim() || !canAsk) return;
    setBusy(true);
    try {
      const r = await post(`/api/runs/${runId}/fork`, { note: text.trim(), uid: browserId() });
      if (r.ok) navigate(`/r/${((await r.json()) as { runId: string }).runId}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className="flex w-[300px] shrink-0 flex-col bg-panel">
      <SectionHead right={external ? <span className="rounded-full bg-sel/20 px-2 py-0.5 text-[10px] text-[#5BB8FF]">Your agent is directing</span> : <span className="text-[10.5px] text-dimmer">Art Director</span>}>Director</SectionHead>
      <div ref={chat} className="scroll-thin min-h-0 flex-[3] space-y-2 overflow-y-auto px-3 py-3 select-text">
        {view.chats.length === 0 && <div className="text-[11.5px] leading-snug text-dimmer">The Director talks you through each decision here.</div>}
        {view.chats.map((c, i) => (
          <div key={i} className={`flex ${c.from === "user" ? "justify-end" : ""}`}>
            <div className={`max-w-[88%] rounded-[10px] px-2.5 py-1.5 text-[12px] leading-[1.45] ${c.from === "user" ? "rounded-br-[3px] bg-sel text-white" : "rounded-bl-[3px] bg-hover text-txt"}`}>{c.text}</div>
          </div>
        ))}
        {shown.map((t, i) => (
          <div key={`p${i}`} className="flex justify-end">
            <div className="max-w-[88%] rounded-[10px] rounded-br-[3px] bg-sel/60 px-2.5 py-1.5 text-[12px] leading-[1.45] text-white">{t}</div>
          </div>
        ))}
      </div>
      {live && (
        <div className="px-3 pb-1.5 pt-1">
          <div className="flex items-center gap-1.5 rounded-full border border-line bg-canvas py-1 pl-3 pr-1 focus-within:border-sel">
            <input
              value={msg}
              maxLength={2000}
              onChange={(e) => setMsg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  say();
                }
              }}
              placeholder="Message the Director"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-txt outline-none placeholder:text-dimmer"
            />
            <button disabled={!msg.trim()} onClick={say} className="flex h-6 w-6 items-center justify-center rounded-full bg-sel text-white disabled:bg-hover disabled:text-dimmer">{I.send}</button>
          </div>
          {chatErr && <div className="mt-1 px-2 text-[10.5px] text-red-400">{chatErr}</div>}
        </div>
      )}
      <div className="px-3 pb-3 pt-1">
        <div className={`flex items-end gap-1.5 rounded-[8px] border border-line bg-canvas p-1.5 focus-within:border-sel ${canAsk ? "" : "opacity-50"}`}>
          <textarea
            value={text}
            disabled={!canAsk}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder={canAsk ? "Ask for a change (starts a branch)" : "Chat opens on live runs"}
            className="max-h-24 min-h-[20px] flex-1 resize-none bg-transparent px-1.5 py-0.5 text-[12px] text-txt outline-none placeholder:text-dimmer"
          />
          <button disabled={!canAsk || !text.trim() || busy} onClick={send} className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-sel text-white disabled:bg-hover disabled:text-dimmer">{I.send}</button>
        </div>
      </div>
      <SectionHead right={<span className="text-[10.5px] text-dimmer">{thinks.length}</span>}>Activity</SectionHead>
      <div ref={act} className="scroll-thin min-h-0 flex-[2] space-y-1.5 overflow-y-auto px-3 py-2.5 select-text">
        {thinks.map((e, i) =>
          e.type === "think" ? (
            <div key={i} className="flex gap-2 text-[11px] leading-[1.4]">
              <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: identity(e.agent, e.who).colour }} />
              <span className="text-dim"><span className="text-txt">{identity(e.agent, e.who).name}</span> {e.text}</span>
            </div>
          ) : e.type === "verdict" ? (
            <div key={i} className="flex gap-2 text-[11px] leading-[1.4]">
              <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: e.ok ? "#14AE5C" : "#F24822" }} />
              <span className="text-dim"><span className={e.ok ? "text-[#14AE5C]" : "text-[#FF7A5C]"}>{e.ok ? "Approved" : "Killed"}</span> {e.card} · {e.reason}</span>
            </div>
          ) : null,
        )}
      </div>
    </aside>
  );
}
