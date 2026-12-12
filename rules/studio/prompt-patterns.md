# Prompt patterns

Real asks in the house style for the common jobs, then the fix phrases that worked. The brands
here are invented. Copy the shape, not the content: every brand gets its own idea.

The shape of an ask:
- The chat where the look lives (or a new one with thinking mode on and the approved images
  attached), and `reference_usage` saying which image is which.
- The style described in the source's own words: the client's brief, their earlier chat, the
  image tool's own replies. If there are none, "the exact look of the reference images". Never
  your own material label.
- A few short paragraphs, in plain words: what to keep, what to make, what is happening, who wears
  what, what the world is.
- One or two closing sentences of hard constraints: aspect, where the empty space is, transparent
  background, one character only.
- No labelled lines, no parameter lists, no hex codes unless a colour is fixed by the brand, no
  "beautiful, premium, 8k".

## A themed scene with the client's characters (the model ask)

For an invented meal-kit app, Sprig, whose mascots are small sprouts. The client's brief calls the
style "soft 3D, smooth and matte like clay, with a very fine grain", so the ask uses those words
and no others. A new chat with thinking mode on, three images attached: two characters and the
current hero.

> These are our Sprig sprouts and our art style. The first two images are the characters, the
> third is our current hero image. Keep the exact same art style: soft 3D, smooth and matte like
> clay, with a very fine grain, the same cute simple faces, the same warm lighting and quality.
>
> Make a new very wide image where the sprouts are on a 1920s ocean liner, cooking a big dinner
> together for the captain's table. It should feel like a team at work: one stirring a huge pot,
> two passing plates along a line, one standing on another to reach the top shelf, and one tasting
> from a spoon with its eyes closed. Cute and a bit funny.
>
> The tall green one is the head chef: a little white chef's hat instead of its leaf. The others
> wear simple little striped aprons and nothing else. No full outfits, no random accessories, no
> logos, no text. All different bright colours and slightly different shapes, no two the same.
>
> The ship is a tiny cute liner in our style: a funnel, a few portholes, a rail, a lifebuoy. Keep
> it low and simple so the sprouts are the focus.
>
> Very wide 3:1. Everything sits along the bottom, and at least 60 percent of the image from the
> top is completely empty. Clear transparent background.

`reference_usage`: "Images 1 and 2 are the characters. Image 3 is the art style and world. Match
this style exactly."

Why it works: it describes the style in the client's own words, names what to keep before what to make, gives the characters one shared job,
gives the leader one swapped accessory and everyone else one plain garment, keeps the world low,
and puts the hard constraints last. The theme sets up a line the copywriter writes ("Dinner's on
deck"), which is typeset on the page, not in the image.

Stay in this chat for the next images in the same family and for fixes.

## A new character from an existing one

> This is our mascot. I love it: keep the exact look of the reference image, the same surface, the
> same face, the same warm light. Make a new one in the same family: blue, a little wider than
> tall, with one simple thing instead of the crown (a pair of round glasses). Not an outfit.
>
> One character, whole body, transparent background.

## A second character in the same family

> These two are our characters. Make a third in exactly the same style: yellow, the smallest of
> the three, slightly lopsided, no accessory at all. It should look like it belongs with the other
> two, standing next to them.
>
> One character, whole body, transparent background.

## A crowd

> The first image is our mascot family. Make a crowd of about a hundred of them in exactly this
> style, filling the bottom 40 percent edge to edge. Mixed bright colours all the way to the back,
> no patches of one colour. Different shapes and sizes, no two the same. Only about one in six
> wears anything, and it is one simple thing. Give them life through acting: a couple glancing at
> a neighbour, one asleep, one mid-laugh.
>
> Wide 16:9. The top 60 percent completely empty. Transparent background.

## A wide footer scene with empty space above

> The first image is our footer. Keep the style and the soft colours. The characters are tiny and
> just stand around while the houses and trees do all the work. Make them about twice as big and
> give them one job together, as a chain running left to right: passing parcels along to a little
> post office at the far right. Calm the world down: one small house at each end, low hills, a few
> flowers. The characters are the brightest things in it.
>
> Very wide 3:1, everything along the bottom, the top 60 percent empty, transparent background.

If the empty space comes back short, pad the canvas in code (`cutout.py --pad-top`), do not ask again.

## A backdrop for product UI

> A beautiful wide photograph of a lavender field at sunset, very saturated, the sun just below
> the hills. Shallow focus: the near rows soft, the far hills softer. The middle of the frame is
> calm, because a product window will sit on top of it. No people, no buildings, no text.
>
> 16:9.

Any blur or glass panel behind the window is added in code, so it stays adjustable.

## A banner series

First image, from a wide call of three or four different ideas:

> A beautiful saturated close-up of a single red poppy against a deep blue summer sky, low
> camera, the flower in the lower-left corner and the rest of the sky calm, because our logo will
> sit in the middle. Soft natural light. No text.
>
> 3:2.

Each further variant, with the approved first image attached:

> Same camera height, the same corner and size for the subject, the same light and softness as the
> attached image. Change the flower to a yellow lemon on its branch, and the sky to a warm dusk
> orange. Keep the middle calm. No text.
>
> 3:2.

`reference_usage`: "This is the approved first image of the series. Match its composition, light
and finish exactly; change only the subject and the colour."

## Fix phrases that worked

Say what is wrong first, then a few numbered fixes, then "Keep everything else exactly as it is."

- "Why has it got so many accessories. Keep it simple: one thing, not a full outfit."
- "The texture is gone. Go back to the exact texture of the reference, with no fuzzy halo."
- "It doesn't feel like a village. Add more homes along the bottom and make it wider."
- "They are just standing around. Give them one job they are doing together."
- "The accessories crept back. Remove the headphones, the glasses and the bow."
- "Remove the little flat comic marks around the characters. They look stuck on."
- "The crown is shiny plastic next to the soft body. Make it the same matte material as the body."
- "The white one is shaped like a cloud. Make it a normal smooth shape."
- "That went too far: the lines look like marble now. Go back to how it was before, one per character."
- "The world is louder than the characters. Calm it down: fewer trees, softer colours."
- "It needs at least 60 percent of the image from the top empty and clear."

What did not work: asking twice for a real transparent background when the model had painted a
