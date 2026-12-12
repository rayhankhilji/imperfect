## Round 1: the ask

When the idea is open, one call with two to four different ideas, each its own job and chat. They
should differ in idea (a different world, a different action, a different theme), not in settings.
When the idea is set, one job, or two takes of the same ask to have a choice.

Write the ask in plain paragraphs (shapes in `prompt-patterns.md`). Attach the approved images and
say which is which in the ask and in `reference_usage`.

Open every result at full size. For more than four, build a sheet first:

```bash
node .claude/skills/image-generation/scripts/round-sheet.mjs <set folder>/round-1 --title "<set> round 1"
```

Write what you see in plain words, then pick one to carry on (or two, when they are close).

## Rounds 2 and on: the loop

1. **Name what is wrong**, bluntly, the way a client would: "why has it got so many accessories",
   "the texture is gone", "it doesn't feel like a village", "they're just standing around".
2. **Ask for two to four numbered fixes** in the same chat, each one plain sentence, and end with
   "Keep everything else exactly as it is." Say what is right too, so it stays ("the chain
   building the arch is exactly the idea").
3. **Look again** at full size and run the checklist.
4. **Log the round**: wrong, asked, came back.

### The checklist (every round)

- Does it still look like the client's style? Texture, material, proportions, face.
- Did anything creep in that nobody asked for? Props, accessories, shiny materials next to soft
  ones, little flat comic marks, text, extra limbs, off-model shapes.
- Is anything overdone since last round?
- Is the empty space really empty, and is the transparency real? Check the alpha in code:
  `python3 -c "from PIL import Image; im=Image.open('x.png'); print(im.mode, im.getchannel('A').getextrema() if im.mode=='RGBA' else '')"`.
- Would it be mistaken for another company's brand or mascot?
- Is the subject doing something, or just standing there?

### When to stop editing

- **Done**: the checklist is clean and the "what it must say" sentence is true of the picture. Do
  not keep polishing.
- **Open a new chat** only when the look has degraded after several edits, a painted checkerboard
  is stuck, the direction changes, or the model must change. Otherwise stay. A new chat gets
  thinking mode, the best image and the approved images attached, and what is still wrong.
- **Fix in code**: a painted checkerboard, missing empty space, a crop, a cut-out, overlay blur,
  grain. Never ask the model again for these (`cutout.py`, SKILL.md section 6).
- **Go back to the lead**: two new chats that do not converge, or a problem with the idea rather
  than the picture.

## Series: one approved image, then variants

For a banner series or a set of scenes, finish one image through the loop first. Then ask for each
variant in the same chat. If you must open a new chat, attach the approved image:

> Same camera height, the same corner and size for the subject, the same light and softness as the
> attached image. Change the place to ... and the colour to .... Keep the middle calm. No text.

`reference_usage`: "This is the approved first image of the series. Match its composition, light
and finish exactly; change only the subject and the colour." Put the variants side by side on a
sheet and check each against the approved image: subject size and corner, horizon, light, finish,
colour. Fix an outlier in its own chat with the approved image attached.


## Learned from live runs

From the studio's runs and the owner's own sessions (2026-11-14).

- **The idea beats the wording.** The biggest gains came from the brand idea (characters doing one
  shared job that shows what the product does; a themed world that sets up a line), not from
  prompt structure. A structured prompt for a drab brief still makes a drab image.
- **Keep the client's style; contribute inside it.** Adding a new mark to a loved character and
  changing its shape read as "flawed, weird" to the client; the scene idea in the same round was
  kept. Changes to the style are options to show, not changes to make.
- **The style in the source's own words.** The owner's characters were described by him and by the
  image tool as a "soft 3D pebble aesthetic": smooth, matte, clay-like, a very fine grain. Our asks
  called it "felt", and every round came back fuzzy and woolly; what we logged as texture drift was
  our own wrong word. Quote the source, or say "the exact look of the reference images".
- **Stay in the chat where the look lives.** The owner works in one long conversation, fixes and
  next images alike. A new chat is for degradation, a stuck checkerboard, a new direction or a
  model change. The approved images attached and a short plain ask gave strong first results
  either way. Saying which attached image is which ("the first is the picture to rework, the other two are the
  approved character") held the look.
- **Shared action makes a scene about the brand.** Characters standing in a pretty world could be
  any game. One chain of them handing something along and building together said what the product
  does. Quieten the world so the characters are the brightest things in it.
- **Edits drift.** Texture went fuzzier after one edit and had to be pulled back ("go back to the
  exact texture of the reference"); by the third edit a surface pattern had degraded at full size.
  Accessories and little flat comic marks creep back; shiny materials reappear next to soft ones.
  Name each and remove it.
- **Over-correction.** Asked to vary a feature more, the model overdid it; the next round had to
  pull it back ("go back to how it was before, one per character").
- **Painted checkerboards are sticky.** Inside one chat, two more asks did not replace a painted
  checkerboard with real transparency. `cutout.py --mode checker` removed it. Empty space above a
  scene was added by padding the transparent canvas (`--pad-top`), not by asking again.
- **Look-alikes are found late unless you look.** The owner noticed by accident that a character
  family resembled a large company's mascots. Run the nearest-neighbours test before the first call.
- **Thinking mode.** Pass `model` with the account's thinking model on every new chat (on
  2026-11-14, `gpt-6-t-mini`; check with `scripts/chatgpt-models.mjs`). A thinking job took about
  77 s to open and send and 38 s to generate. Edits keep their chat's model. The tool does not yet
  report whether thinking was used.
- **Tool behaviour.** `3:2` returns 1536x1024, `16:9` 1672x941, `3:1` 2172x724. A call returns in
  about 50 seconds; batches of 4 to 8 jobs in one call work. `transparent_background` is a request,
  not a guarantee.

## Failure modes and fixes

| Failure | How it shows | Fix |
|---|---|---|
| Accessory creep | props, outfits, stickers, logos on the characters | "Why has it got so many accessories. Remove ...; one simple thing, not an outfit." |
| Texture loss | surface goes fuzzy or plasticky, pattern smears | First check your own words: did you name a material the source never used? Then "Go back to the exact texture of the reference." Still degrading after several edits: a new chat. |
| Material clash | shiny plastic or metal next to soft materials | "Make the crown the same matte material as the body." |
| Flat marks | little comic ticks, sparkles, lines drawn round characters | "Remove the little flat marks around the characters." |
| Off-model shapes | stars, clouds, clovers among the characters | "Shape only like the reference: no stars, no clouds." |
| Standing around | characters posed in a pretty place | "Give them one job together: ..." |
| World too loud | houses, trees, bridges brighter than the characters | "Calm the world down: ... The characters are the brightest things." |
| Fake transparency | a painted grey and white checkerboard | `cutout.py --mode checker`, or a new chat. Never ask a third time. |
| Not enough empty space | the scene reaches too high | `cutout.py --mode none --pad-top 60%` on a transparent file; crop in code. |
| Text in the image | letters, signs, a fake signature | "No text anywhere; remove the lettering on ...". Never hide it under the lockup. |
| Look-alike | resembles another brand's mascot or mark | Stop. Back to the lead with the nearest neighbour named. |
| Subject in the lockup zone | the subject drifts to the middle | Say where it sits ("in the lower-left corner"); `focus` in the composer moves the crop. |
| Refusal or no image | job ends `no_image`, reply in `text` | Read the reply. Rephrase, or open a new chat. A plan limit means stop and report. |

