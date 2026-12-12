// fal.ai queue client. workerd-safe: fetch only.
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function falRun<T = any>(
  key: string,
  endpoint: string,
  input: Record<string, unknown>,
  opts: { timeoutMs?: number } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 150_000;
  const deadline = Date.now() + timeoutMs;
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const sub = await fetch(`https://queue.fal.run/${endpoint}`, {
      method: "POST", headers, signal: ctl.signal, body: JSON.stringify(input),
    });
    if (!sub.ok) throw new Error(`fal ${endpoint} submit ${sub.status}: ${(await sub.text()).slice(0, 300)}`);
    const job = (await sub.json()) as { request_id: string; status_url?: string; response_url?: string };
    // Sub-paths (e.g. /edit) are not part of the status/result URLs: trust the returned URLs.
    const statusUrl = job.status_url;
    const responseUrl = job.response_url;
    if (!statusUrl || !responseUrl) throw new Error(`fal ${endpoint}: submit returned no status_url`);
    let delay = 800;
    for (;;) {
      if (Date.now() > deadline) throw new Error(`fal ${endpoint} timeout after ${timeoutMs}ms`);
      const st = await fetch(statusUrl, { headers: { Authorization: `Key ${key}` }, signal: ctl.signal });
      if (!st.ok) throw new Error(`fal ${endpoint} status ${st.status}: ${(await st.text()).slice(0, 200)}`);
      const s = (await st.json()) as { status: string };
      if (s.status === "COMPLETED") break;
      if (s.status !== "IN_QUEUE" && s.status !== "IN_PROGRESS") throw new Error(`fal ${endpoint} status ${s.status}`);
      await sleep(delay);
      delay = Math.min(delay * 1.3, 2500);
    }
    const res = await fetch(responseUrl, { headers: { Authorization: `Key ${key}` }, signal: ctl.signal });
    if (!res.ok) throw new Error(`fal ${endpoint} result ${res.status}: ${(await res.text()).slice(0, 400)}`);
    return (await res.json()) as T;
  } catch (e: any) {
    if (e?.name === "AbortError") throw new Error(`fal ${endpoint} timeout after ${timeoutMs}ms`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Upload bytes to fal storage; returns a public URL usable in image_url(s). */
export async function falUpload(key: string, bytes: Uint8Array, contentType = "image/png"): Promise<string> {
  const init = await fetch("https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3", {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content_type: contentType, file_name: `in-${Date.now()}.${contentType.split("/")[1] || "png"}` }),
  });
  if (!init.ok) throw new Error(`fal storage initiate ${init.status}: ${(await init.text()).slice(0, 200)}`);
  const { upload_url, file_url } = (await init.json()) as { upload_url: string; file_url: string };
  const put = await fetch(upload_url, { method: "PUT", headers: { "Content-Type": contentType }, body: new Blob([bytes as BlobPart], { type: contentType }) });
  if (!put.ok) throw new Error(`fal storage put ${put.status}`);
  return file_url;
}
