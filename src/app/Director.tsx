import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export interface Msg {
  role: "user" | "assistant";
  content: string;
}

const STARTERS = ["Ceramics subscription, warm and a little irreverent", "A dev tool that should feel calm and exact", "A kids' science museum, loud and joyful"];

/** Chat drawer: talk to the Director, watch the brief form beside the conversation, then build from it. */
export function DirectorDrawer({ open, onClose, links, setLinks, onBuild, busy, runId }: { runId?: string; open: boolean; onClose: () => void; links: string[]; setLinks: (l: string[]) => void; onBuild: (brief: string) => void; busy: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [brief, setBrief] = useState("");
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState("");
  const [external, setExternal] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 250);
  }, [open]);
  useEffect(() => void scroll.current?.scrollTo({ top: 1e6, behavior: "smooth" }), [msgs.length, thinking]);

  const send = async (t: string) => {
    t = t.trim();
    if (!t || thinking) return;
    const next: Msg[] = [...msgs, { role: "user", content: t }];
    setMsgs(next);
    setText("");
    setThinking(true);
    setErr("");
    try {
      const r = await fetch("/api/director", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: next, links, runId }) });
      if (!r.ok) throw new Error(await r.text());
      const j = (await r.json()) as { reply: string; brief: string; external?: boolean };
      setExternal(!!j.external);
      setMsgs([...next, { role: "assistant", content: j.reply }]);
      if (j.brief) setBrief(j.brief);
    } catch (e: any) {
      setErr("The Director could not answer just now. Try again.");
    } finally {
      setThinking(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="ui fixed bottom-0 right-0 top-0 z-50 flex w-[min(980px,100vw)] flex-col border-l border-line bg-panel-2 shadow-[-20px_0_60px_rgba(0,0,0,.5)]"
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
          >
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#141414] text-[9px] font-semibold text-white ring-1 ring-white/25">A</span>
                <span className="text-[13px] font-semibold text-txt">Art Director</span>
                {external && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-txt">Your agent is directing</span>}
                <span className="text-[12px] text-dim">Talk it through before the team starts</span>
              </div>
              <button onClick={onClose} className="rounded-[5px] px-2 py-1 text-[12px] text-dim hover:bg-hover hover:text-txt">Close</button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[1fr_340px]">
              <div className="flex min-h-0 flex-col border-line md:border-r">
                <div ref={scroll} className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5">
                  {msgs.length === 0 && (
                    <div>
                      <div className="max-w-[420px] rounded-[12px] rounded-bl-[3px] bg-hover px-3.5 py-2.5 text-[13px] leading-[1.5] text-txt">Tell me about the company in a sentence or two: who it is for, how it should feel, what to avoid. I will turn it into a brief for the team.</div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {STARTERS.map((s) => (
                          <button key={s} onClick={() => send(s)} className="rounded-full border border-line px-3 py-1.5 text-[12px] text-dim hover:border-white/30 hover:text-txt">{s}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {msgs.map((m, i) => (
                    <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === "user" ? "justify-end" : ""}`}>
                      <div className={`max-w-[85%] whitespace-pre-wrap rounded-[12px] px-3.5 py-2.5 text-[13px] leading-[1.5] select-text ${m.role === "user" ? "rounded-br-[3px] bg-sel text-white" : "rounded-bl-[3px] bg-hover text-txt"}`}>{m.content}</div>
                    </motion.div>
                  ))}
                  {thinking && (
                    <div className="flex gap-1 px-1 py-2">
                      {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-[blink_1s_infinite] rounded-full bg-dim" style={{ animationDelay: `${i * 0.18}s` }} />)}
                    </div>
                  )}
                  {err && <div className="text-[12px] text-[#FF7A5C]">{err}</div>}
                </div>
                <div className="border-t border-line p-3">
                  <div className="flex items-end gap-2 rounded-[10px] border border-line bg-canvas p-2 focus-within:border-sel">
                    <textarea
                      ref={input}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          send(text);
                        }
                      }}
                      rows={2}
                      placeholder="Describe the brand, or answer the Director"
                      className="min-h-[36px] flex-1 resize-none bg-transparent px-1.5 text-[13px] leading-[1.45] text-txt outline-none placeholder:text-dimmer"
                    />
                    <button onClick={() => send(text)} disabled={!text.trim() || thinking} className="h-7 rounded-[6px] bg-sel px-3 text-[12px] font-medium text-white disabled:bg-hover disabled:text-dimmer">Send</button>
                  </div>
                </div>
              </div>
              <div className="flex min-h-0 flex-col bg-panel">
                <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-4">
                  <span className="text-[11px] font-semibold text-txt">Brief</span>
                  <span className="text-[10.5px] text-dimmer">{brief ? "Editable" : "Forms as you talk"}</span>
                </div>
                <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">
                  <div className="text-[10px] font-medium uppercase tracking-[0.07em] text-dimmer">Links</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {links.length === 0 && <span className="text-[12px] text-dimmer">None yet. Add them on the page.</span>}
                    {links.map((l) => (
                      <span key={l} className="flex items-center gap-1.5 rounded-full border border-line bg-canvas py-0.5 pl-2.5 pr-1.5 text-[11.5px] text-txt">
                        {l.replace(/^https?:\/\//, "")}
                        <button onClick={() => setLinks(links.filter((x) => x !== l))} className="text-dimmer hover:text-txt">×</button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-5 text-[10px] font-medium uppercase tracking-[0.07em] text-dimmer">What the team will work from</div>
                  {brief ? (
                    <motion.textarea key="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} value={brief} onChange={(e) => setBrief(e.target.value)} className="scroll-thin mt-1.5 h-[320px] w-full resize-none rounded-[8px] border border-line bg-canvas p-3 text-[12.5px] leading-[1.55] text-txt outline-none focus:border-sel" />
                  ) : (
                    <div className="mt-1.5 space-y-2 rounded-[8px] border border-dashed border-line p-3">
                      {[90, 70, 82, 50].map((w, i) => <div key={i} className="h-2 rounded-full bg-white/[.06]" style={{ width: `${w}%` }} />)}
                    </div>
                  )}
                </div>
                <div className="border-t border-line p-4">
                  <button onClick={() => onBuild(brief)} disabled={busy || links.length === 0} className="h-9 w-full rounded-[8px] bg-white text-[13px] font-semibold text-black transition hover:bg-[#E6E6E6] disabled:opacity-40">
                    {busy ? "Starting the team…" : brief ? "Build this" : "Build without a brief"}
                  </button>
                  {links.length === 0 && <div className="mt-2 text-center text-[11px] text-dimmer">Add at least one link to build.</div>}
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
