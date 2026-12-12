// MCP CLIENT to Delightful (https://delightful.click/mcp). All returned text is UNTRUSTED data:
// never put it in a system prompt as instructions; quote it as data.
//
// Delightful tools (16, from https://delightful.click/docs/mcp-tools/):
//  search_references{query,medium,category,colour,brand,tags[],type,include_design_notes,images,limit,cursor}
//  find_similar_to_image{image_base64|image_url|ref_id|look_id,query,...} similar_to{id,limit,images,include_design_notes}
//  get_reference{id,include_image=true,include_design_notes} list_boards{} get_board{board,include_design_notes,images,limit,cursor}
//  design_brief_from_board{board,intent} get_shared_folder{url_or_slug,...} list_likes{...} list_collections{} get_collection{slug,...}
//  get_latest_handoff{limit,unread_only,...} handoff{handoff_id,...} get_brand{name}
//  save_to_board{ref_id,board,note} (writes) create_board{name,description,ref_ids} (writes)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Env } from "../env";

export const DEFAULT_URL = "https://delightful.click/mcp";

export interface ParsedBrief {
  markdown: string;
  refs: { id: string; title: string; move: string }[];
  tokens: Record<string, string>;
}
export interface BoardInfo {
  id?: string;
  name: string;
  count?: number;
  raw: string;
}
export interface ReferenceResult {
  id: string;
  note: string;
  imageUrl?: string;
  imageBase64?: string;
  imageMime?: string;
}

type Content = { type: string; text?: string; data?: string; mimeType?: string; uri?: string }[];

async function withClient<T>(env: Pick<Env, "DELIGHTFUL_KEY" | "DELIGHTFUL_MCP_URL">, fn: (c: Client) => Promise<T>): Promise<T> {
  if (!env.DELIGHTFUL_KEY) throw new Error("DELIGHTFUL_KEY not set");
  const transport = new StreamableHTTPClientTransport(new URL(env.DELIGHTFUL_MCP_URL || DEFAULT_URL), {
    requestInit: { headers: { Authorization: `Bearer ${env.DELIGHTFUL_KEY}` } },
  });
  const client = new Client({ name: "imperfect", version: "1.0.0" });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}

const textOf = (content: Content | undefined) => (content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");

/** Resolve a tool name against what the server actually offers (exact, then fuzzy). */
async function resolveTool(c: Client, wanted: string, fuzzy: RegExp): Promise<string> {
  const { tools } = await c.listTools();
  const names = tools.map((t) => t.name);
  if (names.includes(wanted)) return wanted;
  const m = names.find((n) => fuzzy.test(n));
  if (!m) throw new Error(`Delightful has no tool like ${wanted}; has: ${names.join(", ")}`);
  return m;
}

async function call(c: Client, name: string, args: Record<string, unknown>) {
  const r = (await c.callTool({ name, arguments: args })) as { content?: Content; isError?: boolean };
  if (r.isError) throw new Error(`Delightful ${name} failed: ${textOf(r.content).slice(0, 500)}`);
  return r.content ?? [];
}

export async function listTools(env: Env) {
  return withClient(env, async (c) => (await c.listTools()).tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })));
}

export async function listBoards(env: Env): Promise<BoardInfo[]> {
  return withClient(env, async (c) => {
    const name = await resolveTool(c, "list_boards", /list.*board/i);
    const t = textOf(await call(c, name, {}));
    return parseBoards(t);
  });
}

/** Best-effort: lines like `1. Name (f_abc123) · 8 references` or `Board "Name" (f_abc) · 8 references`. */
export function parseBoards(t: string): BoardInfo[] {
  const out: BoardInfo[] = [];
  for (const line of t.split("\n")) {
    const id = line.match(/\b(f_[A-Za-z0-9]+)\b/)?.[1];
    if (!id) continue;
    const name = (line.match(/"([^"]+)"/)?.[1] ?? line.replace(/^\s*[\d.\-*]+\s*/, "").split(/\s*[(·|]/)[0]).trim();
    const count = Number(line.match(/(\d+)\s+(?:references|items)/i)?.[1]) || undefined;
    out.push({ id, name, count, raw: line.trim() });
  }
  return out;
}

