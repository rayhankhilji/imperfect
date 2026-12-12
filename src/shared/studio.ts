// Studio contract v2: shared by the pipeline (worker), the compositor, the canvas (React) and MCP.
// Everything a run makes is either a generated image, a vector logo, or a COMPOSITION:
// a layer stack (images + code effects + real vector logo + set type + shapes) rendered by code.

// ───────── composition (the layered look) ─────────

/** Pixel effects applied in code to an image layer. Colours are #RRGGBB from the palette. */
export type Effect =
  | { type: "none" }
  | { type: "dither"; colors: [string, string]; scale?: number } // Floyd–Steinberg, 2 colours, scale = pixel size (1-6)
  | { type: "duotone"; colors: [string, string] } // shadows → highlights
  | { type: "tritone"; colors: [string, string, string] }
  | { type: "gradientMap"; colors: string[] } // 2-5 stops, dark → light
  | { type: "halftone"; color: string; bg: string; cell?: number; angle?: number } // dot screen
  | { type: "posterize"; levels: number; colors?: string[] } // levels 2-6, optional palette remap
  | { type: "threshold"; colors: [string, string]; at?: number } // hard 1-bit cut
  | { type: "grain"; amount: number } // 0-1, on top of the untouched image
  | { type: "blur"; radius: number }; // px, for soft backgrounds

export type ShapeName =
  | "circle"
  | "semicircle"
  | "quarter"
  | "pill"
  | "arch"
  | "hexagon"
  | "triangle"
  | "ring"
  | "star"
  | "asterisk"
  | "blob"
  | "squircle";

interface LayerBase {
  x: number; // px in the comp's coordinate space, top-left of the layer box
  y: number;
  w: number;
  h: number;
  rotate?: number; // degrees, around the box centre
  opacity?: number; // 0-1
}

export type Layer =
  | (LayerBase & { kind: "image"; src: string; fit?: "cover" | "contain"; focus?: [number, number]; effect?: Effect; radius?: number })
  | (LayerBase & { kind: "rect"; fill: string; radius?: number; stroke?: string; strokeWidth?: number })
  | (LayerBase & { kind: "shape"; shape: ShapeName; fill: string; stroke?: string; strokeWidth?: number })
  | (LayerBase & {
      kind: "text";
      text: string; // may contain \n
      font: "display" | "text" | "mono" | string; // role, or an explicit font id from src/shared/fonts.ts
      weight?: number;
      size: number; // px
      color: string;
      tracking?: number; // em
      lineHeight?: number; // multiple of size
      align?: "left" | "center" | "right";
      box?: { fill: string; pad: number; radius?: number }; // highlight block behind the text
      frame?: string; // colour: draws a Figma-style selection frame with corner handles around the text
      bleed?: boolean; // allowed to run off the comp edge (big cropped type)
    })
  | (LayerBase & { kind: "logo"; variant: "symbol" | "wordmark" | "lockup"; color: string })
  | (LayerBase & { kind: "cursor"; label: string; color: string }) // collaborative cursor with a name tag
  | (LayerBase & { kind: "swatches"; colors: string[]; direction?: "row" | "column" | "grid"; labels?: boolean })
  | (LayerBase & { kind: "ascii"; src: string; cols: number; color: string; bg?: string })
  | (LayerBase & { kind: "pattern"; tile: "symbol" | "dots" | "lines" | "grid"; color: string; size: number; gap?: number })
  | (LayerBase & { kind: "icon"; src: string; color: string }); // a vector icon by id

export interface Comp {
  id: string; // c1, c2 ...
  name: string; // "Hero lockup", "Poster", "Social square" ...
  w: number;
  h: number;
  bg: string; // #RRGGBB
  layers: Layer[]; // bottom → top
  grain?: number; // 0-1 overall film grain on the final render
}

