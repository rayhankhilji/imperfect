import type { TasteRef } from "../../shared/studio";
import refs from "./refs.json";

export const TASTE: TasteRef[] = refs as TasteRef[];

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Pick n refs by tag overlap. Deterministic, but varied: after the best match, each next pick is penalised
 *  for tags already covered, so the set does not collapse to one look. */
export function pickRefs(tags: string[], n = 6): TasteRef[] {
  const want = new Set(tags.map((t) => t.toLowerCase()));
  const seed = [...want].sort().join("|");
  const pool = TASTE.map((r) => ({
    r,
    // the owner's own picks count extra; the studio library outranks the house set on equal tag overlap
    base: r.tags.filter((t) => want.has(t)).length,
    tie: hash(seed + r.id),
  }));
  const picked: TasteRef[] = [];
  const seen = new Map<string, number>();
  while (picked.length < n && pool.length) {
    let bi = 0;
    let bs = -Infinity;
    pool.forEach((p, i) => {
      const repeat = p.r.tags.reduce((a, t) => a + (seen.get(t) ?? 0), 0);
      const s = p.base * 10 - repeat * 1.5 + (p.tie % 1000) / 1000;
      if (s > bs) { bs = s; bi = i; }
    });
    const [p] = pool.splice(bi, 1);
    picked.push(p.r);
    p.r.tags.forEach((t) => seen.set(t, (seen.get(t) ?? 0) + 1));
  }
  return picked;
}
