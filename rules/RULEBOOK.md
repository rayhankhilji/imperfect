# The builddit method: a rulebook

How the builddit identity, website, pages and brand kit were made by one AI agent, written so the
process can be repeated for any brand. Every rule here was used on builddit. The prompts that
carried them are in `PROMPTS.md`.

There is no hidden rule store and no fine-tuning. Everything travels as text: a brief file the
agent reads, a prompt that points at it, and the feedback the client gives. The leverage comes
from three things: references before making, rendering and looking at every output, and refusing
claims that cannot be checked.

---

## 1. The stack

| Job | Tool | Notes |
|---|---|---|
| Agent | Claude Code, cloud session | One lead agent; subagents for parallel exploration and packaging. |
| Taste and references | Delightful (MCP connector) | Read the client's board, then `design_brief_from_board` turns it into tokens, type, spacing and "moves to borrow". |
| Photography | gpt-image-mcp (`rayhankhilji/gpt-image-mcp`) | Runs ChatGPT image generation through the client's own account, as a local HTTP server with a small `gen.py` wrapper. |
| Image treatment | Python + Pillow + numpy | Grain, dither, ASCII, colour match, upscaling, crops. |
| Vector art | Python writing SVG | Logo, typeface outlines, isometric drawings, technical plates. |
| Rendering and checking | Playwright + Chromium | Every sheet, page, PNG and PDF is rendered from HTML, then screenshotted and looked at. |
| Site starting point | Remake (`rubenhassid1/remake`) | Captured a reference site as static files; a swap script then replaced every word, colour, image and logo. |
| Hosting | Cloudflare Pages + `wrangler` | Static deploy; custom domain attached through the Cloudflare API. |
| Logos of partner brands | Simple Icons (npm) | Real path data, never redrawn by hand. |

Not used: Figma, Illustrator, templates, UI kits, stock photos. The `studio` repo was not used on
builddit; see section 9 for how it fits.

---

## 2. The process

1. **Collect taste before designing.** Read the client's moodboard (Delightful board). Generate a
   design brief from it. Write down what they have already rejected and why.
2. **Go wide once, in parallel.** Ten subagents each built one complete brand sheet from the same
   brief, each with a different optional starting thought (material, membership, colour,
   precision, light, scale, architecture, restraint, night shift, signal). Three model tiers,
   so the spread was real.
3. **Show, get a verdict, narrow.** The client rejected all ten ("horror") and pointed back at their
   own board. The lesson: when the client has a board, the board is the brief. Wide exploration is
   for when they do not.
4. **Build the system from the board.** One accent colour, grain skies, dither, hairline technical
   drawings, the mark on its construction grid. Assemble it as one identity sheet.
5. **Apply it to the real surface.** Swap the site: words, colours (every hex, 8-digit hex and JS
   `0x` colour), images, logos, menus, metadata. Then build the missing pages from a content file.
6. **Package.** Brand kit with every size and format, a PDF guide, colour files, fonts with
   licences, templates. Rendered, looked at, fixed, zipped.
7. **Ship and verify live.** Deploy, then load the real URLs in a browser and check them.

Every step ends with screenshots the agent has looked at, and a short report to the client that
says what is done and what is not.

---

## 3. Rules against slop

### Taste
1. **The client's taste wins.** Their feedback overrides every playbook. Log it and carry it
   forward. ("Purple isn't part of our brand." became: no purple anywhere, checked by a scan.)
2. **References before making.** Read the board or reference set first. Name what you borrowed.
   Borrow structure, rhythm and specific moves. Never copy a brand.
3. **No defaults.** If the honest reason for a choice is "that is what sites look like", choose
   again. No purple gradients, glowing brains, neon circuits, robot faces, mascots for serious
   products, stock-photo vibes or plastic CGI.
4. **One accent colour, used sparingly**: for the thing that is running, the thing that changed,
   the thing to look at. Everything else is ink on paper.
5. **Do not show the metaphor literally.** "For engineers who build rockets" does not mean
   rockets on the page. The ambition sets the tone, not the imagery.
6. **Less text, all of it real.** No fake stats, lorem ipsum, filler labels or "SYSTEM v2.1 //
   NODE 04" decoration. Text appears only where a real studio would put it.

### Craft
7. **Look at your own work.** Render everything, open the image, describe what you see, not what
   you meant. Check crops at full resolution, not only the whole sheet. At least two rounds of
   critique and fixes.
8. **Layering must be legible.** Text on an image or colour: 4.5:1 contrast. Logos: 3:1. No lines
   running under text. Check the contrast; do not trust your eye.
9. **Nothing clipped or overflowing by accident.** Consistent gaps, alignment and radii. Measure
   horizontal overflow at 390, 768, 1000 and 1440 px.
10. **Images must be excellent.** A mediocre generated image is regenerated or dropped, never
    shipped.
11. **Draw marks and type in code, not with image AI.** The logo, typeface, icons and diagrams are
    geometry (SVG on a defined grid, fixed stroke and pitch). Image AI makes photographs only.
12. **Generated images carry no text.** End every image prompt with: "No text, no letters, no
    numbers, no logos, no markings, no watermark." Place the real logo and type on top in HTML or
    SVG.
13. **Real partner logos come from a real source** (Simple Icons), never redrawn.
14. **Motion is calm.** Draw-in lines, slow drift, a pulse on live state. Always a
    reduced-motion fallback.

