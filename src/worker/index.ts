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

    // POST /api/runs  {links[], brief?, parent?, note?, from?} -> {runId}
    if (p === "/api/runs" && req.method === "POST") {
      const body = (await req.json()) as { link?: string; links?: string[]; brief?: string; mode?: string; parent?: string; note?: string; from?: string; uid?: string };
      const links = (body.links?.length ? body.links : body.link ? [body.link] : []).map(normLink).filter(Boolean).slice(0, 4);
      if (!links.length && !body.parent) return Response.json({ error: "Add at least one link." }, { status: 400 });
      const runId = await startRun(env, { links, link: links[0], brief: body.brief?.slice(0, 4000), mode: body.mode ?? "fresh", parent: body.parent, note: body.note?.slice(0, 600), from: body.from, uid: (await accountOf(req)) ?? body.uid?.slice(0, 64) });
      return Response.json({ runId, canvasUrl: `${url.origin}/r/${runId}` });
    }

    // POST /api/director {messages, links} -> {reply, brief}
    if (p === "/api/director" && req.method === "POST") {
      const { director } = await import("./director");
      return Response.json(await director(env, (await req.json()) as any));
    }

    const uc = p.match(/^\/api\/runs\/([\w-]+)\/chat$/);
    if (uc && req.method === "POST") {
      return env.RUN.get(env.RUN.idFromName(uc[1])).fetch("https://run/userchat", { method: "POST", body: await req.text() });
    }
    const ch = p.match(/^\/api\/runs\/([\w-]+)\/(choose|fork|tree)$/);
    if (ch && ch[2] === "choose" && req.method === "POST") {
      return env.RUN.get(env.RUN.idFromName(ch[1])).fetch("https://run/choose", { method: "POST", body: await req.text() });
    }
    if (ch && ch[2] === "fork" && req.method === "POST") {
      const body = (await req.json()) as { note: string; from?: string; uid?: string };
      const st = (await (await env.RUN.get(env.RUN.idFromName(ch[1])).fetch("https://run/state")).json().catch(() => null)) as any;
      const links = st?.links ?? (st?.input?.link ? [st.input.link] : []);
      const runId = await startRun(env, { links, link: links[0], mode: "fresh", parent: ch[1], note: (body.note ?? "").slice(0, 600), from: body.from, uid: (await accountOf(req)) ?? body.uid?.slice(0, 64) ?? st?.input?.uid });
      return Response.json({ runId, canvasUrl: `${url.origin}/r/${runId}` });
    }
    if (ch && ch[2] === "tree") {
      const me = (await env.KV.get(`node/${ch[1]}`, "json")) as any;
      const root = me?.root ?? ch[1];
      const ls = await env.KV.list({ prefix: `tree/${root}/` });
      const nodes = (await Promise.all(ls.keys.map((k) => env.KV.get(k.name, "json")))).filter(Boolean) as any[];
      nodes.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
      return Response.json({ root, nodes });
    }

    // GET /api/projects?uid= -> this browser's projects, newest first, each with its branch tree + cover
    if (p === "/api/projects" && req.method === "GET") {
      const uid = (await accountOf(req)) ?? url.searchParams.get("uid") ?? "";
      if (!validUid(uid)) return Response.json({ projects: [] });
      const ls = await env.KV.list({ prefix: `proj/${uid}/`, limit: 60 });
      const entries = (await Promise.all(ls.keys.map((k) => env.KV.get(k.name, "json")))).filter(Boolean) as any[];
      const projects = await Promise.all(
        entries.map(async (e) => {
          const tl = await env.KV.list({ prefix: `tree/${e.root}/`, limit: 100 });
          const nodes = ((await Promise.all(tl.keys.map((k) => env.KV.get(k.name, "json")))).filter(Boolean) as any[]).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
          const runs = nodes.map((n) => ({ id: n.runId, parent: n.parent, note: n.note, created: n.at, status: n.status, name: n.name, thumb: n.thumb }));
          const cover = [...nodes].reverse().find((n) => n.thumb)?.thumb;
          const name = nodes.find((n) => n.name)?.name;
          return { ...e, name: name ?? e.title, cover, runs: runs.length ? runs : [{ id: e.lastRunId ?? e.root, created: e.created }], latest: e.lastRunId ?? nodes[nodes.length - 1]?.runId ?? e.root };
        }),
      );
      projects.sort((a, b) => (b.lastRun ?? 0) - (a.lastRun ?? 0));
      return Response.json({ projects });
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

function normLink(l: string): string {
  const t = (l ?? "").trim();
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

async function startRun(env: Env, input: Record<string, unknown>): Promise<string> {
  const runId = crypto.randomUUID().slice(0, 8);
  const stub = env.RUN.get(env.RUN.idFromName(runId));
  await stub.fetch("https://run/start", { method: "POST", body: JSON.stringify({ ...input, runId }) });
  const uid = String(input.uid ?? "");
  if (validUid(uid)) {
    try {
      const parent = input.parent as string | undefined;
      const root = parent ? (((await env.KV.get(`node/${parent}`, "json")) as any)?.root ?? parent) : runId;
      const key = `proj/${uid}/${root}`;
      const prev = (await env.KV.get(key, "json")) as any;
      let title = prev?.title;
      if (!title) {
        try { title = new URL(String((input.links as string[])?.[0] ?? input.link)).hostname.replace(/^www\./, ""); } catch { title = "Untitled"; }
      }
      const now = Date.now();
      await env.KV.put(key, JSON.stringify({ root, title, created: prev?.created ?? now, lastRun: now, lastRunId: runId }));
    } catch {}
  }
  return runId;
}

function validUid(u: string): boolean {
  return /^[a-z0-9-]{8,64}$/i.test(u);
}

/** Signed-in account (Cloudflare Access: Google or email one-time PIN) -> stable uid. Access verifies the login at the edge
 *  and sets this header; without Access the browser id is used. */
async function accountOf(req: Request): Promise<string | null> {
  const email = req.headers.get("cf-access-authenticated-user-email");
  if (!email) return null;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase())));
  return "acct-" + [...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
