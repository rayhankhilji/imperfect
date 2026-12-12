# Prompts and briefs used for builddit

Verbatim from the session log. Paths are from the cloud machine; change them for your setup.

## 1. Delightful design brief (tool output from design_brief_from_board)

Generated from the client's board "builddit official brand". This was the brief for v11.

# Design brief: builddit brand
From 30 references (7 with a measured design note). Intent: the builddit brand identity (wordmark, symbol, palette, type, character) and then its landing page.

## Look
- Ground: **light** (7 dark, 22 light references)
- Mostly: brand 15, desktop 7, illustration 3
- Recurring traits: light 22, ai 14, minimal 7, pastel 7, dark 7, flat 6, crafted 6, grid-led 5, devtools 5, monochrome 5

## Colour tokens (from the palettes, weighted by prominence)
```css
:root {
  --bg: #fefefe;
  --surface: #eaf0e8;
  --text: #111111;
  --muted: #515151;
  --accent: #fe0031;
  --accent-2: #3059f2;
  --accent-3: #b7cc3f;
}
```
- Checkmyfile: ground #4a2f2f; tiles in eight pastels; black glyphs only.
- Marshmallow: body #ff88c8, eye white #fbf8f5 (from the SVG fill), pupil #2d2d28.
- Mercury: #111111 on transparent.
- Anthropic: #101010 on #fefefe.
- Cognition: blacks #1a1a1a, #383838; greys #888884, #c4c4c1; paper #e8e8e8.

## Type
- Named in the notes: Inter (1), Archivo Black (1)
- Classes: grotesk (1)
- Anthropic: heavy grotesque capitals, similar to Inter Bold or Archivo Black, set with +2% tracking.
- Devin: none.

## Spacing
- Values that recur: 48px, 55px, 80px (use as the scale)
- Checkmyfile: 364 px tiles, 48 px gap, 25% radius, glyph at 63% of the tile.
- Cognition: ≈ 55 px margin to the ruler frame; line spacing 20 to 80 px, tighter at the top.
- Devin: focal arc centre-right; flat teal at left and top.

## Moves to borrow (one per reference)
- Checkmyfile (`checkmyfile-pastel-app-tiles-for-credit-serv-f213`): give each category a pastel tile and draw every glyph as a solid black shape with knock-outs.
- Marshmallow (`marshmallow-blob-symbol-e4b7`): one silhouette, two discs, off-centre pupils; skip the mouth and let the pupils carry the expression.
- Mercury (`mercury-mercury-01-ff1a`): put a hairline ornament next to a plain, widely spaced wordmark, with the roundel at about three times the cap height.
- Anthropic (`anthropic-wordmarks-6a9d`): replace one letter with a symbol from your sector's own vocabulary and keep spacing identical.
- Cognition (`cognition-american-forge-statue-ascii-b302`): show the same subject as photo and as text, in hard-edged slabs with matched grain.
- Cognition (`cognition-cognition-ai-10-jpg-9023`): use real technical drawings, inverted to white on grey with grain, as a backdrop for an engineering brand.
- Devin (`devin-film-scan-blur-teal-hand-7394`): use a blurred photographic gesture as a backdrop, with warm colour in one stroke only and flat teal left clear for the UI.

Open any reference with get_reference(id) to see the image and the full note. Borrow structure and rhythm, not the brand. 9 unread handoffs from Delightful: call get_latest_handoff

## 2. Brand exploration brief (BRIEF.md, read by 10 parallel subagents)

# builddit — brand exploration brief

You have **complete creative agency** over what builddit looks like. Nine other designers are
working on this brief in parallel, so take a bold, distinct point of view and commit to it fully.

## What builddit is

builddit is an **ADE (agentic development environment)**: a desktop IDE where engineers direct
fleets of AI coding agents running in parallel. The people it is for build rockets that will fly
to Mars, run hundreds of millions of simulations to cure cancer or to tune F1 cars, and build the
software behind national defence tech. The top 0.001% of engineers.

The brand should feel modern, high-quality and from the future. It should have a quiet, cult-like
pull that makes the people who use it feel special — like being let into something. It is **not**
fun or playful, not a mascot, not startup-cute, and not generic "AI slop" (no purple gradients, no
glowing brains, no neon circuit boards).

