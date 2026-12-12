# imperfect

**A brand team that never asks you a question.**

Paste one link. A team of agents researches the company, sets a direction from real references, draws a logo in pure geometry, and picks type and colour. They shoot the photography, critique every piece, and ship the whole kit: logos, icons, social images, slides, tokens and an identity sheet. You watch all of it happen live on a canvas where every agent has its own cursor. Then your coding agent pulls the brand into your repo through Imperfect's MCP server.

Live: https://imperfect.rayhankhilji.workers.dev · scripted demo run: `/demo`

![identity sheet](docs/identity-sheet.png)

## Why it exists

Last week I made the identity for builddit with agents, by hand: a reference board, a mark drawn in code on a 30° grid, one accent colour, AI photographs treated with grain and dither in code, and an identity sheet rendered in a headless browser. No designer, no Figma. Imperfect turns that hand-run process into one link. The rules the agents follow are the rulebook from that job, in [`rules/RULEBOOK.md`](rules/RULEBOOK.md), and the prompts that carried them are in [`rules/PROMPTS.md`](rules/PROMPTS.md).

## How it avoids slop

The quality comes from the process, not the model.

1. **Direction from real references.** With a Delightful board, the board is the brief. Without one, the Art Director writes three directions in parallel and the critic picks one in a line-up.
2. **The logo is geometry.** The Mark Designer chooses a construction system (isometric bands, radial arcs, square modules, a single cut, or a constructed letter) and writes exact SVG coordinates. No image model touches the mark.
3. **Hard rules in code.** Four colours: ink, paper, fog and one accent. Contrast is computed (WCAG): ink 12:1 or more on paper; the accent 3:1 as a shape, or 4.5:1 with ink on it. Competitor colours are scraped and flagged. Every mark must work at 16 px and in one colour. A banned list (rockets, lightbulbs, sparkles, brains, gradient blobs).
4. **AI images only for photographs**, then treated in code: grain, a tritone grade in the brand colours, a Floyd–Steinberg dither and an ASCII render.
5. **A critic with vision.** Every mark is rendered at 240, 64, 32 and 16 px, reversed and on the accent, and the critic looks at the pictures. It must kill at least one candidate; it gets two rounds. It also checks the photo contact sheet and drops frames with text, fake logos or plastic CGI. Rejected work stays on the canvas, struck through, with the reason.
6. **Truth check.** Copy on the kit comes only from the company's own README or site. No invented numbers, prices, quotes or customers.

## The team

| Agent | Does |
|---|---|
| Researcher | Reads the link (GitHub README, package.json and style files, or the site through Firecrawl), names competitors and scrapes their colours |
| Art Director | Reads the Delightful board, or writes three directions for a line-up; writes the brief everything else follows |
| Colourist | Ink, paper, fog and one accent; contrast and competitor checks in code |
| Typographer | Picks display, text and mono faces from 20 open fonts; outlines the wordmark to paths |
| Mark Designer | Three candidates from different construction systems, plus small-size versions and construction grids |
| Critic | Vision verdicts on marks, directions and photographs |
| Photographer | Four prompts in the rulebook's order, generated on fal, treated in code |
| Truth check | Scans every line for invented claims and AI tells |
| Producer | Renders every asset from SVG masters and zips the kit |

## Architecture

```
 browser (React canvas)                        coding agent (Claude Code, Cursor…)
   │  POST /api/runs        ▲ SSE events          │  MCP over HTTP  /mcp
   ▼                        │                      ▼
 Cloudflare Worker ── routes ──────────────────── MCP server (create_brand, get_status,
   │                                               get_brand, get_asset, get_install)
   ▼
 Durable Object per run
   · append-only event log (SQLite) → live SSE fan-out and replay
   · the pipeline: Researcher → Art Director → Colourist ∥ Typographer ∥ Photographer
                   → Mark Designer ⇄ Critic → Truth check → Producer
   │            │             │              │
 Claude API   fal (FLUX.2)   Delightful MCP  Firecrawl / GitHub
   │
 resvg-wasm (SVG → PNG), opentype.js (type → outlines), pure-JS grain/dither
   │
 Workers KV (assets, kit zip)
```

Everything is one Cloudflare Worker. A run is a Durable Object, so any number of people can open `/r/<id>` and watch the same run live, and a finished run replays from its event log (`/r/<id>?replay=1`, with 1× and 4×).

Every Claude call uses `claude-opus-5-5` with adaptive thinking, structured outputs, server-side fallbacks and a `stop_reason` check. Effort is high for the Mark Designer and the Critic, lower elsewhere.

## Security

- Linked pages and board text are wrapped in `<source>` tags and treated as data, never instructions.
- Every SVG the model writes is sanitised by a tokenizer-based allowlist before it is rendered or shown (no scripts, styles, foreignObject, event handlers, external or data URLs).
- The MCP server takes a bearer token (`IMPERFECT_MCP_TOKEN`). API keys live only in Worker secrets and never reach the browser or a prompt.

## Use it from your coding agent

```bash
claude mcp add --transport http imperfect https://imperfect.rayhankhilji.workers.dev/mcp
```

Then ask: "brand this repo with imperfect". The agent calls `create_brand`, shows you the canvas link, waits for `get_status`, and writes the files from `get_install` (Tailwind preset or v4 theme, `brand.css`, favicon, logo, OG image, font imports).

## Run it yourself

```bash
npm install
cp .dev.vars.example .dev.vars   # add your keys
npm run dev                      # http://localhost:5173
npm run deploy                   # Cloudflare
```

Keys: `ANTHROPIC_API_KEY`, `FAL_KEY`, optional `FIRECRAWL_API_KEY`, `DELIGHTFUL_KEY`, `GITHUB_TOKEN`, `IMPERFECT_MCP_TOKEN`.

## Built with

Claude (Anthropic API), fal (FLUX.2 pro), Firecrawl, Cloudflare Workers, Durable Objects and KV, resvg-wasm, opentype.js, fflate, React and motion. Fonts are OFL-licensed, listed in `public/fonts/LICENSES.md`.

**Disclosure:** the reference step reads boards from [Delightful](https://delightful.click), a tool I built before this hackathon. Imperfect works without it: with no board, the Art Director explores three directions and the critic picks one.

## Not done yet

- User accounts. It is a single shared instance today.
- A custom display typeface drawn per brand.
- A PDF guide and merch mockups.
