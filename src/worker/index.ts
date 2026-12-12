import type { Env } from "./env";
export { Run } from "./run";
import { handleMcp } from "./mcp/server";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p === "/mcp" || p === "/api/mcp") return handleMcp(req, env, ctx);

    // POST /api/runs  {link, mode, board?} -> {runId}
    if (p === "/api/runs" && req.method === "POST") {
      const body = (await req.json()) as { link: string; mode?: string; board?: string };
      const runId = crypto.randomUUID().slice(0, 8);
      const stub = env.RUN.get(env.RUN.idFromName(runId));
      await stub.fetch("https://run/start", { method: "POST", body: JSON.stringify({ ...body, runId }) });
      return Response.json({ runId, canvasUrl: `${url.origin}/r/${runId}` });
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
      const obj = await env.ASSETS_BUCKET.get(`${a[1]}/${a[2]}`);
      if (!obj) return new Response("not found", { status: 404 });
      const h = new Headers();
      obj.writeHttpMetadata(h);
      h.set("cache-control", "public, max-age=31536000, immutable");
      return new Response(obj.body, { headers: h });
    }

    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
