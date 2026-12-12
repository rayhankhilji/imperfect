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
