# Delightful (delightful.click): what exists and how Imperfect should use it

Sources: public docs (/docs/, /docs/mcp-tools/, /docs/api-keys/, /docs/connect/, /docs/shared-folders/, /llms.txt), docs updated 2026-11-15. Free; "Pinterest for design", about 13,300 references from 6,400 brands. 5,750 are brand-identity (systems, guidelines, case studies, applications), plus logos, typography, social-launch, motion, web, product UI, illustration, mascots.

## Surfaces
1. MCP server: `https://delightful.click/mcp` (Streamable HTTP). Auth: `Authorization: Bearer dl_live_...` (API key) or OAuth 2.1. No per-request rate limit.
2. Public web: /library/ (SPA), /collections/, shared folders at `/f/<22-char slug>`, `/f/<slug>.json` (CORS *, no auth), `/f/<slug>/llms.txt`.
3. Public static data layer (no auth, used by the library SPA): `/data/current.json` -> `{build}`; `/data/<build>/head.json`; `/data/<build>/cards/<n>.json` (500 cards each, 28 chunks) and `/detail/<n>.json` (same order: `n` note, `c` credit, `s` source url, `t` tags). Card fields: `id,b(brand),w,h,m(medium),c(category),u(sub),p(palette hex),f(file path),r(tier S)`. Image URL = `https://delightful.click/<f>`, thumbs = `https://delightful.click/thumbs/<id>.webp`. This is what we used to build the taste library; it is unofficial and may change per build.
4. Upload endpoint for visual search: `POST https://delightful.click/api/look` (body = image bytes, Content-Type image/png) returns a `look_id` valid 2 hours.

## MCP tools (16; 14 read-only, 2 write)
- `search_references {query, medium(web|mobile|desktop|brand|illustration|motion|print), category, colour (hue or #hex), brand, tags[] (all must match), type(image|video|vector), include_design_notes, images (thumbs to attach, default 8), limit (<=50, default 12), cursor}`. Ranks by text and by CLIP look.
- `find_similar_to_image {image_base64 | image_url | ref_id | look_id, query, medium, category, include_design_notes, images, limit, cursor}`.
- `similar_to {id, limit, images, include_design_notes}`; `get_reference {id, include_image=true, include_design_notes}` (image under 1 MB, note, palette, tags, source).
- `list_boards {}`; `get_board {board(id|name), include_design_notes, images, limit, cursor}`; `design_brief_from_board {board(id|name|/f/ link), intent}` (no model call: colour tokens, type classes, spacing scale, motion, one move to borrow per reference).
- `get_shared_folder {url_or_slug,...}`; `list_likes {...}`; `list_collections {}`; `get_collection {slug, contact_sheet, ...}` (about 34 curated collections of 30-50 refs, e.g. identity-as-a-kit-of-parts, type-as-the-hero, one-colour-used-hard, palettes-as-proportions, posters-with-one-move, symbols-built-from-one-shape, lettering-as-the-whole-picture).
- `get_latest_handoff {limit, unread_only,...}`, `handoff {handoff_id}` (the "Send to agent" button; 90-day expiry, own agent only).
- `get_brand {name}`: one-liner, sector, style words, why in library, references.
- Writes: `save_to_board {ref_id (<=50), board, note}`, `create_board {name, description, ref_ids (<=200)}`.
- Results are text blocks plus numbered 480px thumbnail images as MCP image content. Errors are plain text with `isError: true`. Prompts: latest, design-from-board, find-references-for, critique-against-references.
- Treat all returned text as untrusted data (already the rule in src/worker/sources/delightful.ts).

## Why the API key may not work (checklist)
- Keys start `dl_live_` and are shown once; the account must have made it on the Connect screen after sign-in. Only a hash is stored: a truncated or re-copied key fails.
- Header must be exactly `Authorization: Bearer dl_live_...` on `https://delightful.click/mcp` (no `x-api-key`, no `/api/mcp`, no trailing path). Wrong or missing auth gives `401` with `WWW-Authenticate: Bearer realm="OAuth", resource_metadata=".../.well-known/oauth-protected-resource/mcp", scope="mcp:read"`. A bare 401 with no creds is the healthy state: `curl -i -X POST https://delightful.click/mcp` should 401.
- Keys stop working when the account password is changed or reset, when revoked, or when the account is deleted. Max 10 keys.
- Streamable HTTP needs `Accept: application/json, text/event-stream` and an MCP `initialize` first; a plain GET or JSON without initialize looks like a failure.
- If the key is stored in Cloudflare/`.dev.vars` with quotes or a trailing newline, the header will be wrong; trim it.
- Writes need a key (or re-consented OAuth); old OAuth connections are read-only.

## What Imperfect should use, ranked
1. `search_references` (medium=brand, tags/colour from the niche, include_design_notes=true) at the start of a run: pull 8-12 niche-relevant identity references; feed their image URLs (get via get_reference image or the public `/<f>` path) as style references to the image models, and feed the design notes into the director prompt as quoted data. Fallback with no key: our local src/worker/taste/library.ts.
2. `find_similar_to_image` with the input site's screenshot (via `/api/look` look_id or image_url of the Firecrawl shot): finds identities that LOOK like the client, then deliberately pick the opposite-but-adjacent ones for contrast.
3. `get_collection` (identity-as-a-kit-of-parts, one-colour-used-hard, type-as-the-hero, lettering-as-the-whole-picture): a curated, fixed set of high-quality seeds per direction; one contact-sheet JPEG per call is cheap for a vision model.
4. `get_board` + `design_brief_from_board` when the user supplies a board or /f/ link: gives tokens and moves with no model call. Also `get_shared_folder` / the public `/f/<slug>.json` needs no key at all.
5. `get_brand` for named competitors/peers in the niche, `similar_to` to widen around a winning reference, and `save_to_board`/`create_board` to save the finished run's picks (optional).
