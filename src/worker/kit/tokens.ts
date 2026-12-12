import type { KitInput } from "./types";
import { fontLabel, ratio } from "./util";

const SERIF = /serif|garamond|newsreader|fraunces|instrument-serif/;
const stack = (id: string, role: "display" | "text" | "mono") =>
  `"${fontLabel(id)}", ` + (role === "mono" ? "ui-monospace, SFMono-Regular, Menlo, monospace" : SERIF.test(id) ? "Georgia, 'Times New Roman', serif" : "ui-sans-serif, system-ui, sans-serif");

export const SPACE = [0, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192];
export const TEXT_SIZES: [string, number][] = [["xs", 12], ["sm", 14], ["base", 16], ["lg", 20], ["xl", 24], ["2xl", 32], ["3xl", 40], ["4xl", 56], ["5xl", 80], ["6xl", 112]];
export const RADII: [string, number][] = [["sm", 12], ["md", 24], ["lg", 40]];

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function tokensJson(k: KitInput): string {
  const p = k.palette;
  const col = (c: { hex: string; name: string }, against: string) => ({ hex: c.hex, name: c.name, contrastRatio: Number(ratio(c.hex, against)), against });
  const o = {
    name: k.name,
    color: {
      ink: col(p.ink, p.paper.hex),
      paper: col(p.paper, p.ink.hex),
      fog: col(p.fog, p.paper.hex),
      accent: col(p.accent, p.paper.hex),
    },
    type: {
      display: { id: k.type.display, family: fontLabel(k.type.display), weight: k.type.weight, tracking: `${k.type.tracking}em`, stack: stack(k.type.display, "display") },
      text: { id: k.type.text, family: fontLabel(k.type.text), weight: 400, stack: stack(k.type.text, "text") },
      mono: { id: k.type.mono, family: fontLabel(k.type.mono), weight: 500, stack: stack(k.type.mono, "mono") },
      scale: Object.fromEntries(TEXT_SIZES.map(([n, v]) => [n, `${v}px`])),
    },
    spacing: Object.fromEntries(SPACE.map((v, i) => [String(i), `${v}px`])),
    radius: Object.fromEntries(RADII.map(([n, v]) => [n, `${v}px`])),
  };
  return JSON.stringify(o, null, 2) + "\n";
}

export function brandCss(k: KitInput): string {
  const p = k.palette;
  let s = `/* ${k.name} brand tokens */\n:root {\n`;
  s += `  --ink: ${p.ink.hex};\n  --paper: ${p.paper.hex};\n  --fog: ${p.fog.hex};\n  --accent: ${p.accent.hex};\n\n`;
  s += `  --bg: var(--paper);\n  --fg: var(--ink);\n  --line: var(--fog);\n\n`;
  s += `  --font-display: ${stack(k.type.display, "display")};\n  --font-text: ${stack(k.type.text, "text")};\n  --font-mono: ${stack(k.type.mono, "mono")};\n`;
  s += `  --weight-display: ${k.type.weight};\n  --tracking-display: ${k.type.tracking}em;\n\n`;
  TEXT_SIZES.forEach(([n, v]) => (s += `  --text-${n}: ${v / 16}rem;\n`));
  s += "\n";
  SPACE.forEach((v, i) => (s += `  --space-${i}: ${v / 16}rem;\n`));
  s += "\n";
  RADII.forEach(([n, v]) => (s += `  --radius-${n}: ${v}px;\n`));
  s += `}\n\nbody {\n  background: var(--bg);\n  color: var(--fg);\n  font-family: var(--font-text);\n}\n\nh1, h2, h3 {\n  font-family: var(--font-display);\n  font-weight: var(--weight-display);\n  letter-spacing: var(--tracking-display);\n}\n\ncode, kbd, .mono {\n  font-family: var(--font-mono);\n}\n`;
  return s;
}

export function tailwindPreset(k: KitInput): string {
  const p = k.palette;
  const fam = (id: string, r: "display" | "text" | "mono") => JSON.stringify(stack(id, r).split(/,\s*(?=(?:[^"]*"[^"]*")*[^"]*$)/));
  return `/** ${k.name} Tailwind v3 preset. Use: presets: [require("./tailwind.preset.js")] */
module.exports = {
  theme: {
    extend: {
      colors: {
        ink: "${p.ink.hex}",
        paper: "${p.paper.hex}",
        fog: "${p.fog.hex}",
        accent: "${p.accent.hex}",
      },
      fontFamily: {
        display: ${fam(k.type.display, "display")},
        sans: ${fam(k.type.text, "text")},
        mono: ${fam(k.type.mono, "mono")},
      },
      letterSpacing: { display: "${k.type.tracking}em" },
      borderRadius: { sm: "12px", md: "24px", lg: "40px" },
    },
  },
};
`;
}

export function tailwindV4(k: KitInput): string {
  const p = k.palette;
  return `/* ${k.name} Tailwind v4 theme. Import after tailwindcss: @import "tailwindcss"; */
@theme {
  --color-ink: ${p.ink.hex};
  --color-paper: ${p.paper.hex};
  --color-fog: ${p.fog.hex};
  --color-accent: ${p.accent.hex};

  --font-display: ${stack(k.type.display, "display")};
  --font-sans: ${stack(k.type.text, "text")};
  --font-mono: ${stack(k.type.mono, "mono")};

  --tracking-display: ${k.type.tracking}em;

  --radius-sm: 12px;
  --radius-md: 24px;
  --radius-lg: 40px;
}
`;
}
export const _slug = slug;