### Truth
15. **Say what is true.** No invented customers, quotes, funding, certifications, prices, user
    counts or reply-time promises. Product claims come from the product's own README or docs.
    When a price is unknown, show none.
16. **Label what is not wired.** A form that sends nothing says so. A download that does not exist
    says so. Placeholders are listed in the report.
17. **Report gaps.** Every report ends with what was not done, not checked, or assumed.

### Words
18. **Plain, short, specific.** Simplified Technical English: one idea per sentence, active voice,
    common words, no hype. Headlines lowercase in the display face.
19. **No AI tells.** No "seamless", "unlock", "elevate", "revolutionize", "in today's fast-paced
    world", triplet lists for rhythm, or em-dash flourishes.

### Safety
20. **Secrets never go in files, prompts to subagents, or the repo.** Use them only as inline
    environment variables on the command that needs them. Tell the client to roll any key pasted
    in chat.
21. **No personal details** of the client in public content or outbound requests.

---

## 4. How a subagent brief is written

A brief is a file, not a chat message. Every brief has these parts, in this order:

1. **What the thing is and who it is for**, in two short paragraphs.
2. **What it must feel like, and what it must not** (with the rejected attempts named).
3. **The fixed assets**: logo files, fonts, colours, with paths. "Use it, do not redraw it."
4. **The bar**: reference images to look at first, with the rule "structure, not brand".
5. **Tools**, with exact commands: image generation, rendering, a budget of images.
6. **What to deliver**: exact file names and paths, size, format.
7. **Quality rules**: the rules the client has rejected work for, stated as checks.
8. **Boundaries**: work only in your folder; no git; no network except named tools; no personal
   data.
9. **Reply format**: what to send back (paths, a few lines, what was not done).

The dispatch prompt itself stays short: role, "read the brief first and follow it exactly", the
working folder, one optional starting thought, "commit to one strong direction".

---

## 5. How image prompts are written

Write like a photographer or art director, in this order:

1. **Medium**: "photographed on medium-format colour film".
2. **Subject**, small and specific: "a long low monolithic concrete building … tiny in frame".
3. **Light and time**: "late afternoon", "raking light from the left", "blue hour".
4. **Palette**: the brand's colours in words: "pale sky blue with warm peach highlights".
5. **Composition and empty space**: where the logo and text will sit: "very large empty negative
   space in the upper half".
6. **Texture**: "fine film grain, gentle softness".
7. **Exclusions**: the no-text line, plus "no sun, no birds, no planes" or similar.

Keep a shared style suffix (`$S`) so a whole series matches. Generate several in parallel, look at a
contact sheet, and drop the weak ones. Then treat them in code: upscale, unsharp mask, add grain,
crop, fade into the page with a mask.

---

## 6. How a page is built

- **Content in one data file** (`content.py`): plans, FAQs, posts, principles. Facts only from
  the product's docs.
- **A generator** (`build.py`) writes each page from shared parts: head, frosted header with menus,
  photo hero, sections, CTA band, footer. One stylesheet with tokens on `:root`.
- **Hero pattern**: full-bleed photo, text in the sky, a mask that fades the photo into the page
  colour, so there is no edge.
- **Product proof**: real product UI where possible (see section 8). Otherwise an HTML/CSS mock
  that is labelled as one inside the project.
- **Check**: Playwright screenshots of every page at 1440 and 390, the menus open, a mobile menu
  open, horizontal overflow measured, console errors read. Look at every screenshot.

---

## 7. How the brand kit is packaged

`01-logo` (SVG masters; PNG at 16–2048 and lockups at 240–3840 wide; app icons, favicons) ·
`02-colour` (palette sheet, JSON, CSS, ASE, GPL, Tailwind) · `03-type` (fonts with licences,
specimen PDF) · `04-icons` · `05-imagery` (plates, photography, style note) · `06-templates`
(OG, X, LinkedIn, avatars, editable HTML sources) · `07-identity` (the sheet) · `README.pdf` (the
guide). Rasters are rendered by Chromium from the SVG masters, so masks and fonts are exact.

---

## 8. Product UI in marketing (next step)

Capture the real app rather than drawing a mock: run it in the cloud on a virtual screen (Xvfb)
with a scripted demo agent and seeded demo data, drive it with Playwright over CDP, and record each
scene as a script so it can be re-run whenever the UI changes. Finish the footage in code (window
frame, backdrop, cuts) and encode small looping MP4/WebM with a poster.

---

## 9. Turning this into a product

The `studio` repo already formalises most of this, and goes further: a Director, five leads,
workers and writers; phases with gates; a reference library with a search tool; a blind
"line-up" test and an independent critic; a copy linter; a taste round at onboarding; a measured
type and grid file; and an export step for client deliverables.

What builddit added that the studio can absorb:

- **The client's own board as the brief** (Delightful `design_brief_from_board`) before any
  wide exploration.
- **Remake as the build starting point** when the client points at a site they admire, followed
  by a full swap and a scan for leftovers (names, links, colours, alt text, metadata).
- **Truth rules as hard checks**: a scan for invented numbers, prices and quotes before ship.
- **Vector-first marks**: logo, typeface and icons generated as geometry, never by image AI.
- **The domain step**: attach the custom domain and repoint DNS through the Cloudflare API,
  leaving mail records alone.

A product built on this needs four things running: an agent runtime (Claude Code), a reference
source (Delightful or the studio's library), an image source (gpt-image-mcp), and a headless
browser for rendering and checking. Everything else is files and prompts.
