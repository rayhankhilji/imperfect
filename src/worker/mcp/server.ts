import { getAsset } from "../store";
// Stateless Streamable HTTP MCP server (Workers-safe: web-standard transport, no Node APIs).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import type { Env } from "../env";
import type { BrandState, RunEvent } from "../../shared/types";
import { buildInstall, colours, USAGE_RULES } from "./install";

type Result = { content: any[]; isError?: boolean };
const text = (t: string): Result => ({ content: [{ type: "text", text: t }] });
const fail = (t: string): Result => ({ content: [{ type: "text", text: t }], isError: true });
const json = (o: unknown) => text(JSON.stringify(o, null, 2));

const runId = z.string().regex(/^[\w-]{1,64}$/).describe("Run id returned by create_brand");

const stub = (env: Env, id: string) => env.RUN.get(env.RUN.idFromName(id));

/** Brand state for a run. Prefers DO /state; falls back to folding /log. Returns null if unknown. */
async function loadState(env: Env, id: string): Promise<BrandState | null> {
  try {
    const r = await stub(env, id).fetch("https://run/state");
    if (r.ok) {
      const s = (await r.json()) as BrandState;
      if (s && typeof s === "object") return s;
    }
  } catch {}
  try {
    const r = await stub(env, id).fetch("https://run/log");
    if (!r.ok) return null;
    const log = (await r.json()) as RunEvent[];
    if (!Array.isArray(log) || !log.length) return null;
    const s: BrandState = { runId: id, input: { link: "", mode: "fresh" }, refs: [], marks: [], photos: [], kit: [], stage: "queued", pct: 0, status: "running" };
    for (const e of log) {
      if (e.type === "run") {
        if (e.input) s.input = e.input;
        if (e.status === "done") s.status = "done";
        if (e.status === "error") (s.status = "error"), (s.error = e.error);
      } else if (e.type === "stage") (s.stage = e.stage), (s.pct = e.pct);
      else if (e.type === "state") Object.assign(s, e.patch);
    }
    return s;
  } catch {
    return null;
  }
}

const abs = (origin: string, u: string) => (/^https?:/.test(u) ? u : origin + u);

