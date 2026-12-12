# Brand genome

The Director fills one of these per route. Every field is a decision, and the board, images and critics read it.

| Field | What it is | Example |
|---|---|---|
| rule | The idea, written as a rule the whole system obeys | "everything is built from one 8px stroke" |
| register | Where the brand sits | quiet technical |
| markGrammar | How the mark is constructed: solid, inline (concentric construction lines), outline. Stock shapes are banned | inline |
| type | Display, text and mono font ids (the type triad) | EB Garamond / Hanken Grotesk / IBM Plex Mono |
| hero | ONE hero colour. Neutrals are tinted toward it; at most one support colour. Proportions run hero > ink > fog > paper | #2C9AD6 |
| imagery.look + recipe | The image world. It never depicts the product, the name, the category or a literal metaphor of the name | cyanotype print |
| treatment | The one code treatment the images get | grain, duotone, halftone or dither |
| layout | The composition logic (see below) | swiss |
| line | One voice line, 5 words max, used once | "Slow is the point" |
| descriptor | 2–4 plain lowercase words | specialty coffee roaster |
| ui | A real screen from the product: title, 4 rows, input placeholder | — |

## Composition logics
- **collage**: overlapping layers at mixed scales, seeded jitter, with UI floating on images.
- **swiss**: a strict 4×3 grid, one large element against quiet tiles.
- **editorial**: one giant image plus a line of display type.

All three share these rules:
- Every board has scale contrast.
- Quiet tiles are allowed.
- No image is used twice.
- Copy appears on at most 3 tiles.

## Image slots
| Slot | Image |
|---|---|
| g1 | The mood world (hero) |
| g2 | A texture or material |
| g3 | One sculptural subject on a plain background. It gets dithered and turned into ASCII on the board |
| g4 | A landscape with quiet sky or ground. The app icon sits on it |
| g5 | A surprise |

Tote mockup: the real logo is rasterised and used as the reference image. Models: nano-banana-3/edit, falling back to gpt-image-2/edit.

## Kill-list
The kill-list (`KILL_LIST` in src/worker/studio.ts) is checked three times:
- when the Director writes routes;
- by the image critic;
- by the panel judge, which also runs a blind test: "could this belong to any brand?"

It rejects:
- a literal metaphor of the name or product, or an image of the product or category;
- fake cursors, selection boxes, boxed words, decorative UI chrome;
- dark cinematic renders, charred textures, teal-and-orange;
- more than one accent, or untinted grey neutrals;
- default bold condensed type doing all the work;
- a repeated slogan or a repeated image;
- a stock-shape mark, or anything resembling a real brand's logo;
- an equal-tile bento grid;
- copy on more than 3 pieces.

## Loop
1. The Director writes 3 genomes, kills the weakest on paper and replaces it.
2. The audience panel votes.
3. Images are made in slot order. The hero is the style anchor for the rest, and the critic applies the kill-list.
4. The Composer makes 6 pieces, and the panel judges them with the blind test.
5. The board is built in code from the genome and becomes the cover of the kit.
