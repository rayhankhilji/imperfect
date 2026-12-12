// Pure: turn a finished run state into HANDOVER.md, written for a coding agent that will apply the brand to a repo.
// Usage: handoverMd(state, origin?). Pass the worker origin to get absolute asset URLs; the kit zip builder can include the result as HANDOVER.md.
import type { BrandState } from "../../shared/types";
import type { Direction, GenImage } from "../../shared/studio";
import { colours, googleFontName, USAGE_RULES } from "./install";

type HandoverState = BrandState & {
  direction?: Direction;
  logo?: { svg: string; name: string; wordmarkSvg: string };
  gens?: GenImage[];
  comps?: { id: string; name: string; url: string }[];
};

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "colour";
const clean = (s: unknown, n = 400) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10;
}

export function handoverMd(state: HandoverState, origin = ""): string {
  const abs = (u: string) => (/^https?:/.test(u) ? u : origin.replace(/\/$/, "") + u);
  const name = clean(state.company?.name, 80) || "the brand";
  const d = state.direction;
  const c = colours(state);
  if (!state.palette && d?.palette?.length) {
    const byRole = (...r: string[]) => d.palette.find((p) => r.includes(p.role))?.hex;
    c.ink = byRole("ink") ?? c.ink;
    c.paper = byRole("paper") ?? c.paper;
    c.accent = byRole("accent", "primary") ?? c.accent;
    c.fog = byRole("support", "secondary") ?? c.fog;
  }
  const t = state.type;
  const f = { display: googleFontName(t?.display || d?.type.display || "Inter"), text: googleFontName(t?.text || d?.type.text || "Inter"), mono: googleFontName(t?.mono || d?.type.mono || "JetBrains Mono") };
  const palette = d?.palette?.length ? d.palette.map((p) => ({ name: p.name, hex: p.hex, role: p.role as string })) : (state.palette?.colours ?? []).map((p) => ({ name: p.role, hex: p.hex, role: p.role }));
  const ids = palette.map((p) => slug(p.name));
  const grounds = d?.grounds ?? [];
  const mark = state.marks.find((m) => m.id === state.chosenMark);
  const gens = state.gens ?? [];
  const comps = state.comps ?? [];
  const kit = (n: RegExp) => state.kit.find((k) => n.test(k.name));
  const tone = (state.company?.tone ?? []).map((x) => clean(x, 30)).filter(Boolean);
  const taglines = (state.company?.taglineCandidates ?? []).map((x) => clean(x, 120)).filter(Boolean).slice(0, 4);
  const never = [...(d?.never ?? []), ...(state.brief?.never ?? [])].map((x) => clean(x, 160)).filter(Boolean);
  const L: string[] = [];

  L.push(`# ${name}: brand handover for a coding agent`, "");
  L.push(`Run \`${state.runId}\`. Everything below is final. Apply it; do not redesign it.`, "");

  L.push("## 1. The brand in one paragraph", "");
  L.push(
    [
      d ? `${name} is "${clean(d.name, 60)}": ${clean(d.idea, 300)}` : `${name}: ${clean(state.brief?.idea || state.company?.oneLiner, 300)}`,
      d?.world ? clean(d.world, 400) : "",
      state.company?.audience ? `Audience: ${clean(state.company.audience, 200)}.` : "",
      tone.length ? `Tone: ${tone.join(", ")}.` : "",
    ].filter(Boolean).join(" "),
    "",
  );

  L.push("## 2. Design tokens", "");
  L.push("### CSS custom properties (paste into the global stylesheet)", "", "```css", ":root {");
  L.push(`  --ink: ${c.ink};`, `  --paper: ${c.paper};`, `  --fog: ${c.fog};`, `  --accent: ${c.accent};`);
  palette.forEach((p, i) => L.push(`  --brand-${ids[i]}: ${p.hex}; /* ${clean(p.role, 20)} */`));
  L.push(`  --font-display: "${f.display}", ui-sans-serif, system-ui, sans-serif;`, `  --font-text: "${f.text}", ui-sans-serif, system-ui, sans-serif;`, `  --font-mono: "${f.mono}", ui-monospace, monospace;`);
  L.push(`  --tracking-display: ${t?.tracking ?? -0.02}em;`, `  --weight-display: ${t?.weight ?? d?.type.weight ?? 600};`, "}", "```", "");
  L.push("### Tailwind theme (v4 `@theme`; for v3 put the same values under `theme.extend`)", "", "```css", "@theme {");
  L.push(`  --color-ink: ${c.ink};`, `  --color-paper: ${c.paper};`, `  --color-fog: ${c.fog};`, `  --color-accent: ${c.accent};`);
  palette.forEach((p, i) => L.push(`  --color-brand-${ids[i]}: ${p.hex};`));
  L.push(`  --font-display: "${f.display}", ui-sans-serif, system-ui, sans-serif;`, `  --font-sans: "${f.text}", ui-sans-serif, system-ui, sans-serif;`, `  --font-mono: "${f.mono}", ui-monospace, monospace;`, "}", "```", "");
  L.push("### Palette", "", "| Name | Hex | Role | Contrast on paper |", "|---|---|---|---|");
  palette.forEach((p) => L.push(`| ${clean(p.name, 30)} | \`${p.hex}\` | ${clean(p.role, 20)} | ${contrast(p.hex, c.paper)}:1 |`));
  if (grounds.length) L.push("", `Full-bleed backgrounds ("grounds"): ${grounds.map((g) => clean(g, 40)).join(", ")}.`);
  L.push("", "### Type", "", `- Display: ${f.display} (weight ${t?.weight ?? d?.type.weight ?? 600}, tracking ${t?.tracking ?? -0.02}em). Headings, hero, big numbers.`, `- Text: ${f.text}. Body, UI, forms.`, `- Mono: ${f.mono}. Code, data, labels.`);
  if (d?.type.feel) L.push(`- Feel: ${clean(d.type.feel, 200)}`);
  L.push("- All three are Google Fonts. Load them with next/font or a <link>; do not hotlink at runtime in production if the app self-hosts fonts.", "");

  L.push("## 3. Logo", "");
  if (mark || state.logo) {
    if (d?.logoIdea) L.push(`The symbol: ${clean(d.logoIdea, 300)}`, "");
    const logoKit = kit(/logo\/symbol-ink\.svg/i) ?? kit(/logo.*\.svg/i);
    if (logoKit) L.push(`- Symbol SVG: ${abs(logoKit.url)}`);
    const w = kit(/wordmark.*\.svg/i);
    if (w) L.push(`- Wordmark SVG: ${abs(w.url)}`);
    L.push("- Fetch with `get_install` (writes public/logo.svg and public/favicon.svg) or `get_asset`.");
  } else L.push("No logo was finalised. Keep the existing logo and apply only colour and type.");
  L.push(...USAGE_RULES.map((r) => "- " + r), "- Use `currentColor` fills so the mark inherits `--ink` on light and `--paper` on dark.", "- Favicon: the mark in paper on an ink rounded square.", "");

  L.push("## 4. Imagery", "");
  if (d?.imagery) L.push(`Kind: ${d.imagery.kind}. Recipe: ${clean(d.imagery.recipe, 400)}`, "");
  if (d?.graphics?.length) L.push("Graphic language:", ...d.graphics.slice(0, 8).map((g) => "- " + clean(g, 200)), "");
  if (never.length) L.push("Never:", ...never.slice(0, 10).map((g) => "- " + g), "");
  if (gens.length) L.push("Generated images (download, do not hotlink in production):", ...gens.slice(0, 12).map((g) => `- ${g.job} ${g.w}x${g.h}: ${abs(g.url)}`), "");
  if (comps.length) L.push("Finished compositions (use as hero, OG and social references):", ...comps.slice(0, 12).map((x) => `- ${clean(x.name, 60)}: ${abs(x.url)}`), "");
  if (!gens.length && !comps.length) L.push("No images were generated for this run.", "");

  L.push("## 5. Voice and copy", "");
  L.push(tone.length ? `Sound: ${tone.join(", ")}. Short sentences, concrete nouns, no hype.` : "Short sentences, concrete nouns, no hype.");
  if (state.company?.oneLiner) L.push("", `Source one-liner (keep the facts): ${clean(state.company.oneLiner, 200)}`);
  if (taglines.length) L.push("", "Taglines from the source (pick one, do not invent new claims):", ...taglines.map((x) => `- ${x}`));
  L.push("", "Rewrite examples (replace generic copy with specific copy):", `- Button: "Submit" -> a verb about the outcome ("Send the brief").`, `- Empty state: "No data yet" -> what will appear and the one action that fills it.`, `- Error: "Something went wrong" -> what failed and what to do next, no apology theatre.`, `- Hero: a promise in under 10 words, then one supporting sentence.`);
  L.push("Rules: sentence case; no exclamation marks; no emoji unless the product already uses them; never use the words \"seamless\", \"revolutionary\", \"supercharge\".", "");

  L.push("## 6. Playbook: apply this brand to an existing app", "");
  L.push(
    "Open a branch first (`git switch -c rebrand/" + slug(name) + "`). Commit after each step with a message naming the step.",
    "",
    "1. **Audit.** Find the stack (Tailwind v3/v4, CSS modules, styled-components, MUI...), the global stylesheet, the layout/root component, hard-coded hex values (`grep -rnE '#[0-9a-fA-F]{3,8}\\b'`), font imports, logo/favicon files, and the 5 most visible screens. Write the findings in `docs/brand/AUDIT.md`.",
    "2. **Add tokens.** Paste the CSS variables and the Tailwind theme from section 2. Do not delete the old tokens yet.",
    "3. **Map old to new.** Table old colour -> token (primary -> accent, background -> paper, text -> ink, borders/surfaces -> fog, success/warn/error keep their meaning but tint toward the palette). Replace every hard-coded colour with a token.",
    "4. **Fonts.** Load display, text and mono; set body to text, headings to display, code to mono. Remove the old font imports.",
    "5. **Logo and favicon.** Replace logo files and every reference (header, footer, auth pages, emails, README). Add `favicon.svg`, and update `<link rel=\"icon\">`.",
    "6. **Components.** Restyle buttons (accent fill, ink text only if contrast >= 4.5:1, otherwise paper), inputs, cards (fog surface or hairline, no heavy shadows), badges, navigation, and empty states. Change shared components first, then page-specific overrides.",
    "7. **Copy.** Rewrite headings, buttons, empty states, errors and meta descriptions in the voice from section 5. Keep product facts unchanged.",
    "8. **Imagery.** Add the hero image, empty-state illustrations and the OG image (`og:image`, `twitter:image`) from section 4. Store files under `public/brand/` with descriptive names and `alt` text.",
    "9. **Verify.** Run the build and tests. Check WCAG contrast (>= 4.5:1 body, >= 3:1 large text and UI) for every text/background pair you used, light and dark. Screenshot the main screens before and after. Grep for leftover old hex values and old fonts.",
    "10. **Hand back.** Summarise what changed, list anything intentionally left alone, and open a PR.",
    "",
  );

  L.push("## 7. Checklist", "");
  [
    "Branch created; commits are small and named per step",
    "Tokens added (CSS variables and Tailwind theme)",
    "No hard-coded colours left outside the token files",
    `Fonts loaded: ${f.display}, ${f.text}, ${f.mono}; old fonts removed`,
    "Logo and favicon replaced everywhere, including emails and README",
    "Buttons, cards, inputs and empty states restyled",
    "Copy rewritten in the brand voice; facts unchanged",
    "Hero, empty-state images and OG image in place with alt text",
    "Contrast verified for all text/background pairs",
    "Build and tests pass; before/after screenshots attached to the PR",
  ].forEach((x) => L.push(`- [ ] ${x}`));
  return L.join("\n") + "\n";
}
