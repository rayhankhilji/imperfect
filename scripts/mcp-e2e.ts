// usage: npx tsx scripts/mcp-e2e.ts <mcp url> <run id>   (env IMPERFECT_MCP_TOKEN optional)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [url, runId] = process.argv.slice(2);
const token = process.env.IMPERFECT_MCP_TOKEN;
const client = new Client({ name: "e2e", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined }));
const show = (label: string, r: any) =>
  console.log(`\n## ${label}\n` + (r.content ?? []).map((c: any) => (c.type === "text" ? c.text.slice(0, 900) : `[${c.type} ${c.mimeType} ${c.data?.length} b64 chars]`)).join("\n"));
show("get_status", await client.callTool({ name: "get_status", arguments: { run_id: runId } }));
show("get_brand", await client.callTool({ name: "get_brand", arguments: { run_id: runId } }));
show("get_install", await client.callTool({ name: "get_install", arguments: { run_id: runId, framework: "next-tailwind" } }));
show("get_asset favicon", await client.callTool({ name: "get_asset", arguments: { run_id: runId, name: "kit/04-icons/favicon.svg" } }));
await client.close();
