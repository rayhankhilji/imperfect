// Usage: npx tsx scripts/mcp-join-demo.ts <baseUrl> <runId>
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [base = "http://localhost:5192", runId = "demo"] = process.argv.slice(2);
const headers: Record<string, string> = process.env.IMPERFECT_MCP_TOKEN ? { authorization: `Bearer ${process.env.IMPERFECT_MCP_TOKEN}` } : {};
const client = new Client({ name: "mcp-join-demo", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base), { requestInit: { headers } }));

const call = async (name: string, args: Record<string, unknown>) => {
  const r: any = await client.callTool({ name, arguments: args });
  const t = r.content?.map((c: any) => c.text).join("\n");
  console.log(`> ${name}`, JSON.stringify(args), r.isError ? "ERROR" : "", "\n" + t + "\n");
  return r.isError ? null : JSON.parse(r.content[0].text);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

console.log("tools:", (await client.listTools()).tools.map((t) => t.name).join(", "), "\n");
const me = await call("join_canvas", { run_id: runId, name: "Claude Code", role: "building the app" });
if (!me) process.exit(1);
for (const [zone, text] of [["research", "Reading the research first."], ["directions", "Comparing the three directions."], ["marks", "Checking the logo marks."], ["kit", "Wiring the kit into the repo."]] as const) {
  await call("move_cursor", { run_id: runId, guest_id: me.guest_id, zone });
  await call("say", { run_id: runId, guest_id: me.guest_id, text });
  await sleep(500);
}
const sub = await call("join_canvas", { run_id: runId, name: "Sub-agent: type", role: "fonts" });
if (sub) {
  await call("move_cursor", { run_id: runId, guest_id: sub.guest_id, zone: "type" });
  await call("say", { run_id: runId, guest_id: sub.guest_id, text: "Pairing fonts." });
  await call("move_cursor", { run_id: runId, guest_id: sub.guest_id, x: 3000, y: 400 });
}
await client.close();
