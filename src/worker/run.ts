import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";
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
