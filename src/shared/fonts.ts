// Curated, OFL-licensed fonts shipped as static latin-subset TTFs in public/fonts/.
export type FontCategory = 'grotesk' | 'neo-grotesk' | 'geometric' | 'serif' | 'display-serif' | 'mono' | 'display'

export interface FontEntry {
  id: string
  family: string
  category: FontCategory
  weights: number[]
  files: Record<number, string>
  /** Optional 400 italic file (serifs only). */
  italicFile?: string
  note: string
}

export const FONTS: FontEntry[] = [
  {
    "id": "inter-tight",
    "family": "Inter Tight",
    "category": "neo-grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/inter-tight-400.ttf",
      "500": "/fonts/inter-tight-500.ttf",
      "600": "/fonts/inter-tight-600.ttf",
      "700": "/fonts/inter-tight-700.ttf"
    },
    "note": "Tight-spaced Helvetica-descendant UI grotesk; neutral, efficient, tech/product."
  },
  {
    "id": "geist",
    "family": "Geist",
    "category": "neo-grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/geist-400.ttf",
      "500": "/fonts/geist-500.ttf",
      "600": "/fonts/geist-600.ttf",
      "700": "/fonts/geist-700.ttf"
    },
    "note": "Vercel-era clean geometric-leaning neo-grotesk; crisp, modern, developer-tool feel."
  },
  {
    "id": "archivo",
    "family": "Archivo",
    "category": "grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/archivo-400.ttf",
      "500": "/fonts/archivo-500.ttf",
      "600": "/fonts/archivo-600.ttf",
      "700": "/fonts/archivo-700.ttf"
    },
    "note": "Sturdy grotesque with a slightly industrial, editorial edge; confident and plain-spoken."
  },
  {
    "id": "space-grotesk",
    "family": "Space Grotesk",
    "category": "grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/space-grotesk-400.ttf",
      "500": "/fonts/space-grotesk-500.ttf",
      "600": "/fonts/space-grotesk-600.ttf",
      "700": "/fonts/space-grotesk-700.ttf"
    },
    "note": "Quirky techno grotesk with idiosyncratic letterforms; startup, futurist, a bit nerdy."
  },
  {
    "id": "ibm-plex-sans",
    "family": "IBM Plex Sans",
    "category": "grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/ibm-plex-sans-400.ttf",
      "500": "/fonts/ibm-plex-sans-500.ttf",
      "600": "/fonts/ibm-plex-sans-600.ttf",
      "700": "/fonts/ibm-plex-sans-700.ttf"
    },
    "note": "Engineered humanist-grotesk with corporate-technical gravity; trustworthy, precise."
  },
  {
    "id": "ibm-plex-serif",
    "family": "IBM Plex Serif",
    "category": "serif",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/ibm-plex-serif-400.ttf",
      "500": "/fonts/ibm-plex-serif-500.ttf",
      "600": "/fonts/ibm-plex-serif-600.ttf",
      "700": "/fonts/ibm-plex-serif-700.ttf"
    },
    "italicFile": "/fonts/ibm-plex-serif-400-italic.ttf",
    "note": "Sturdy slab-touched text serif with a technical, institutional tone."
  },
  {
    "id": "jetbrains-mono",
    "family": "JetBrains Mono",
    "category": "mono",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/jetbrains-mono-400.ttf",
      "500": "/fonts/jetbrains-mono-500.ttf",
      "600": "/fonts/jetbrains-mono-600.ttf",
      "700": "/fonts/jetbrains-mono-700.ttf"
    },
    "note": "Tall-x-height coding mono; developer-native, utilitarian, honest."
  },
  {
    "id": "newsreader",
    "family": "Newsreader",
    "category": "serif",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/newsreader-400.ttf",
      "500": "/fonts/newsreader-500.ttf",
      "600": "/fonts/newsreader-600.ttf",
      "700": "/fonts/newsreader-700.ttf"
    },
    "italicFile": "/fonts/newsreader-400-italic.ttf",
    "note": "Elegant editorial text serif with calligraphic roots; literary, warm, journalistic."
  },
  {
    "id": "instrument-serif",
    "family": "Instrument Serif",
    "category": "display-serif",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/instrument-serif-400.ttf"
    },
    "italicFile": "/fonts/instrument-serif-400-italic.ttf",
    "note": "Condensed high-contrast display serif; fashionable, expressive, best large (single weight 400)."
  },
  {
    "id": "fraunces",
    "family": "Fraunces",
    "category": "display-serif",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/fraunces-400.ttf",
      "500": "/fonts/fraunces-500.ttf",
      "600": "/fonts/fraunces-600.ttf",
      "700": "/fonts/fraunces-700.ttf"
    },
    "italicFile": "/fonts/fraunces-400-italic.ttf",
    "note": "Soft \"wonky\" old-style display serif; quirky, warm, characterful, retro-friendly."
  },
  {
    "id": "dm-mono",
    "family": "DM Mono",
    "category": "mono",
    "weights": [
      400,
      500
    ],
    "files": {
      "400": "/fonts/dm-mono-400.ttf",
      "500": "/fonts/dm-mono-500.ttf"
    },
    "note": "Friendly, rounded-geometric monospace; soft, approachable, design-y."
  },
  {
    "id": "dm-sans",
    "family": "DM Sans",
    "category": "geometric",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/dm-sans-400.ttf",
      "500": "/fonts/dm-sans-500.ttf",
      "600": "/fonts/dm-sans-600.ttf",
      "700": "/fonts/dm-sans-700.ttf"
    },
    "note": "Low-contrast geometric sans; clean, friendly, versatile startup default."
  },
  {
    "id": "manrope",
    "family": "Manrope",
    "category": "geometric",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/manrope-400.ttf",
      "500": "/fonts/manrope-500.ttf",
      "600": "/fonts/manrope-600.ttf",
      "700": "/fonts/manrope-700.ttf"
    },
    "note": "Semi-condensed modern geometric sans; polished, fintech/SaaS, balanced."
  },
  {
    "id": "syne",
    "family": "Syne",
    "category": "display",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/syne-400.ttf",
      "500": "/fonts/syne-500.ttf",
      "600": "/fonts/syne-600.ttf",
      "700": "/fonts/syne-700.ttf"
    },
    "note": "Wide, eccentric art-gallery display face (heavy weights get very wide); bold, avant-garde."
  },
  {
    "id": "bricolage-grotesque",
    "family": "Bricolage Grotesque",
    "category": "display",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/bricolage-grotesque-400.ttf",
      "500": "/fonts/bricolage-grotesque-500.ttf",
      "600": "/fonts/bricolage-grotesque-600.ttf",
      "700": "/fonts/bricolage-grotesque-700.ttf"
    },
    "note": "Chunky, ink-trap grotesque with personality; playful, editorial, memorable."
  },
  {
    "id": "ibm-plex-mono",
    "family": "IBM Plex Mono",
    "category": "mono",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/ibm-plex-mono-400.ttf",
      "500": "/fonts/ibm-plex-mono-500.ttf",
      "600": "/fonts/ibm-plex-mono-600.ttf",
      "700": "/fonts/ibm-plex-mono-700.ttf"
    },
    "note": "Typewriter-flavoured technical mono; serious, engineered, nostalgic."
  },
  {
    "id": "eb-garamond",
    "family": "EB Garamond",
    "category": "serif",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/eb-garamond-400.ttf",
      "500": "/fonts/eb-garamond-500.ttf",
      "600": "/fonts/eb-garamond-600.ttf",
      "700": "/fonts/eb-garamond-700.ttf"
    },
    "italicFile": "/fonts/eb-garamond-400-italic.ttf",
    "note": "Classic Garamond revival; heritage, literary, refined, luxury/editorial."
  },
  {
    "id": "unbounded",
    "family": "Unbounded",
    "category": "display",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/unbounded-400.ttf",
      "500": "/fonts/unbounded-500.ttf",
      "600": "/fonts/unbounded-600.ttf",
      "700": "/fonts/unbounded-700.ttf"
    },
    "note": "Wide rounded geometric display face; bold, web3/futuristic, loud and friendly."
  },
  {
    "id": "schibsted-grotesk",
    "family": "Schibsted Grotesk",
    "category": "grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/schibsted-grotesk-400.ttf",
      "500": "/fonts/schibsted-grotesk-500.ttf",
      "600": "/fonts/schibsted-grotesk-600.ttf",
      "700": "/fonts/schibsted-grotesk-700.ttf"
    },
    "note": "News-media grotesk with sharp, sturdy forms; credible, contemporary, editorial."
  },
  {
    "id": "hanken-grotesk",
    "family": "Hanken Grotesk",
    "category": "grotesk",
    "weights": [
      400,
      500,
      600,
      700
    ],
    "files": {
      "400": "/fonts/hanken-grotesk-400.ttf",
      "500": "/fonts/hanken-grotesk-500.ttf",
      "600": "/fonts/hanken-grotesk-600.ttf",
      "700": "/fonts/hanken-grotesk-700.ttf"
    },
    "note": "Clean, light-feeling sans grotesk; calm, professional, understated."
  },
  {
    "id": "dm-serif-display",
    "family": "DM Serif Display",
    "category": "display-serif",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/dm-serif-display-400.ttf"
    },
    "italicFile": "/fonts/dm-serif-display-400-italic.ttf",
    "note": "Fat high-contrast Didone display serif; luxe, editorial, poster-ready (single weight 400, italic available)."
  },
  {
    "id": "archivo-black",
    "family": "Archivo Black",
    "category": "display",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/archivo-black-400.ttf"
    },
    "note": "Heavy black grotesque; loud, compact, poster and sticker energy (single weight)."
  },
  {
    "id": "anton",
    "family": "Anton",
    "category": "display",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/anton-400.ttf"
    },
    "note": "Tall condensed gothic; huge cropped vertical headlines, sports/poster energy (single weight)."
  },
  {
    "id": "bebas-neue",
    "family": "Bebas Neue",
    "category": "display",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/bebas-neue-400.ttf"
    },
    "note": "Condensed all-caps display; punchy labels and stacked headlines (single weight, caps only)."
  },
  {
    "id": "young-serif",
    "family": "Young Serif",
    "category": "display-serif",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/young-serif-400.ttf"
    },
    "note": "Warm chunky old-style serif; friendly, characterful, heritage-meets-modern (single weight)."
  },
  {
    "id": "rubik-mono-one",
    "family": "Rubik Mono One",
    "category": "display",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/rubik-mono-one-400.ttf"
    },
    "note": "Wide heavy monospaced display; blocky, loud, techno-brutalist (single weight)."
  },
  {
    "id": "bowlby-one",
    "family": "Bowlby One",
    "category": "display",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/bowlby-one-400.ttf"
    },
    "note": "Fat rounded retro poster face; playful, heavy, sticker-like (single weight)."
  },
  {
    "id": "gloock",
    "family": "Gloock",
    "category": "display-serif",
    "weights": [
      400
    ],
    "files": {
      "400": "/fonts/gloock-400.ttf"
    },
    "note": "High-contrast sharp display serif; dramatic, fashion/editorial headlines (single weight)."
  },
  {
    "id": "space-mono",
    "family": "Space Mono",
    "category": "mono",
    "weights": [
      400,
      700
    ],
    "files": {
      "400": "/fonts/space-mono-400.ttf",
      "700": "/fonts/space-mono-700.ttf"
    },
    "note": "Quirky geometric monospace; retro-futurist labels and captions."
  }
]

export const FONT_IDS: string[] = FONTS.map((f) => f.id)
export const getFont = (id: string): FontEntry | undefined => FONTS.find((f) => f.id === id)
