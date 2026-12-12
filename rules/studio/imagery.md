# Imagery and illustration

Imagery is where generated-looking brands give themselves away first: the glossy 3D blob, the
purple nebula, the robot hand touching a human hand. The direction exists to make every image
look like it came from the same considered source.

Outputs in `project/02-brand/imagery/`:
- `direction.md`: the rules below, filled in for this brand
- `direction.html`: rendered page with do and do-not examples side by side
- `samples/` or links into `project/assets/generated/<set>/`: an approved starter set

## 1. Decide what kinds of imagery the brand uses

Not every brand needs all of these. Pick, and say why:

| Kind | Used for | Notes |
|---|---|---|
| Illustration system | Concepts, features, empty states, onboarding | Usually vector or vector-like; drawn or traced, not raw generations |
| Character scenes | Hero moments, social, launches | Built from the character system |
| Photography | People, places, the real world the product touches | Real or photographic generated; never stock-smile |
| Texture and material | Backgrounds, cards, print feel | Grain, paper, fabric, noise; subtle |
| Demo backdrops | Behind product UI in demo clips and stills | Painterly or photographic scenes that frame the UI |
| Data and diagram style | Explaining how the product works | Belongs with the icon and type system |

## 2. Write the direction

For each kind in use, state:

- **Source of the idea.** Tied to the strategy and the colour concept. "Gouache landscapes in the
  palette's clay and moss, as if painted on the paper the neutrals come from."
- **Medium and technique.** Flat vector with one-step shadows; risograph two-colour with
  misregistration; gouache with visible brush; 35 mm film photography with natural window light.
- **Palette lock.** Which palette colours, in what proportion. Images use the brand palette or a
  defined extension, never whatever the generator picks.
- **Light.** Direction, quality and time of day, the same across the set.
- **Composition rules.** Horizon height, amount of empty space for overlaid UI or text, crop rules,
  one subject per image.
- **Detail level.** How much is too much at the size the image will be used.
- **People** (if any): who, doing what, how they are framed, how diverse, never looking at camera
  with stock smiles.
- **Do not.** A short list with a reason each, drawn from the category codes in `strategy.md`.

## 3. The generic AI look, to reject on sight

Reject and regenerate (or redirect) any image with:

- glossy plastic 3D shapes, chrome blobs, floating spheres and toruses
- violet-to-blue or neon gradients with particle dust, lens flares, nebulae
- glowing brains, circuit-board heads, holographic humans, robot and human hands touching
- isometric server rooms and floating cubes
- over-smooth skin, symmetrical faces, too-perfect teeth, waxy texture, extra fingers
- garbled text or fake UI in the image
- everything evenly sharp and evenly lit, no real depth of field or atmosphere
- cinematic teal-and-orange grading on every image

The fix is specificity: a named medium, a named place, a palette in hex, a light condition, a lens,
a period. See the `image-generation` skill for prompt craft.

## 4. Demo backdrops

The Motion Director stages product UI on backdrops for demo clips and stills. Brand sets the
backdrop language so the clips belong to the identity.

- Backdrops are calm behind the UI: the area where the UI sits is low in contrast and detail;
  interest lives at the edges.
- Painterly (gouache, oil, watercolour landscapes) or photographic (soft-focus interiors, landscapes,
  materials) in the brand palette. One family of scenes, not one-offs.
- Leave room: 16:9 for clips, with the UI at about 60 to 70 percent width, centred or offset by rule.
- Generate at the largest size and aspect available; upscale only with care (see the
  `image-generation` skill).
- Make 3 to 6 backdrops as a set so demos can vary while looking related.
- Check with a real screenshot of the UI placed on top before approving. A backdrop is judged with
  the UI on it, never alone.

## 5. Illustration system

- Define the parts: line weight (relative to the icon stroke), shape language (taken from the
  logo or character), shading model, palette, texture overlay or none.
- Make three spot illustrations and one larger scene as the proof. If the three do not look like
  one hand made them, the rules are not tight enough.
- Generated drafts are allowed as a starting point; finals are vector or cleaned, palette-locked
  rasters. Fix colours to exact tokens.
- Illustrations should work at the size they are used. Spot illustrations at 120 to 200 px need
  far less detail than a hero.

## 6. Photography

- Real photography is better when the client has it or can commission it. Write a shot list.
- Generated photography is acceptable for backdrops, textures and atmosphere; avoid generated
  people presented as customers or staff (that misleads).
- Grade all photos to one look (colour temperature, contrast, grain) so they sit with the palette.

## 7. Textures

- Grain or noise at low opacity can stop flat colour looking digital. Decide the amount once
  (for example 3 to 5 percent monochrome noise) and apply it in CSS or SVG (`feTurbulence`), not
  baked into every image.
- Paper, fabric or material scans: subtle, tileable, in the palette. Check for visible seams and
  repetition at 1440 wide.

## 8. Review

Put the samples on `direction.html` beside three references from the bible (`ref search
--category illustration` or `backgrounds`) and three category peers. The set should be clearly one
family, clearly the brand's, and clearly not the category default. Each image logged in
`prompts.md` with chat id and kept or not.
