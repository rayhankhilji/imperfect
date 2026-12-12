export interface Env {
  RUN: DurableObjectNamespace;
  KV: KVNamespace;
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY: string;
  FAL_KEY: string;
  AI?: any; // Workers AI: image fallback when fal is out
  MODAL_IMAGE_URL?: string; // Modal FLUX endpoint (modal/images.py); used before fal when set
  MODAL_IMAGE_KEY?: string;
  MODAL_TOKEN_ID?: string;
  FIRECRAWL_API_KEY?: string;
  DELIGHTFUL_KEY?: string;
  DELIGHTFUL_MCP_URL?: string; // default https://delightful.click/mcp
  IMPERFECT_MCP_TOKEN?: string;
  GITHUB_TOKEN?: string;
  PUBLIC_ORIGIN?: string;
}
