export interface Env {
  RUN: DurableObjectNamespace;
  ASSETS_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY: string;
  FAL_KEY: string;
  FIRECRAWL_API_KEY?: string;
  DELIGHTFUL_KEY?: string;
  DELIGHTFUL_MCP_URL?: string; // default https://delightful.click/mcp
  IMPERFECT_MCP_TOKEN?: string;
  GITHUB_TOKEN?: string;
}
