import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";
import { director } from "./director";
import type { RunEvent } from "../shared/types";

// One Durable Object per run: append-only event log (SQLite), SSE fan-out, and the pipeline.
export class Run extends DurableObject<Env> {
  private streams = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private enc = new TextEncoder();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL)`);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/start") {
      const input = await req.json();
      await this.ctx.storage.put("input", input);
      await this.ctx.storage.put("t0", Date.now());
      await this.emit({ t: 0, type: "run", status: "started", input: input as any });
      // pipeline is started by alarm so it survives this request
      await this.ctx.storage.setAlarm(Date.now() + 10);
      return Response.json({ ok: true });
    }
    if (url.pathname === "/choose" && req.method === "POST") {
      const { index } = (await req.json()) as { index: number };
      await this.ctx.storage.put("choice", Number(index));
      await this.emit({ t: Math.round((Date.now() - ((await this.ctx.storage.get<number>("t0")) ?? Date.now())) / 100) / 10, type: "chat", from: "user", text: `Direction ${String.fromCharCode(65 + Number(index))}, please.` } as any);
      return Response.json({ ok: true });
    }
    if (url.pathname === "/guest" && req.method === "POST") {
      // Guest cursors from external agents (MCP). Untrusted: displayed only, never fed to the pipeline.
      const b = (await req.json().catch(() => null)) as any;
      const str = (v: unknown) => (typeof v === "string" ? v : "");
      if (!b || !/^[a-z0-9-]{1,32}$/.test(str(b.id))) return Response.json({ error: "bad id" }, { status: 400 });
      const name = str(b.name).trim();
      if (!name || name.length > 40) return Response.json({ error: "bad name" }, { status: 400 });
      if (!/^#[0-9a-f]{6}$/i.test(str(b.colour))) return Response.json({ error: "bad colour" }, { status: 400 });
      const who: { name: string; colour: string; role?: string } = { name, colour: b.colour };
      if (b.role) who.role = str(b.role).slice(0, 40);
      const t = Math.round((Date.now() - ((await this.ctx.storage.get<number>("t0")) ?? Date.now())) / 100) / 10;
      const agent = "guest:" + b.id;
      if (b.action === "move") {
        const x = Number(b.x), y = Number(b.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return Response.json({ error: "bad x/y" }, { status: 400 });
        await this.emit({ t, type: "move", agent, who, x, y } as any);
      } else if (b.action === "say") {
        const text = str(b.text).trim();
        if (!text || text.length > 280) return Response.json({ error: "bad text" }, { status: 400 });
        await this.emit({ t, type: "think", agent, who, text } as any);
      } else return Response.json({ error: "bad action" }, { status: 400 });
      return Response.json({ ok: true });
    }
    if (url.pathname === "/director") {
      // External Director flag: expires 10 min after the last take_director / director_* call.
      const now = Date.now();
      if (req.method === "POST") await this.ctx.storage.put("extdir", now + 10 * 60_000);
      const until = (await this.ctx.storage.get<number>("extdir")) ?? 0;
      return Response.json({ external: until > now, until });
    }
    if (url.pathname === "/chat" && req.method === "POST") {
      // Chat line into the run log. Untrusted text: control chars stripped, capped at 2000.
      const b = (await req.json().catch(() => null)) as any;
      const from = b?.from === "director" ? "director" : b?.from === "user" ? "user" : "";
      const text = typeof b?.text === "string" ? b.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() : "";
      if (!from || !text || text.length > 2000) return Response.json({ error: "bad chat" }, { status: 400 });
      const t = Math.round((Date.now() - ((await this.ctx.storage.get<number>("t0")) ?? Date.now())) / 100) / 10;
      await this.emit({ t, type: "chat", from, text } as any);
      if (b.status === true) await this.emit({ t, type: "think", agent: "director", text: "Sent to your agent" } as any);
      return Response.json({ ok: true });
    }
    if (url.pathname === "/userchat" && req.method === "POST") {
      const b = (await req.json().catch(() => null)) as any;
      const text = typeof b?.text === "string" ? b.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() : "";
      if (!text) return Response.json({ error: "empty" }, { status: 400 });
      if (text.length > 2000) return Response.json({ error: "too long (max 2000)" }, { status: 400 });
      const await0 = (await this.ctx.storage.get<number>("t0")) ?? Date.now();
      const stamp = () => Math.round((Date.now() - await0) / 100) / 10;
      await this.emit({ t: stamp(), type: "chat", from: "user", text } as any);
      const until = (await this.ctx.storage.get<number>("extdir")) ?? 0;
      let reply = "Sent to your agent.";
      if (until <= Date.now()) {
        const st = (await this.ctx.storage.get<any>("state")) ?? {};
        // what is actually on the canvas, so the Director talks about the real work, not imagined work
        const d = st?.direction;
        const ctxLine = [
          st?.company?.name && `Company: ${String(st.company.name).slice(0, 120)}: ${String(st.company.oneLiner ?? "").slice(0, 200)}`,
          st?.brief && `Brief: ${String(typeof st.brief === "string" ? st.brief : JSON.stringify(st.brief)).slice(0, 600)}`,
          d && `Chosen direction: ${d.name}: ${String(d.idea ?? "").slice(0, 300)} Look: ${d.imagery?.look ?? ""}. Palette: ${(d.palette ?? []).map((p: any) => `${p.name} ${p.hex}`).join(", ")}`,
          st?.ledger?.length && `Your notes to the team: ${st.ledger.slice(0, 8).join(" / ").slice(0, 900)}`,
          st?.gens?.length && `The images made (these exist; talk only about these):\n${st.gens.map((g: any) => `${g.id} (${g.job}): ${String(g.prompt ?? "").slice(0, 220)}`).join("\n")}`,
          st?.comps?.length && `The finished pieces: ${st.comps.map((c: any) => `${c.id} ${c.name}`).join(", ")}`,
          st?.stage && `Run stage: ${st.stage}`,
        ].filter(Boolean).join("\n");
        const prior = this.all().filter((e: any) => e.type === "chat").slice(-12).map((e: any) => ({ role: e.from === "user" ? "user" : "assistant", content: String(e.text).slice(0, 2000) })) as any[];
        try {
          const out = await director(this.env, { messages: prior, brief: ctxLine });
          reply = String(out.reply || "").slice(0, 2000) || "Noted.";
        } catch {
          reply = "I could not reach the studio just now. Try again in a moment.";
        }
      }
      await this.emit({ t: stamp(), type: "chat", from: "director", text: reply } as any);
      return Response.json({ ok: true, external: until > Date.now() });
    }
    if (url.pathname === "/state") {
      const st = await this.ctx.storage.get("state");
      return st ? Response.json(st) : new Response("not found", { status: 404 });
    }
    if (url.pathname === "/log") {
      return Response.json(this.all());
    }
    if (url.pathname === "/events") {
      const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
      const w = writable.getWriter();
      for (const e of this.all()) w.write(this.enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      this.streams.add(w);
      // keep the stream alive through proxies while long steps run
      const ka = setInterval(() => w.write(this.enc.encode(`: ka\n\n`)).catch(() => { clearInterval(ka); this.streams.delete(w); }), 15000);
      w.closed.catch(() => this.streams.delete(w));
      return new Response(readable, {
        headers: { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" },
      });
    }
    return new Response("not found", { status: 404 });
  }

  all(): RunEvent[] {
    return this.ctx.storage.sql
      .exec<{ seq: number; body: string }>(`SELECT seq, body FROM events ORDER BY seq`)
      .toArray()
      .map((r) => ({ ...JSON.parse(r.body), seq: r.seq }));
  }

  async emit(e: RunEvent) {
    const cur = this.ctx.storage.sql.exec(`INSERT INTO events (body) VALUES (?) RETURNING seq`, JSON.stringify(e)).one();
    const line = this.enc.encode(`data: ${JSON.stringify({ ...e, seq: cur.seq })}\n\n`);
    for (const w of this.streams) w.write(line).catch(() => this.streams.delete(w));
  }

  async alarm() {
    // pipeline wired in later (src/worker/pipeline.ts)
    const { runStudio } = await import("./studio");
    await runStudio(this);
  }
}
