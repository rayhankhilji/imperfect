import { strToU8, zipSync, type Zippable } from "fflate";

const NOTES: [RegExp, string][] = [
  [/^01-logo\/svg\/symbol-/, "The mark alone. SVG master, tight viewBox. Variant name is the colour."],
  [/^01-logo\/svg\/wordmark-/, "The name set in the display face, outlined to paths."],
  [/^01-logo\/svg\/horizontal-/, "Mark and wordmark side by side."],
  [/^01-logo\/svg\/stacked-/, "Mark above wordmark."],
  [/^01-logo\/png\//, "PNG renders of the logo SVGs at the width in the file name. Transparent background."],
  [/^04-icons\/favicon\.svg/, "Favicon master."],
  [/^04-icons\/favicon-/, "Favicon PNG at the size in the file name."],
  [/^04-icons\/app-icon/, "App icon, 22 percent corner radius."],
  [/^04-icons\/apple-touch/, "Apple touch icon, 180 by 180, no transparency."],
  [/^02-colour\/tokens\.json/, "Colour, type, spacing and radius tokens as JSON."],
  [/^02-colour\/brand\.css/, "The same tokens as CSS custom properties."],
  [/^02-colour\/tailwind\.preset\.js/, "Tailwind v3 preset."],
  [/^02-colour\/tailwind-v4/, "Tailwind v4 @theme block."],
  [/^05-imagery\/pattern/, "Pattern tile made from the mark."],
  [/^05-imagery\//, "Photographs from the run. Treated, or dithered, as named."],
  [/^06-templates\/og-/, "Open Graph image, 1200 by 630."],
  [/^06-templates\/x-header/, "X header, 1500 by 500. The bottom left is left plain for the avatar."],
  [/^06-templates\/linkedin/, "LinkedIn banner, 1584 by 396."],
  [/^06-templates\/avatar/, "Avatar, 400 by 400."],
  [/^06-templates\/slide-/, "Slide template, 1920 by 1080."],
  [/^07-identity\//, "The identity sheet."],
];

export function describePath(path: string): string {
  for (const [re, t] of NOTES) if (re.test(path)) return t;
  return "";
}

export function buildReadme(paths: string[], name = "Brand kit"): string {
  const folders: [string, string][] = [
    ["01-logo", "Logo masters (SVG) and PNG renders."],
    ["02-colour", "Colour and type tokens: JSON, CSS, Tailwind."],
    ["04-icons", "Favicon, app icon and Apple touch icon."],
    ["05-imagery", "Photographs and the pattern tile."],
    ["06-templates", "Social images and slide templates."],
    ["07-identity", "The identity sheet."],
  ];
  const present = folders.filter(([f]) => paths.some((p) => p.startsWith(f + "/")));
  let s = `# ${name}\n\nThis kit was generated from one brief. Every logo, icon and layout is drawn as SVG and rendered to PNG from the SVG. All text in the SVGs is outlined, so no fonts are needed to open them.\n\n## Folders\n\n`;
  for (const [f, d] of present) s += `- ${f}/  ${d}\n`;
  s += `\n## Files\n\n`;
  for (const p of paths.slice().sort()) {
    const d = describePath(p);
    s += `- ${p}${d ? "  " + d : ""}\n`;
  }
  s += `\n## Notes\n\n- Paper-coloured logos are transparent. They look empty on a white page. Place them on a dark or accent background.\n- Fonts are not included. The font names are in 02-colour/tokens.json.\n`;
  return s;
}

export function buildZip(files: { path: string; data: Uint8Array | string }[], opts: { name?: string } = {}): Uint8Array {
  const z: Zippable = {};
  const has = files.some((f) => f.path === "README.md");
  const list = has ? files : [...files, { path: "README.md", data: buildReadme(files.map((f) => f.path), opts.name) }];
  for (const f of list) {
    const bytes = typeof f.data === "string" ? strToU8(f.data) : f.data;
    const store = /\.(png|jpe?g|webp)$/i.test(f.path);
    z[f.path] = [bytes, { level: store ? 0 : 6 }];
  }
  return zipSync(z);
}