Do **not** literally show rockets, F1 cars, labs or military gear. Those describe the ambition, not
the imagery.

## Your assets (all in `/home/user/builddit-ade-website/brand-explorations/_kit/`)

- `logo/`: the logo is fixed. Use it, do not redraw or distort it. You can recolour it (the SVGs
  are simple fills/strokes).
  - `symbol-*.svg`: the full mark (a hexagonal form built from lines).
  - `symbol-small-*.svg`: simplified mark for small sizes.
  - `wordmark-*.svg`: "builddit" wordmark.
  - `lockup-*.svg`: symbol + wordmark.
  - `app-icon.svg`, `app-icon-1024.png`: the current app icon.
  - Colour variants exist as separate files (plasma, bone, graphite, white). "plasma" is an old
    accent colour; you do not have to use it.
- `fonts/`
  - `BuildditHex-Solid` / `BuildditHex-Line` (.woff2 + .ttf): the custom display face. **Lowercase
    letters only**, plus space, hyphen and period. No digits. Capitals map to lowercase.
  - `inter-latin.woff2` (Inter, variable), `jetbrains-mono-latin.woff2` (JetBrains Mono).
  - You may use other fonts only if you can load them offline from these files; there is no
    network for web fonts. Use `@font-face` with absolute `file://` paths or relative paths.
- `refs/ref-17.jpg … ref-21.jpg`: five brand sheets by top studios. **Look at all five first.**
  They are the bar for **layout and quality**: bento grids of tiles, a logo on a colour field, a
  palette strip, a strong photo with a small UI card on it, merch, a poster in an environment, a
  logo-derived pattern, a type specimen. Use them for structure and inspiration. Do not copy their
  brands, colours or imagery, and do not name them anywhere.
- `previous-attempt.jpg`: the last attempt (black + orange). The client said "idk man". Do not
  redo it.

### Image generation (GPT image)

```bash
python3 /home/user/builddit-ade-website/brand-explorations/_kit/gen.py OUT_DIR [--aspect 16:9|3:4|1:1|4:5|9:16] [--ref IMG] "prompt" ["prompt 2" ...]
```

- It blocks until done (1–4 minutes) and prints `OK <path>` for each image. Use a Bash timeout of
  600000. Put several prompts in one call so they run in parallel.
- Ten designers share one image account. Budget **about 8–12 images total**; spend them well.
- End every prompt with: `No text, no letters, no numbers, no logos, no markings, no watermark.`
  Then place the real logo yourself in HTML/SVG on top. (Generated text and fake logos look bad.)
- Write prompts like a photographer or art director: subject, lens, light, materials, colour,
  composition, and where the empty space is for the logo.
- `--ref` lets you pass an existing image (for example your own earlier output) to keep a style
  consistent or to edit it.
- If it fails with a connection error, the server may be down. Run `pgrep -af "cli.js serve"`.
  If nothing is listed, wait 30 s and try again once; if it still fails, carry on without new
  images and say so in your notes.

### Rendering

Build the sheet as an HTML page and screenshot it with Playwright:

```bash
NODE_PATH=$(npm root -g) node /home/user/builddit-ade-website/brand-explorations/_kit/shot.js file:///ABS/PATH/sheet.html /ABS/PATH/sheet.jpg 2400 2
```

(args: url, output, viewport width, device scale factor). Python with Pillow and numpy is
available for image work (masking, compositing, grading, patterns). SVG is welcome.

**Look at your own renders** with the Read tool (it shows images) and iterate. Check crops at full
resolution, not only the whole sheet. Plan on at least two rounds of critique and fixes.

## What to deliver

Work only inside your own folder (given in your task). Deliver:

1. `sheet.jpg`: **one brand sheet**, about 2400 px wide at 2× scale, any height. A bento grid of
   roughly 8–12 tiles that shows the whole identity: logo usage, colour, type, imagery,
   applications (for example app icon, merch, poster, product UI moment, signage, a pattern or
   system element). Every tile should look finished and art-directed.
2. `sheet.html` and the assets it uses (copy generated images into your folder).
3. `NOTES.md`: 5–10 lines. Name of the direction, the idea in one sentence, palette hex values,
   type choices, and what you would do next.

