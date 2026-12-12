// usage: npx tsx scripts/mcp-smoke.ts [http://localhost:8792/mcp] (env IMPERFECT_MCP_TOKEN optional)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = process.argv[2] ?? "http://localhost:8792/mcp";
const token = process.env.IMPERFECT_MCP_TOKEN;
const client = new Client({ name: "smoke", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined }));
const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));
const r = await client.callTool({ name: "get_status", arguments: { run_id: "nope1234" } });
console.log("get_status(fake):", JSON.stringify(r));
const r2 = await client.callTool({ name: "get_asset", arguments: { run_id: "nope1234", name: "logo/x.svg" } });
console.log("get_asset(fake):", JSON.stringify(r2));
if (process.env.CREATE) console.log("create_brand:", JSON.stringify(await client.callTool({ name: "create_brand", arguments: { link: "https://linear.app" } })));
await client.close();
