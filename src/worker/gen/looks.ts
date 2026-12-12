// Imagery "looks" reverse-engineered from real brand identities (Delightful library).
// A look is a HOW (medium + treatment), never a theme: the theme enters only via {subject}.
// Prompt order everywhere: 1 medium, 2 subject, 3 subject details, 4 setting/background, 5 stylisation.
// Not every look fits every company: the Director must pick by `fits`, never default to one.

export type Look = {
  id: string;
  name: string;
  fits: string;
  seenIn: string[];
  layers: string;
  prompt: string;
  avoid: string;
};

export const LOOKS: Look[] = [
  {
    id: "grainy-daylight-sky",
    name: "Grainy daylight sky",
    fits: "Calm, human, optimistic brands: health, mobility, climate, wellbeing, finance with a soft voice. NOT for loud, punky, technical or luxury-dark brands.",
    seenIn: ["Rivian", "Heidi Health", "Zipline"],
    layers: "One generated sky plate fills the full bleed; add film grain and a gentle vertical colour grade in code; type, logo or a small cut-out object (moon, framed picture) sits on top in the empty area.",
    prompt: "Unretouched daylight photograph of {subject}, small in the frame, soft haze, one streak of thin cloud, wide empty sky above. Slightly soft focus, visible film grain, pale washed {colours}, faded like a 35mm print.",
    avoid: "Dramatic god-rays, saturated HDR clouds, lens flare, dark vignettes, sharp over-processed detail; a sky with no grain looks like stock.",
  },
  {
    id: "cyanotype-print",
    name: "Cyanotype contact print",
    fits: "Craft, science, botanical, architecture, studios, slow-made goods, cultural institutions. NOT for fast, glossy, playful or tech-futurist brands.",
    seenIn: ["Elm", "Kalevala", "Jonathan Gibbs"],
    layers: "Generate one specimen print on a plain ground; cut it out and repeat it at shrinking scale over graph paper or a flat field with code; add paper grain and uneven edge; optionally recolour via duotone.",
    prompt: "Cyanotype sun print of {subject}, a single specimen centred, fine veins and edges visible as white silhouette. Deep Prussian blue paper, mottled uneven coating, brush-edge border, paper fibre. Colours: {colours}.",
    avoid: "Perfectly even blue gradients, glossy 3D look, several unrelated objects, digital glow; real cyanotype is flat, chalky and a bit blotchy.",
  },
  {
    id: "archival-painting-in-frame",
    name: "Archival painting in a cream frame",
    fits: "Heritage, wellness, hospitality, publishing, museums, slow-luxury, thoughtful AI/software wanting warmth. NOT for edgy, neon or deliberately modern brands.",
    seenIn: ["Metropolitan Museum of Art", "Cleveland Museum of Art", "Art Institute of Chicago"],
    layers: "Generate a flat painting crop and a separate full-bleed sky or colour field; in code place the painting inside a cream mount with thin border and shadow over the field; add paper grain and offset a second smaller copy.",
    prompt: "Scan of an old oil painting of {subject}, simple composition, soft brushwork, cracked varnish. Flat on a plain cream mount, thin pale border, no room scene. Muted antique palette tuned toward {colours}.",
    avoid: "Fantasy detail, glowing light, modern subjects rendered smoothly, frame with 3D bevel; it must look scanned and slightly faded, not freshly painted.",
  },
  {
    id: "engraving-torn-paper",
    name: "Engraving cut-out on torn paper",
    fits: "Intellectual, editorial, AI/research, science, publishing, craft. NOT for friendly consumer, kids, or glossy luxury.",
    seenIn: ["Anthropic", "Metropolitan Museum of Art"],
    layers: "Generate one engraved specimen on white; cut out and rotate it over two torn-paper colour shapes made in code; add halftone or grain, a paper edge shadow, and overprint.",
    prompt: "Black ink engraving of {subject}, single object seen flat, fine hatching and stipple shading, old textbook plate. On a ragged cream paper scrap over a torn coloured paper background. Slight ink spread, no gradients. Colours: {colours}.",
    avoid: "Digital smoothness, colour inside the engraving, clean vector edges, multiple objects, drop shadows that look like UI.",
  },
  {
    id: "ascii-dither-halftone",
    name: "Dither / ASCII / halftone rendering",
    fits: "Developer tools, AI, infrastructure, data, games, open-source, technical culture. NOT for soft wellness, food or heritage brands.",
    seenIn: ["Hermes Agent", "Elicit", "The Cup"],
    layers: "Generate a clean high-contrast greyscale photo or object; in code convert to ASCII, ordered dither or halftone dots in one ink colour; show the original beside it, or place the result on a grey paper card.",
    prompt: "Plain black and white studio photograph of {subject}, centred, strong tonal contrast, smooth even greys. Light grey seamless background, no texture. Made to be converted to dots, one ink colour from {colours}.",
    avoid: "Already-dithered output from the model, busy backgrounds, mid-grey mush, neon cyberpunk glow; let code make the pixels.",
  },
  {
    id: "holographic-foil-object",
    name: "Holographic foil & sticker object",
    fits: "Premium products, beauty, fashion, tech with a playful edge, events, packaging. NOT for rustic, heritage or earnest non-profit brands.",
    seenIn: ["Theurel & Thomas", "Antti Tapani", "AgentMail"],
    layers: "Generate a tactile object (envelope, tag, box corner) on a calm ground; overlay a faint monospace or pattern texture in code; add a holographic gradient mask on the foil parts, grain and a soft contact shadow.",
    prompt: "Product photograph of a paper {subject} with a small holographic foil sticker, crisp edges, real paper fibre. Resting on a plain matte surface, soft window light, one clean shadow. Mostly neutral with {colours} flecks.",
    avoid: "Rainbow over everything, plastic CGI sheen, floating objects with no shadow, clutter; foil should be one small accent.",
  },
  {
    id: "clay-paper-3d-objects",
    name: "Tactile clay / paper craft objects",
    fits: "Consumer apps, kids, food, playful SaaS, education, community brands. NOT for serious finance, law, luxury or industrial brands.",
    seenIn: ["Zim & Zou", "Help Scout", "illo"],
    layers: "Generate each object separately on plain colour; cut out in code and scatter or grid them on a flat colour field at varied scale; add soft shadows and a touch of grain.",
    prompt: "Handmade object photograph: {subject} made of modelling clay or layered coloured paper, slightly wonky, fingerprint marks. Single object, floating on a flat saturated backdrop, soft studio light. Colours: {colours}.",
    avoid: "Smooth CGI plastic, shiny render, perfect symmetry, character faces, scenes with many props; it must look physically made by hand.",
  },
  {
    id: "flat-spot-illustration",
    name: "Flat spot illustration with offset shadow",
    fits: "Fintech, utilities, productivity, marketplaces, anything needing a friendly, clear explainer vocabulary. NOT for artisanal, luxury or documentary brands.",
    seenIn: ["Cash App", "Price & Cost", "Wealthsimple"],
    layers: "Generate a sheet of separate flat objects on white; cut out and tile them into a loose pattern or scatter them on a field in code; recolour to a two-colour palette plus black; add hard offset shadows.",
    prompt: "Flat vector sticker-style illustration of {subject}, simple chunky shapes, black outline, two spot colours plus black. Isolated on plain white, hard offset shadow, no gradients, no texture. Colours: {colours}.",
    avoid: "Gradients, soft shadows, realistic proportions, generic isometric people, thin hairline detail; keep it chunky and sparse.",
  },
  {
    id: "grain-gradient-field",
    name: "Grain gradient colour field",
    fits: "AI, music, wellness, mobile apps, agencies; any brand wanting emotion without a literal picture. NOT for brands that must show a real product or heritage.",
    seenIn: ["Adaptive ML", "Suno", "Love Supreme Projects"],
    layers: "Generate a blurred colour field; in code add heavy film grain, a crisp thin line or glyph on top, and wordmark or UI in the clean area; optionally crop into poster-sized variants.",
    prompt: "Abstract out-of-focus colour field, two or three soft blobs of light bleeding into each other. Nothing recognisable, no subject but {subject} as a feeling only. Coarse film grain, matte, analogue glow. Colours: {colours}.",
    avoid: "Shiny plasticky mesh gradients, glowing orbs on black, purple-blue default, visible objects, stars or sparkles.",
  },
  {
    id: "hard-light-still-life",
    name: "Hard-light still life on paper",
    fits: "Food, drink, packaging, cosmetics, retail, craft goods, anything physical. NOT for purely digital products with nothing to hold.",
    seenIn: ["Valio", "Komero", "Kit Skincare"],
    layers: "Generate a product still life on a seamless coloured or white sweep; in code crop tight, place on a flat colour block, add a grid repeat of the same shot and grain; logo and type sit in the shadow-free area.",
    prompt: "Product still life photograph of {subject}, a few objects arranged simply with space between. On seamless paper, one hard window light throwing a long crisp shadow. Clean, honest, slightly flat. Paper colour {colours}.",
    avoid: "Moody dark kitchens, steam, splashes, glossy over-lit hero shots, props everywhere, rustic wood tables.",
  },
  {
    id: "dark-spotlight-product",
    name: "Spotlit product on black",
    fits: "Hardware, audio, gaming, premium tools with a confident engineering voice. NOT for approachable, food, wellness, kids or light-ground brands. (Dark-ground look.)",
    seenIn: ["Teenage Engineering", "Analogue"],
    layers: "Generate one object lit from a single beam on black; in code add subtle grain, a tiny spec-sheet text column and a cropped repeat of the object; keep the black almost flat.",
    prompt: "Industrial product photograph of {subject}, one object, front-on, every control and edge sharp. Pure black background, a single narrow beam of light from above, long falloff shadow. Neutral metal and grey with {colours} accent.",
    avoid: "Neon rim lights, smoke, reflections on glossy floors, sci-fi glow, cinematic drama; restraint is the point.",
  },
  {
    id: "bw-editorial-portrait",
    name: "Black and white editorial photo",
    fits: "Fashion, talent, agencies, arts, fragrance, luxury, personal brands. NOT for playful consumer, kids or colour-led tech brands.",
    seenIn: ["Avant Garde Artists Agency", "O.A. Devold", "Samba"],
    layers: "Generate monochrome photos in a consistent crop; in code set two or three small beside each other on a cream or black page, add a bright type bar, grain and fold or card shadow.",
    prompt: "Black and white editorial photograph of {subject}, plain pose, face turned or cropped away. Studio paper backdrop, soft side light, strong tonal range. Visible silver grain, slight blur on movement. One accent colour only: {colours}.",
    avoid: "Perfect skin, symmetrical stock smiles, glossy skin render, dramatic rim light, tinted sepia; faces are optional and should not be uncanny.",
  },
  {
    id: "riso-two-colour",
    name: "Two-colour riso / overprint",
    fits: "Culture, events, theatre, publishing, community, independent studios, food zines. NOT for corporate, medical or luxury brands.",
    seenIn: ["ATypI", "Royal Exchange Theatre", "Institute of Contemporary Arts"],
    layers: "Generate each ink layer as a flat shape or photo; in code multiply the layers in two spot inks with small misregistration, add halftone and paper grain; fold or collage printed sheets in the frame.",
    prompt: "Two-colour risograph print of {subject}, bold simple shapes, coarse halftone shading. Printed on uncoated off-white paper, inks overlapping where they cross, slightly off-register, uneven ink. Inks: {colours}.",
    avoid: "More than two inks, smooth gradients, perfect alignment, glossy mock-up, clean digital edges.",
  },
  {
    id: "pattern-repeat-system",
    name: "Geometric pattern repeat",
    fits: "Infrastructure, retail, institutions, marketplaces, anything needing a scalable ownable surface. NOT for intimate, handmade or photo-led brands.",
    seenIn: ["Panini Internazionale", "Back Market", "Swedavia"],
    layers: "Generate one simple tile or motif; tile, rotate and scale it in code on a grid, flip colour in alternating cells, add fine guide lines; use as ground behind logo and type.",
    prompt: "Flat graphic motif of {subject}, reduced to one bold geometric shape, perfectly isolated tile, symmetrical. Plain solid background, no shadow, no texture, crisp edges. Two colours only: {colours}.",
    avoid: "Organic scribbles, shading, many different shapes, photographic textures, kaleidoscopic complexity.",
  },
  {
    id: "type-as-image",
    name: "Type as the image",
    fits: "Type foundries, festivals, agencies, media, studios, bold challenger brands. NOT for brands that need a product, face or place.",
    seenIn: ["OH no Type Co", "New Bulgarian Typography", "Signal-A"],
    layers: "Do not generate an image for the word; render real type in code, stretched, cropped, stacked or outlined on a flat colour field; one generated texture or photo sits behind or inside letters as a clipped fill.",
    prompt: "Flat poster ground in solid colour with a rough paper surface, slightly worn print texture, nothing else. Empty centre and edges for type. Subject hint only: {subject}. Colours: {colours}.",
    avoid: "Letters drawn by the image model (they come out garbled), decorative swirls, drop shadows, glow, extra imagery.",
  },
  {
    id: "photo-cutout-collage",
    name: "Cut-out photo collage",
    fits: "Fashion, retail, social, media, creative communities, youth brands. NOT for calm clinical, luxury-minimal or serious institutional brands.",
    seenIn: ["Zigzag", "Gregor Collienne", "Agence Foudre"],
    layers: "Generate separate isolated photographs on plain backgrounds; cut out in code and scatter on a light field at varied scale with rotation, thin white borders and soft shadows; add a sticker label.",
    prompt: "Plain product or portrait photograph of {subject}, whole object visible, matter-of-fact. Isolated on a flat light grey background, soft even daylight, true colour. Wardrobe and props in {colours}.",
    avoid: "Busy backgrounds that block cut-outs, dramatic angles, filters, fantasy settings, objects cropped at the edge.",
  },
  {
    id: "coloured-paper-flatlay",
    name: "Overhead flatlay on coloured print",
    fits: "Cosmetics, pharmacy, stationery, small-batch goods, studios, health. NOT for large-scale infrastructure or software-only brands.",
    seenIn: ["Kit Skincare", "E45", "Keidel Pharmacy"],
    layers: "Generate an overhead product shot over a tinted printed paper (newsprint, menu card, pattern); in code apply a single-colour duotone to the ground, add grain, crop tight and set type or a label card.",
    prompt: "Overhead flatlay photograph of {subject}, two or three items, angled slightly. Lying on tinted newsprint or printed card, soft diffused daylight, gentle shadow. Whole scene tinted to one hue from {colours}.",
    avoid: "Perfectly styled Instagram props, marble, eucalyptus, golden hour, scattered petals, glossy reflections.",
  },
  {
    id: "one-hue-world",
    name: "One-hue photographed world",
    fits: "Bold challengers in AI, hardware, travel, energy or sport that want one unmistakable colour. NOT for brands with several equal colours or soft palettes.",
    seenIn: ["Letta", "Steady Energy"],
    layers: "Generate a physical scene or object with matching sky and ground colour; in code flatten the empty area to exactly one brand hue, add grain, and use the space for type; cut the subject out for reuse.",
    prompt: "Photographed model landscape or object, {subject}, textured, matt, handmade look. Everything in the frame and the empty backdrop is one single colour, {colours}, light from one side, two thirds of frame left empty.",
    avoid: "Multiple colours, realistic skies, atmospheric depth, drama; the single hue must own the frame.",
  },
];

