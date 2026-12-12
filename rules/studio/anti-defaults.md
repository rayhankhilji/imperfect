# Anti-defaults

These are the marks of template and generated design. Each one is what you produce when you stop
deciding. A visitor may not name them, but they recognise them in under a second and file the page as
"another one". That is the cheapness: the page shows that nobody made a decision.

## The rule

Any item below may be used **only with a written reason tied to the brief**, recorded in the "Defaults
used" section of the page's design brief: what the item is, which visitor task or brand decision it
serves, and why the alternative is worse here. "It is standard", "it is clean" and "users expect it"
are not reasons unless you name the task. A reviewer who finds an item without a reason fails the page
on distinctiveness.

Some defaults are correct (a nav at the top, underlined links in body text, a form label above its
field). Conventions that help someone complete a task are fine with a one-line reason. Conventions that
only fill space are not.

## Layout

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Centred hero: eyebrow pill, two-line headline, one-line subhead, two buttons, product screenshot below | The single most common page on the web. Says nothing about this company | Derive the first screen from the one idea. Let the headline set the grid: asymmetric, left-aligned to a strong axis, type at a size that fills the measure, or the product itself as the first frame |
| Section stack: hero, logo wall, three features, big screenshot, testimonials, pricing, FAQ, CTA band, footer | Content poured into a template, not structure derived from an argument | Order sections by the belief sequence in the storyboard. Merge, cut, or invent sections to fit the evidence |
| Three (or four, or six) equal cards in a row | Equal weight means nothing is most important. The grid becomes a shopping shelf | Rank the items. Give the first one the space. Use a list, a table, a sequence, a single diagram, or one item per screen |
| Bento grid used because it is in fashion | Already a 2023 to 2025 trend marker; often fills tiles with filler to complete the box | Use only when the items really differ in size and kind and the grid shows it. Otherwise one strong composition |
| Everything centred | Centred text has two ragged edges and no axis; long centred text is hard to read | Left-align to a column line. Centre only short, isolated, ceremonial lines with a reason |
| Uniform section padding (every section 96px top and bottom) | Monotone rhythm; no sense of chapter or emphasis | Vary space by narrative weight. Big pauses before key beats, tight groups inside them |
| Max-width 1200 container with everything inside it | The page looks like a column in a void at 1440 and up | Use a grid with real margins; let images, colour fields and type bleed; let some elements break the column on purpose |
| Alternating image-left/text-right zigzag | Mechanical and predictable after the second row | Vary the composition by content. Or make it one continuous sequence |
| Floating badges and pills everywhere ("New", "Beta", "AI-powered") | Visual noise that reads as insecurity | One label if it is news, set in the type system, not a capsule |

## Typography

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Inter, Roboto, Open Sans, Poppins, Montserrat, system-ui, or the framework's font, as the brand face | These are the fonts you get when nobody chose. Inter in particular is the default voice of generated SaaS | Use the brand typeface from Phase 2. If you are choosing, choose for character and fit: a contemporary grotesk with real personality, a serif with presence, a mono with warmth. Licence it properly |
| One family, one weight jump (bold headline, regular body) | Hierarchy by default settings; no voice | A deliberate pairing or one family used across a wide size range with tuned tracking, optical sizes and a real scale |
| Headline at 48 to 64px, everything else 16 to 18 | Timid. The page has no scale contrast, so nothing feels important | Display type large enough to be a shape (often 96 to 200px at 1440), body at a comfortable 17 to 20px. Contrast is the hierarchy |
| Gradient text on the headline | A 2020 to 2024 trend marker that lowers legibility | Solid colour; let size, weight and space do the work |
| Default tracking on large type | Display sizes look loose and amateur without negative tracking | Tighten with size (see `craft.md`) |
| Eyebrow label in all caps above every heading | A crutch: the heading does not stand on its own | Only where it carries information (a section number, a category). Track it +0.06 to +0.1em |
| Lines 100+ characters long | Hard to read; signals no typographic care | 45 to 75 characters for body; set `max-width` in `ch` |
| Widows, one-word last lines on headlines | Visible carelessness | `text-wrap: balance` on headings, `pretty` on paragraphs, manual breaks where needed |

