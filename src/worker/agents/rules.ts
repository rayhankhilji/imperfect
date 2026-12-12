// The agents' operating rules are the Builddit rulebook itself (rules/RULEBOOK.md).
// Each agent's system prompt includes only the rule groups that apply to it.
import RULEBOOK from "../../../rules/RULEBOOK.md?raw";

function section(title: string): string {
  const re = new RegExp(`### ${title}\\n([\\s\\S]*?)(?=\\n### |\\n---|\\n## |$)`);
  return (RULEBOOK.match(re)?.[1] ?? "").trim();
}

function part(heading: string): string {
  const re = new RegExp(`## ${heading}[^\\n]*\\n([\\s\\S]*?)(?=\\n---|\\n## |$)`);
  return (RULEBOOK.match(re)?.[1] ?? "").trim();
}

export const RULES = {
  taste: section("Taste"),
  craft: section("Craft"),
  truth: section("Truth"),
  words: section("Words"),
  safety: section("Safety"),
  imagePrompts: part("5\\. How image prompts are written"),
};

export function rules(...groups: (keyof typeof RULES)[]): string {
  return (
    "Operating rules (from the studio rulebook). Follow them exactly.\n\n" +
    groups.map((g) => `## ${g}\n${RULES[g]}`).join("\n\n")
  );
}

export const BANNED = [
  "rocket",
  "lightbulb",
  "light bulb",
  "sparkle",
  "gradient blob",
  "brain",
  "robot",
  "circuit",
  "globe",
  "shield",
  "infinity",
  "checkmark",
  "swoosh",
];

export const AI_TELLS = ["seamless", "unlock", "elevate", "revolutioniz", "revolutionis", "fast-paced", "empower", "supercharge", "game-chang", "cutting-edge", "next-gen", "leverage", "delve"];