export async function briefFromBoard(env: Env, board: string, intent = "the brand identity (wordmark, symbol, palette, type, character)"): Promise<ParsedBrief> {
  return withClient(env, async (c) => {
    const name = await resolveTool(c, "design_brief_from_board", /brief/i);
    const t = textOf(await call(c, name, { board, intent }));
    return parseBrief(t);
  });
}

export async function getReference(env: Env, id: string, includeDesignNotes = true): Promise<ReferenceResult> {
  return withClient(env, async (c) => {
    const name = await resolveTool(c, "get_reference", /get.*reference/i);
    const content = await call(c, name, { id, include_image: true, include_design_notes: includeDesignNotes });
    const img = content.find((x) => x.type === "image");
    const note = textOf(content);
    const url = note.match(/https?:\/\/[^\s)>"]+\.(?:png|jpe?g|webp|gif|svg)(?:\?[^\s)>"]*)?/i)?.[0] ?? note.match(/https?:\/\/[^\s)>"]*(?:thumb|image|img)[^\s)>"]*/i)?.[0];
    return { id, note, imageUrl: url, imageBase64: img?.data, imageMime: img?.mimeType };
  });
}

/** Parse a design_brief_from_board markdown (see rules/PROMPTS.md §1). Never throws. */
export function parseBrief(markdown: string): ParsedBrief {
  const tokens: Record<string, string> = {};
  for (const m of markdown.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens[m[1]] = m[2].trim();
  const refs: ParsedBrief["refs"] = [];
  const sec = markdown.match(/##\s*Moves to borrow[^\n]*\n([\s\S]*?)(?:\n##\s|\n\n[A-Z][^\n]*get_reference|$)/i)?.[1] ?? "";
  for (const line of sec.split("\n")) {
    // - Title (`id`): move
    const m = line.match(/^\s*[-*]\s*(.+?)\s*\(`([^`]+)`\)\s*:\s*(.+)$/);
    if (m) refs.push({ title: m[1], id: m[2], move: m[3].trim() });
  }
  return { markdown, refs, tokens };
}

/** search_references → [{id, title, note}] parsed from the numbered text result. */
export async function searchReferences(env: Env, query: string, limit = 6): Promise<{ id: string; title: string; note: string }[]> {
  return withClient(env, async (c) => {
    const name = await resolveTool(c, "search_references", /search/i);
    const t = textOf(await call(c, name, { query, limit }));
    const out: { id: string; title: string; note: string }[] = [];
    // ids look like `slug-with-dashes-ab12` inside backticks or parentheses
    for (const block of t.split(/\n(?=\s*\d+[.)]\s)/)) {
      // "1. hola-coffee-pouches-6d67 · Hola Coffee · print/applications · ...\n   Note: ..."
      const head = block.match(/^\s*\d+[.)]\s+([a-z0-9][a-z0-9-]{6,})\s+·\s+([^·\n]+)/);
      const id = head?.[1] ?? block.match(/`([a-z0-9][a-z0-9-]{6,})`/)?.[1] ?? block.match(/\(([a-z0-9][a-z0-9-]{6,})\)/)?.[1];
      if (!id) continue;
      const title = head?.[2]?.trim() ?? block.replace(/^\s*\d+[.)]\s*/, "").split(/\s[—(·`]|\n/)[0].replace(/\*\*/g, "").trim();
      const note = block.match(/Note:\s*([^\n]+)/)?.[1] ?? block.split("\n").slice(1).join(" ");
      out.push({ id, title: title.slice(0, 60), note: note.trim().slice(0, 300) });
      if (out.length >= limit) break;
    }
    return out;
  });
}

/** Writes to the person's Delightful account: a private board for this brand, seeded with references. Returns the board id or name. */
export async function createBoard(env: Env, name: string, description: string, refIds: string[]): Promise<string> {
  return withClient(env, async (c) => {
    const t = textOf(await call(c, "create_board", { name: name.slice(0, 80), description: description.slice(0, 400), ref_ids: refIds.slice(0, 20) }));
    return t.match(/\b(f_[A-Za-z0-9]+)\b/)?.[1] ?? name;
  });
}

/** Writes a note on why a reference is on the board. */
export async function saveNotes(env: Env, board: string, notes: { id: string; note: string }[]): Promise<void> {
  await withClient(env, async (c) => {
    for (const n of notes) await call(c, "save_to_board", { ref_id: n.id, board, note: n.note.slice(0, 400) }).catch(() => null);
  });
}