## Colour

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Purple-to-blue (or pink-to-orange) gradient, especially behind the hero | The default "AI" and "startup" colour. Instantly generic | Colour from the brand route. A single confident colour field, a tinted neutral, or a photographic or painterly backdrop with a reason |
| Pure white page, near-black text, one saturated accent blue | The framework theme | Tinted neutrals (OKLCH chroma 0.005 to 0.02 toward the brand hue), an accent used rarely and on purpose |
| Dark mode with neon glow and cyan accents | The "tech" costume | Dark as a designed surface: deep but not black, warm or cool by brand, accent chroma tuned for dark |
| Accent colour on everything (buttons, icons, links, headings, borders) | Accent stops meaning "act here" | Accent on 5 to 10 percent of the surface, reserved for the primary action and the signature |
| Grey shadows on coloured surfaces | Muddy; shows no light model | Shadows tinted to the surface hue, or no shadows |
| Glassmorphism: frosted blur panels over blobs | Trend marker; low contrast; heavy to render | Solid surfaces with clear edges, or real depth from a consistent light model |

## Components

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Rounded card (12 to 24px radius), 1px light border, soft drop shadow, icon in a tinted circle, bold title, two lines of grey text | The default component of every UI kit | Ask if it needs a container at all. Often type and space alone group content. If it does, design the container for this brand: its edge, radius family, surface and light |
| Icon in a coloured circle or rounded square above every feature | Decoration posing as information | An icon only where it aids scanning, drawn to the brand set, aligned to the text, no container |
| Pill buttons with gradient fill and glow on hover | Generic and loud | Buttons from the brand system: considered shape, weight, padding and states. Hover that changes one property clearly |
| Two buttons side by side ("Get started" and "Learn more") | Splits the decision; the second button is rarely needed | One primary action. A text link if a second path is truly needed |
| Testimonial cards with circular avatar, five stars, quote marks | Template social proof; reads as fake even when real | One strong quote set as type, with a real name and role. Or evidence: a number, a logo used in context, a case |
| Logo wall of grey logos in a row | Filler that every competitor has | Only if the logos are a reason to believe; otherwise one named customer story. If used, set at matched optical size, not matched width |
| FAQ accordion with chevrons | Fine as a convention; cheap when it is a dumping ground | Keep if visitors need it; write it as real answers; design the type and the open state |
| Default focus outline, default form controls, default scrollbars | The parts nobody designed | Design focus rings (2px, offset, brand colour, visible on every surface), inputs, selects, checkboxes |

## Imagery

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Stock 3D blobs, glossy abstract shapes, floating spheres | Means nothing; every AI site has them | Real product UI, the brand's character, or imagery from the brand's imagery style |
| "AI" signifiers: sparkle icon, glowing brain, neural-net nodes, robot, chat bubbles floating in space | Category cliché; tells the visitor nothing about this product | Show what the product does with a real screen or demo. If AI needs a symbol, Brand designs one |
| Screenshot in a fake browser chrome or tilted device mockup with heavy shadow | Template staging | Stage UI deliberately: cropped to the part that matters, on a designed backdrop, at a scale where text is readable, or live in code |
| Generic people photography (diverse team at laptop) | Stock; reads as filler | Real photography of real people, or none |
| Images in rounded boxes with equal gutters | The card default applied to pictures | Images that bleed, align to grid lines, and share one crop and colour treatment |

## Copy placement

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Headline that could belong to any company ("Build faster with AI") | No idea, so the layout has nothing to express | Headline written by a copywriter from the one idea. Design waits for real copy or uses labelled placeholder of the right length |
| Lorem ipsum or invented copy shaping the layout | Layout fitted to fake text breaks on real text | Placeholder copy written to the real length and labelled `[placeholder]` |
| Feature headings of two words plus a two-line description, repeated | Form-filling | Let each point take the length it needs |
| Big centred CTA band at the end ("Ready to get started?") | Template closing | End on the last belief and the action it earns |

## Motion

| Tell | Why it reads cheap | Do instead |
|---|---|---|
| Everything fades up 20px on scroll, staggered | The default scroll effect of every template library | Motion only where it explains or rewards (see `motion-principles`). Most content should already be there |
| Hover lift with shadow growth on every card | Generic "interactive" signal | Hover that reveals information or confirms affordance, quick (120 to 200ms), one property |
| Parallax for its own sake, looping gradient animation, cursor followers | Decoration that costs performance | Motion tied to the story, designed with Motion, with a reduced-motion version |
| Number counters animating up | Cliché; delays reading the number | Show the number |

## When you catch yourself

Stop and go back to the brief. Ask: what does this element do for the visitor here? What would a
studio known for one strong idea per page do? Find two references from the bible that solve the same
problem differently (see `using-references.md`). Then decide, and write the decision down.