## Quality rules (the client has rejected work for exactly these)

- **No random text everywhere.** No fake stats, no lorem ipsum, no filler labels, no
  "SYSTEM v2.1 // NODE 04" decoration. Text appears only where a real brand sheet would put it,
  and it must be short and intentional. Less is more.
- **Layering must be legible.** Whenever something sits on an image or colour, check that it is
  clearly visible (contrast at least 4.5:1 for text, 3:1 for the logo). No lines running under text.
- **Images must be excellent.** If a generated image is mediocre, regenerate or drop it. No
  cheesy sci-fi, no plastic CGI, no stock-photo vibes.
- **Nothing overflowing or clipped by accident.** Consistent gaps, alignment, corner radii.
- It should look like a top studio made it, not like it was vibe-coded.

## Rules

- No git commands. Do not touch files outside your folder (reading the kit is fine).
- No network access other than the local image server.
- Do not put any real person's name or email in the work.
- When you finish, reply with: the direction name, a 2–3 sentence description, and the absolute
  path of `sheet.jpg`.

## 3. Exploration dispatch prompt (one per subagent)

Sent to 3 Opus, 4 Sonnet and 3 Haiku subagents. Only the folder and the starting thought changed.

```
You are a senior brand designer at a top studio. Read the brief at /home/user/builddit-ade-website/brand-explorations/_kit/BRIEF.md first and follow it exactly. Look at all five reference images in _kit/refs/ and the logo files before you design.

Your working folder: /home/user/builddit-ade-website/brand-explorations/01-opus/ (create it). Work only there.

Optional starting thought, which you may ignore if you have a better idea: "material: if builddit were a physical object, what would it be made of?"

You have complete agency over the visual identity. Commit to one strong direction and execute it to a very high standard. Finish with the reply format given in the brief.
```

Starting thoughts, one per agent:

1. material: if builddit were a physical object, what would it be made of?
2. membership: the feeling of being let into something few people know exists.
3. colour: find one colour that nobody in software owns, and own it.
4. precision instruments: the calm of a perfectly made tool.
5. light: what does the brand look like as light rather than ink?
6. scale: the very large and the very small, side by side.
7. architecture: a brand that feels like a building you would want to work in.
8. restraint: say almost nothing, and make it land.
9. the night shift: the hours when the real work gets done.
10. signal and noise: one clear thing in a world of clutter.

## 4. Icon set brief

```
You are redesigning the interface icon set for "builddit", an agentic development environment: one engineer runs fleets of AI coding agents in parallel, each agent gets its own computer (Linux desktop, git worktree). Brand register: technocratic, precise, engineering-grade, frontier (think Cursor, Linear, Vercel Geist icons, Phosphor at its best, SpaceX/Anduril restraint). The client said the current set is weak and must be "a hell of a lot better".

Current set (for reference only, do not copy its weaknesses): /tmp/claude-0/-home-user/2b9b8b19-fe25-5592-a9ea-193ec3eabbe0/scratchpad/kit/icons.py (dict I of SVG path strings on a 24 grid, plus svg(name, color, sw)). Weaknesses: crude geometry, inconsistent optical weight, generic metaphors, square caps, some glyphs (branch, merge, pr) muddled.

Brand mark context: the logo is an isometric hexagon-cube made of parallel lines (30° isometric geometry). You may echo 30°/60° angles and hexagonal forms where it helps, but legibility and craft come first; do not force hexagons into every icon.

Deliverable: write /tmp/claude-0/-home-user/2b9b8b19-fe25-5592-a9ea-193ec3eabbe0/scratchpad/kit/icons2.py exposing the SAME interface: a dict `I` mapping names to SVG inner markup (paths/circles/rects as a string, using stroke="currentColor"-friendly unfilled geometry unless a deliberate filled detail), and `svg(name, color='currentColor', sw=1.5)` returning a complete `<svg viewBox="0 0 24 24" ...>` string. Keep these 24 names exactly: agent, agents, terminal, branch, merge, diff, desktop, play, pause, check, close, search, settings, folder, lock, bolt, review, stack, cloud, key, clock, split, cube, grid. Rules: 24x24 grid, 2px padding live area, 1.5 stroke, round caps and joins, pixel-snapped coordinates, consistent optical size (circles slightly larger than squares), consistent corner radius family, each metaphor instantly readable at 16px and refined at 48px. 'agent' should be a distinctive ownable glyph for an AI agent (not a robot face). 'agents' = several agents in parallel. 'desktop' = an agent's own computer. 'review' = code review. 'split' = side-by-side panes.

Verify visually: render a preview sheet with Playwright (require('playwright') works; chromium.launch() needs no options) showing all 24 at 16px, 24px and 48px, dark-on-light and light-on-dark, save it to /tmp/claude-0/-home-user/2b9b8b19-fe25-5592-a9ea-193ec3eabbe0/scratchpad/kit/icons2-preview.png, look at it with the Read tool, and iterate until every icon is crisp, consistent and unambiguous (at least two refinement passes). Do not edit any other file. Report back: the file path, the preview path, and one line per icon on any design decision worth knowing.
```

