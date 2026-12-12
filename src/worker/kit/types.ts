// Kit producer contracts. Pure data in, SVG strings out. No fs, no DOM.

export interface TextMetrics {
  /** SVG path data, outlined glyphs. Origin = left end of the baseline (x 0, y 0), y grows down. */
  d: string;
  /** advance width in px */
  width: number;
  ascent: number;
  descent: number;
  capHeight: number;
  xHeight?: number;
}
export type TextFn = (text: string, sizePx: number, opts?: { tracking?: number; x?: number; y?: number }) => TextMetrics;
/** Injected outlined-text functions. Templates never import fonts. */
export interface T {
  display: TextFn;
  text: TextFn;
  mono: TextFn;
}

export interface KitColour {
  hex: string;
  name: string;
  contrast: number;
}

export interface KitInput {
  /** injected outlined-text functions */
  T: T;
  /** product name exactly as the product writes it */
  name: string;
  wordmarkText: string;
  palette: { ink: KitColour; paper: KitColour; fog: KitColour; accent: KitColour };
  type: { display: string; text: string; mono: string; tracking: number; weight: number };
  mark: {
    svg: string; // viewBox 0 0 240 240, currentColor
    smallSvg?: string;
    gridSvg: string;
    name: string;
    system: string;
  };
  photos: { treated: string; dither: string; ascii?: { lines: string[] } }[]; // data URLs, 0..6
  /** the only sentence-level copy the kit may use. Real text from the product. */
  oneLiner: string;
  url: string; // domain
  brief: { direction: string; moodWords: string[] };
  /** optional real, short facts (max 3 used) for the content slide */
  points?: string[];
  /** optional real number for the big-number slide. If absent, a big-statement slide is made. */
  bigNumber?: { value: string; label: string };
}

export type Rasterize = (svg: string, opts: { width: number; background?: string }) => Promise<Uint8Array>;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type AssetGroup = "logo" | "icon" | "social" | "slides" | "tokens" | "identity" | "photo";

export interface KitFile {
  /** path inside the kit, e.g. "01-logo/symbol-ink.svg" */
  path: string;
  data: Uint8Array | string;
  w?: number;
  h?: number;
  group: AssetGroup;
  /** suggested thumbnail background for transparent assets (e.g. paper-on-transparent logos) */
  previewBg?: string;
}
