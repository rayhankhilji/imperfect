// Image prompt builder, RULEBOOK §5 order: medium, subject, light, palette, composition, texture, exclusions.
export const NO_TEXT = "No text, no letters, no numbers, no logos, no markings, no watermark.";

export interface PhotoParts {
  medium: string;
  subject: string;
  light: string;
  palette: string;
  composition: string;
  texture: string;
  exclusions?: string;
}

const clean = (s: string) => s.trim().replace(/[.\s]+$/, "");

export function buildPhotoPrompt(parts: PhotoParts, styleSuffix: string): string {
  const stripNo = (s: string) => s.replace(/No text, no letters, no numbers, no logos, no markings, no watermark\.?/gi, "").trim();
  const bits = [parts.medium, parts.subject, parts.light, parts.palette, parts.composition, parts.texture, parts.exclusions]
    .filter((x): x is string => !!x && !!x.trim())
    .map((x) => clean(stripNo(x)))
    .filter(Boolean);
  const suffix = clean(stripNo(styleSuffix));
  return [bits.join(". ") + ".", suffix ? suffix + "." : "", NO_TEXT].filter(Boolean).join(" ");
}

export function DEFAULT_STYLE_SUFFIX(paletteWords: string): string {
  return `Shot on medium format film, soft natural light, fine film grain, muted palette of ${clean(paletteWords)}, calm, minimal, very large empty negative space in the upper half, editorial premium brand campaign photograph. ${NO_TEXT}`;
}