## 5. Brand kit brief

```
Build a complete, polished, downloadable brand kit zip for the brand "builddit" (always lowercase). Work only with local files; do not use the network except npm/pip installs if truly needed. Do not commit or push anything.
```

## 6. Image prompts: v11 identity photographs

Every prompt ends with: `No text, no letters, no numbers, no logos, no markings, no watermark.`

- Daytime sky photographed on medium-format colour film: soft cumulus clouds lit warm peach from below, drifting across a clean pale cerulean blue sky, a large open area of plain blue sky on the right half. Calm, high, quiet. Visible fine film grain, gentle softness, no sun, no birds, no planes.
- Abstract motion-blurred film photograph: a cool dusty blue-grey field with one soft diagonal streak of warm peach light and a faint prism flare, as if the camera moved during a long exposure. Analogue film grain, soft, calm, mostly empty, no recognisable objects.
- A high mountain ridge at night under long-exposure circular star trails, deep navy sky, a faint warm glow on the horizon at right, a snowy foreground meadow catching starlight. Cinematic, wide, quiet, photographed on film.
- Antique brass armillary sphere photographed straight on against pure black, hard single studio light from the upper left, every ring and engraved band crisp, large in frame, centred. Museum object photography, high detail, no stand clutter.
- Ancient Greek marble statue head of a young athlete, three-quarter profile looking up and to the right, dramatic raking light from the left, pure black background, museum photography, very sharp marble texture.
- A person walking past a pale concrete wall carrying a plain undyed light grey heavyweight cotton tote bag on the shoulder, cropped from chest to knees, black trousers, soft overcast daylight, editorial fashion photograph, the tote faces the camera flat and blank.

## 7. Image prompts: page backgrounds

Shared style suffix added to each (`$S`):

> Shot on medium format film, soft natural light, fine film grain, muted cool palette of pale sky blue with warm peach highlights, calm, minimal, very large empty negative space in the upper half, editorial premium technology brand campaign photograph. No text, no letters, no numbers, no logos, no markings, no watermark.

- Soft cumulus clouds drifting over a vast pale blue sky in late afternoon, seen from below.
- A long low monolithic concrete building with a perfectly horizontal facade, seen from very far away across an empty plain under a clear pale sky, tiny in frame, symmetrical.
- A calm sea horizon at dawn, flat glassy water, a thin layer of mist, pale peach and blue.
- An array of radio telescope dishes in a high desert plain at dusk, small in the lower third of the frame.
- Snow-capped mountain ridges rising above a sea of clouds at sunrise, aerial view from a plane.
- A sunlit minimalist studio interior with tall windows, soft window shadows on white plaster walls, one long pale wooden table, a single plant.
- Dense fog over layered dark pine forest ridges at dawn, soft atmospheric depth.
- Aerial view of a pale salt flat with faint straight geometric lines and soft pastel tones.
- Abstract soft defocused light, sky blue fading into peach, completely out of focus as if seen through frosted glass.
- A small satellite in orbit above Earth's limb, thin blue atmosphere glow, vast dark space above. Shot on film, fine grain, minimal, premium technology brand campaign. No text, no letters, no numbers, no logos, no markings, no watermark.
- A lone figure walking across a vast white sand dune under a pale blue sky, tiny in the lower third of the frame.
- Rain droplets on a window with a softly blurred city skyline at blue hour behind it, bokeh lights.
