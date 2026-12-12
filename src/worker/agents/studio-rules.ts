// The studio's operating knowledge: the owner's taste, how to portray a brand, how to ask an image
// model and iterate, what reads as generic, and how work is judged. Loaded into the agents' prompts.
import OWNER from "../../../rules/studio/owner-taste.md?raw";
import PORTRAY from "../../../rules/studio/portraying.md?raw";
import IMAGERY from "../../../rules/studio/imagery.md?raw";
import ANTI from "../../../rules/studio/anti-defaults.md?raw";
import RUBRIC from "../../../rules/studio/rubric.md?raw";
import LOOP from "../../../rules/studio/image-loop.md?raw";
import PATTERNS from "../../../rules/studio/prompt-patterns.md?raw";

const strip = (s: string) => s.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*(studio\/tools|scripts\/|\.mjs|\.py)[^`]*`/g, "").trim();
const sec = (s: string, h: string) => (s.match(new RegExp(`## ${h}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`))?.[1] ?? "").trim();

export const OWNER_TASTE = strip(OWNER);
export const PORTRAYING = strip(PORTRAY);
export const IMAGERY_RULES = strip(IMAGERY);
export const ANTI_DEFAULTS = ["Colour", "Imagery", "Typography", "Layout"].map((h) => `## ${h}\n${sec(ANTI, h)}`).join("\n\n");
export const CRITIQUE_RUBRIC = strip(RUBRIC);
export const IMAGE_LOOP = strip(LOOP);
export const PROMPT_PATTERNS = strip(PATTERNS);
