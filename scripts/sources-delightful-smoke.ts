// DELIGHTFUL_KEY=dl_live_... npx tsx scripts/sources-delightful-smoke.ts [board]
import { listTools, listBoards, briefFromBoard, parseBrief } from "../src/worker/sources/delightful";
// @ts-ignore node types not installed
import { readFileSync } from "node:fs";

const env: any = { DELIGHTFUL_KEY: process.env.DELIGHTFUL_KEY, DELIGHTFUL_MCP_URL: process.env.DELIGHTFUL_MCP_URL };
if (!env.DELIGHTFUL_KEY) {
  console.log("DELIGHTFUL_KEY not set; running offline parser check on rules/PROMPTS.md §1");
  const md = readFileSync("rules/PROMPTS.md", "utf8").split("## 2.")[0];
  const b = parseBrief(md);
  console.log("tokens:", b.tokens, "\nrefs:", b.refs.length, b.refs[0]);
  process.exit(0);
}
console.log((await listTools(env)).map((t) => t.name).join(", "));
const boards = await listBoards(env);
console.log(boards);
const board = process.argv[2] ?? boards[0]?.id ?? boards[0]?.name;
if (board) {
  const b = await briefFromBoard(env, board);
  console.log(b.markdown.slice(0, 800), "\ntokens", b.tokens, "\nrefs", b.refs.length);
}
