import type { Env } from "./env";

// Asset storage on Workers KV: key "<runId>/<path>", content type in metadata.
export async function putAsset(env: Env, key: string, data: Uint8Array | string, type: string) {
  await env.KV.put(key, data, { metadata: { type } });
}

export async function getAsset(env: Env, key: string): Promise<{ data: ArrayBuffer; type: string } | null> {
  const r = await env.KV.getWithMetadata<{ type: string }>(key, { type: "arrayBuffer", cacheTtl: 3600 });
  if (!r.value) return null;
  return { data: r.value, type: r.metadata?.type ?? "application/octet-stream" };
}

// Gallery index: one small KV entry per finished run, key "index/<runId>".
export type RunSummary = { runId: string; name: string; link: string; direction: string; identity: string; at: number };

export async function indexRun(env: Env, s: { runId: string; status: string; input: { link: string }; company?: { name: string }; brief?: { direction: string }; direction?: { name: string }; identity?: string }) {
  if (s.status !== "done" || !s.company) return;
  const e: RunSummary = {
    runId: s.runId,
    name: s.company.name,
    link: s.input.link,
    direction: s.direction?.name ?? s.brief?.direction ?? "",
    identity: s.identity ?? `/a/${s.runId}/kit/07-identity/identity-sheet-2400.png`,
    at: Date.now(),
  };
  await env.KV.put(`index/${s.runId}`, JSON.stringify(e), { metadata: e });
}

export async function listRuns(env: Env, limit = 30): Promise<RunSummary[]> {
  const r = await env.KV.list<RunSummary>({ prefix: "index/", limit: 1000 });
  return r.keys.map((k) => k.metadata!).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, limit);
}
