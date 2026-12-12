import type { Env } from "./env";
import { getAsset, indexRun, listRuns } from "./store";
export { Run } from "./run";
import { handleMcp } from "./mcp/server";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p === "/mcp" || p === "/api/mcp") return handleMcp(req, env, ctx);

    if (p === "/api/dev/kit" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) {
      const { devKit } = await import("./devtest");
      return Response.json(await devKit(env));
    }

    // POST /api/runs  {link, mode, board?} -> {runId}
    if (p === "/api/runs" && req.method === "POST") {
      const body = (await req.json()) as { link: string; mode?: string; board?: string };
      const runId = crypto.randomUUID().slice(0, 8);
      const stub = env.RUN.get(env.RUN.idFromName(runId));
      await stub.fetch("https://run/start", { method: "POST", body: JSON.stringify({ ...body, runId }) });
      return Response.json({ runId, canvasUrl: `${url.origin}/r/${runId}` });
    }

    if (p === "/api/runs" && req.method === "GET") {
      return Response.json(await listRuns(env), { headers: { "cache-control": "public, max-age=30" } });
    }

    // POST /api/runs/:id/index -> add a finished run to the gallery (idempotent)
    const ix = p.match(/^\/api\/runs\/([\w-]+)\/index$/);
    if (ix && req.method === "POST") {
      const st = await env.RUN.get(env.RUN.idFromName(ix[1])).fetch("https://run/state");
      const s = (await st.json().catch(() => null)) as any;
      if (!s || s.status !== "done") return Response.json({ ok: false }, { status: 409 });
      await indexRun(env, s);
      return Response.json({ ok: true });
    }

    // /api/runs/:id/events (SSE), /api/runs/:id/state
    const m = p.match(/^\/api\/runs\/([\w-]+)\/(events|state|log)$/);
    if (m) {
      const stub = env.RUN.get(env.RUN.idFromName(m[1]));
      return stub.fetch(`https://run/${m[2]}${url.search}`, { headers: req.headers });
    }

    // /a/:runId/:path  -> R2 asset
    const a = p.match(/^\/a\/([\w-]+)\/(.+)$/);
    if (a) {
      const obj = await getAsset(env, `${a[1]}/${decodeURIComponent(a[2])}`);
      if (!obj) return new Response("not found", { status: 404 });
      const h = new Headers({ "content-type": obj.type });
      if (a[2].endsWith(".zip")) h.set("content-disposition", `attachment; filename="brand-kit-${a[1]}.zip"`);
      h.set("cache-control", "public, max-age=31536000, immutable");
      return new Response(obj.data, { headers: h });
    }

    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
