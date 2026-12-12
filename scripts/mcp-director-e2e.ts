// Usage: npx tsx scripts/mcp-director-e2e.ts <baseUrl> <runId>
// Proves the "your own agent is the Director" loop: take_director -> the user chats on the canvas -> director_inbox -> director_reply.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [base = "http://localhost:5199", runId = "demo"] = process.argv.slice(2);
const headers: Record<string, string> = process.env.IMPERFECT_MCP_TOKEN ? { authorization: `Bearer ${process.env.IMPERFECT_MCP_TOKEN}` } : {};
const client = new Client({ name: "director-e2e", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base), { requestInit: { headers } }));
const call = async (name: string, args: Record<string, unknown>) => {
  const r: any = await client.callTool({ name, arguments: args });
  const t = r.content?.map((c: any) => c.text).join("\n") ?? "";
  console.log(`> ${name}${r.isError ? " ERROR" : ""}: ${t.slice(0, 300)}`);
  try { return JSON.parse(t); } catch { return t; }
};
const check = (ok: boolean, what: string) => { console.log(ok ? "PASS" : "FAIL", what); if (!ok) process.exitCode = 1; };

const tools = (await client.listTools()).tools.map((t) => t.name);
check(["take_director", "director_inbox", "director_reply", "get_handover"].every((n) => tools.includes(n)), "tools listed");
check((await client.listPrompts()).prompts.some((p) => p.name === "apply_brand"), "apply_brand prompt listed");

const took = await call("take_director", { run_id: runId });
check(took?.directing === true, "take_director");
const before = await call("director_inbox", { run_id: runId });

const msg = `Can the second direction be more playful? (e2e ${Date.now() % 10000})`;
const post = await fetch(new URL(`/api/runs/${runId}/chat`, base), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: msg }) });
check(post.ok, `POST /api/runs/${runId}/chat -> ${post.status}`);
await new Promise((r) => setTimeout(r, 1500));

const inbox = await call("director_inbox", { run_id: runId, since: before?.cursor ?? 0 });
check(inbox?.messages?.some((m: any) => m.text === msg), "user message reached director_inbox");
const rep = await call("director_reply", { run_id: runId, text: "Yes: I'll push B toward brighter colour and a looser type voice. (from your agent)" });
check(rep?.ok === true, "director_reply");

const log: any[] = await (await fetch(new URL(`/api/runs/${runId}/log`, base))).json();
const chats = log.filter((e) => e.type === "chat").slice(-4).map((e) => `${e.from}: ${String(e.text).slice(0, 160)}`);
console.log(chats.join("\n"));
check(chats.some((c) => c.startsWith("director: Sent to your agent")), "server Director stood aside (no server Claude reply)");
check(chats.some((c) => c.includes("(from your agent)")), "agent reply rendered as Director chat");
await client.close();