/** What the compositor needs to resolve layer references. */
export interface CompAssets {
  images: Record<string, Uint8Array>; // image id → encoded PNG/JPEG bytes
  logo: { symbolSvg: string; wordmarkSvg: string; lockupSvg?: string }; // currentColor SVGs
  icons?: Record<string, string>; // icon id → currentColor SVG
  fonts: { display: string; text: string; mono: string; displayWeight: number }; // font ids
}

// ───────── creative plan (the brain) ─────────

export interface StudioColour {
  name: string;
  hex: string;
  role: "ink" | "paper" | "primary" | "secondary" | "accent" | "support";
}

export interface Direction {
  name: string; // 1-3 words
  idea: string; // one sentence: the idea, not the look
  world: string; // the visual world in 2-3 sentences: materials, light, place, era, energy
  palette: StudioColour[]; // 4-7 colours; roles are derived in code from the colours themselves
  grounds?: string[]; // the palette colours pieces sit on as full backgrounds
  type: { display: string; text: string; mono: string; weight: number; feel: string }; // font ids
  imagery: { kind: "landscape" | "abstract" | "material" | "lifestyle" | "product" | "illustration" | "mixed"; look?: string; recipe: string }; // recipe = the image prompt style
  graphics: string[]; // the graphic language: shapes, layering moves, effects, type moves (4-8 specific moves)
  logoIdea: string; // what the symbol is, in one sentence
  never: string[];
  refs: string[]; // ids of references this direction borrows from
  // the brand genome (optional so older runs still load)
  rule?: string; // the idea as a rule the system obeys
  register?: string; // where it sits: e.g. "quiet technical", "loud playful"
  layout?: "collage" | "swiss" | "editorial";
  line?: string; // the one voice line, 5 words max
  descriptor?: string; // 2-4 lowercase words: what it is
  hero?: string; // the one hero colour (#RRGGBB)
  markGrammar?: "solid" | "inline" | "outline";
  treatment?: "grain" | "duotone" | "halftone" | "dither";
  ui?: { title: string; rows: { label: string; status: string }[]; prompt: string };
}

export interface GenImage {
  id: string; // g1, g2 ...
  job: "hero" | "texture" | "abstract" | "lifestyle" | "product" | "landscape" | "symbol" | "icon";
  model: string; // fal endpoint id used
  prompt: string;
  url: string; // /a/<runId>/gen/<id>.png
  w: number;
  h: number;
}

/** An ICP judge: a made-up person from the audience who loves the field's best brands. */
export interface Persona {
  name: string;
  age: number;
  city: string;
  role: string;
  loves: string[];
  notices: string;
  colour: string;
}

export interface TasteRef {
  id: string;
  title: string; // brand or project name
  image: string; // /refs/<file> or remote url
  tags: string[]; // e.g. "bold-colour", "type-led", "dither", "3d-glass", "editorial", "playful"
  moves: string[]; // concrete moves worth borrowing
  source: string; // where it came from
}

// ───────── new card kinds on the canvas (Card.kind) ─────────
// "shot"      data: { url, title, src }                         a real screenshot (input site or a niche peer)
// "direction" data: Direction & { index, chosen?: boolean }
// "gen"       data: { url?, prompt, model, job, developing? }   a raw generated image
// "logo"      data: { svg?, url?, name, developing?, killed? }  a vectorised symbol candidate
// "comp"      data: { url?, name, spec?: Comp, experiment?: number, developing? }  a composited tile
// "chat"      data: { from: "user" | "director", text }

// ───────── API (worker) ─────────
// POST /api/director        {messages:{role:"user"|"assistant",content:string}[], links:string[]} → {reply:string, brief:string}
// POST /api/runs            {links:string[], brief?:string, parent?:string, note?:string, from?:string} → {runId, canvasUrl}
// POST /api/runs/:id/choose {index:number}            pick a direction while the run waits (else the Director picks after 25s)
// POST /api/runs/:id/fork   {note:string, from?:string /* card id */} → {runId}   child run that reuses the parent's work
// GET  /api/runs/:id/tree   → {nodes:{runId, parent?:string, note?:string, name?:string, thumb?:string, status}[]}
// GET  /api/runs            gallery (unchanged)