function build(env: Env, origin: string): McpServer {
  const server = new McpServer({ name: "imperfect", version: "1.0.0" });

  server.registerTool(
    "create_brand",
    {
      title: "Create a brand",
      description:
        "Start Imperfect: a team of AI agents that builds a complete brand identity (logo mark, palette, type, photography, kit) from one link. Pass the company's GitHub repo URL or website. Returns immediately with a canvas URL where the user can watch the agents work live. ALWAYS show the canvas_url to the user, then poll get_status every ~10s until status is 'done' (takes a few minutes), then call get_install to write the brand into the repo.",
      inputSchema: {
        link: z.string().url().describe("GitHub repo URL or website URL of the product to brand"),
        mode: z.enum(["fresh", "extract"]).optional().describe("'fresh' = new identity (default); 'extract' = keep and formalise the existing look found at the link"),
      },
    },
    async ({ link, mode }) => {
      const id = crypto.randomUUID().slice(0, 8);
      try {
        const r = await stub(env, id).fetch("https://run/start", { method: "POST", body: JSON.stringify({ link, mode: mode ?? "fresh", runId: id }) });
        if (!r.ok) return fail(`Could not start run (HTTP ${r.status})`);
      } catch (e: any) {
        return fail("Could not start run: " + (e?.message ?? e));
      }
      const canvas_url = `${origin}/r/${id}`;
      return {
        content: [
          { type: "text", text: JSON.stringify({ run_id: id, canvas_url }, null, 2) },
          { type: "text", text: `Show the user this URL now so they can watch the agents work live: ${canvas_url}\nThen poll get_status({run_id: "${id}"}) every ~10 seconds until status is "done".` },
        ],
      };
    },
  );

  server.registerTool(
    "get_status",
    {
      title: "Run status",
      description: "Progress of a brand run: current stage, percent complete and status ('running' | 'done' | 'error'). Poll until status is 'done' before calling get_brand / get_install.",
      inputSchema: { run_id: runId },
      annotations: { readOnlyHint: true },
    },
    async ({ run_id }) => {
      const s = await loadState(env, run_id);
      if (!s) return fail(`No run found with id "${run_id}". Check the id returned by create_brand.`);
      return json({ run_id, stage: s.stage, pct: s.pct, status: s.status, error: s.error, canvas_url: `${origin}/r/${run_id}` });
    },
  );

  server.registerTool(
    "get_brand",
    {
      title: "Get the brand",
      description:
        "The brand spec once the run has produced it: company name, design brief, colour palette (ink/paper/fog/accent hex with contrast), typography (display/text/mono fonts), chosen logo mark id, usage rules, and the list of kit assets with absolute URLs. Use get_install if you want ready-to-write files instead.",
      inputSchema: { run_id: runId },
      annotations: { readOnlyHint: true },
    },
    async ({ run_id }) => {
      const s = await loadState(env, run_id);
      if (!s) return fail(`No run found with id "${run_id}".`);
      const mark = s.marks.find((m) => m.id === s.chosenMark);
      return json({
        run_id,
        status: s.status,
        stage: s.stage,
        pct: s.pct,
        company: s.company?.name,
        one_liner: s.company?.oneLiner,
        brief: s.brief,
        tokens: { palette: s.palette ? { ...colours(s), colours: s.palette.colours, rationale: s.palette.rationale } : undefined, type: s.type },
        chosen_mark: s.chosenMark ? { id: s.chosenMark, name: mark?.name, system: mark?.system } : undefined,
        direction: (s as any).direction,
        compositions: ((s as any).comps ?? []).map((x: any) => ({ id: x.id, name: x.name, url: abs(origin, x.url) })),
        images: ((s as any).gens ?? []).map((g: any) => ({ id: g.id, job: g.job, url: abs(origin, g.url), prompt: g.prompt })),
        usage_rules: USAGE_RULES,
        kit: s.kit.map((k) => ({ name: k.name, group: k.group, w: k.w, h: k.h, url: abs(origin, k.url) })),
        note: s.status === "done" ? undefined : "Run not finished; fields may be missing. Poll get_status.",
      });
    },
  );

  server.registerTool(
    "get_asset",
    {
      title: "Get one kit asset",
      description:
        "Fetch one generated file by its name from get_brand's kit list (e.g. 'logo/symbol-ink.svg', 'tokens/brand.css', 'social/og.png'). SVG, JSON, CSS and JS come back as text; PNG as an image.",
      inputSchema: { run_id: runId, name: z.string().min(1).max(200).describe("Asset name relative to the run, e.g. logo/symbol-ink.svg") },
      annotations: { readOnlyHint: true },
    },
    async ({ run_id, name }) => {
      if (name.includes("..") || name.startsWith("/")) return fail("Invalid asset name.");
      const obj = await getAsset(env, `${run_id}/${name}`);
      if (!obj) return fail(`Asset "${name}" not found for run ${run_id}. Use get_brand to list available assets.`);
      const lower = name.toLowerCase();
      if (/\.(png|jpe?g|webp)$/.test(lower)) {
        const buf = new Uint8Array(obj.data);
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        const mime = lower.endsWith(".png") ? "image/png" : lower.endsWith(".webp") ? "image/webp" : "image/jpeg";
        return { content: [{ type: "image", data: btoa(bin), mimeType: mime }, { type: "text", text: `${name} (${buf.length} bytes). URL: ${origin}/a/${run_id}/${name}` }] };
      }
      if (/\.(svg|json|css|js|mjs|ts|txt|md|html)$/.test(lower)) return text(new TextDecoder().decode(obj.data));
      return text(`Binary asset; download from ${origin}/a/${run_id}/${name}`);
    },
  );

  server.registerTool(
    "get_install",
    {
      title: "Get install files",
      description:
        "Ready-to-write files that apply the brand to a project: tailwind.preset.js (Tailwind v3), a Tailwind v4 @theme block, brand.css (CSS variables), public/favicon.svg, public/logo.svg, the OG image (as a url to download), a font import snippet, plus step-by-step instructions. Write each file to its path in the user's repo (fetch `url` entries as binary), then follow the instructions. Call once get_status says 'done'.",
      inputSchema: { run_id: runId, framework: z.enum(["next-tailwind", "vite-tailwind", "css"]).describe("Target stack") },
      annotations: { readOnlyHint: true },
    },
    async ({ run_id, framework }) => {
      const s = await loadState(env, run_id);
      if (!s) return fail(`No run found with id "${run_id}".`);
      if (!s.palette || !s.type) return fail(`Brand not ready yet (stage: ${s.stage}, ${s.pct}%). Poll get_status until status is "done".`);
      return json(buildInstall(s, origin, framework));
    },
  );

  return server;
}

export async function handleMcp(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (env.IMPERFECT_MCP_TOKEN) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${env.IMPERFECT_MCP_TOKEN}`) {
      return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null }), {
        status: 401,
        headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="imperfect"' },
      });
    }
  } else {
    console.warn("IMPERFECT_MCP_TOKEN unset: /mcp is open (demo mode)");
  }
  const origin = new URL(req.url).origin;
  const server = build(env, origin);
  // Stateless: fresh server + transport per request, JSON responses (no SSE needed).
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } catch (e: any) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: e?.message ?? "internal error" }, id: null }), { status: 500, headers: { "content-type": "application/json" } });
  }
}