export const IMAGE_RULES: string[] = [
  "Name the medium first (scan, print, photograph, cut paper, cyanotype) so the model commits to a material, not a mood.",
  "One subject, small or isolated, with large empty areas for type. The composer adds the rest; do not ask one prompt to be the whole page.",
  "Say what the light is (hard window light, overcast daylight, one beam), never 'beautiful' or 'dramatic' lighting.",
  "Ask for imperfection by name: film grain, uneven ink, misregistration, paper fibre, slight blur, off-register.",
  "Name the process or surface that makes the colour (washed print, spot ink, matte clay), not just colour words; pass the brand palette in explicitly.",
  "Plain backgrounds beat scenes: seamless paper, flat colour, white. Plain grounds are what the composer can cut out, repeat and tint.",
  "Generate raw material for effects: clean greyscale for ASCII or dither, isolated objects for cut-outs, a flat tile for repeats. Let code add grain, halftone, frames and repetition.",
  "Describe how it is made and what it looks like, never the brand's theme; the {subject} slot carries the topic and the look carries the craft.",
  "Never ask for text, logos or faces unless essential; models garble letters. Real type is set in code.",
  "Ban the AI defaults in every prompt: cinematic, moody, glowing, highly detailed, hyper-real, dramatic rim light, neon, bokeh, dark vignettes.",
];
