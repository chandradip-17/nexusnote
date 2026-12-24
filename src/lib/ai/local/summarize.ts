import { sentences, terms } from "@/lib/retrieval/text";
import { conceptsIn } from "./concepts";

/** Sentences that open with a reference to something else read badly out of context. */
const DANGLING = /^(it|this|that|these|those|they|them|he|she|also|and|but|so|which|then)\b|\bthem\b/i;

/** Openings that mark a clipped phrase, such as "Per seat, plus a fee", which cannot stand alone. */
const FRAGMENT = /^(per|plus|maybe|or|not|because)\b/i;

const usable = (s: string) => !FRAGMENT.test(s) && s.length >= 25 && s.length <= 320 && !s.endsWith("?") && !s.includes(" | ") && /\s/.test(s);

/** Extractive ranking: sentences that carry the note's most repeated terms, with a small lead bias. */
export function rankSentences(text: string): { text: string; score: number; order: number }[] {
  const list = [...new Set(sentences(text))].filter(usable);
  const freq = new Map<string, number>();
  for (const s of list) for (const t of new Set(terms(s))) freq.set(t, (freq.get(t) ?? 0) + 1);
  return list
    .map((s, order) => {
      const ts = terms(s);
      const weight = ts.reduce((sum, t) => sum + (freq.get(t) ?? 0) - 1, 0) / Math.sqrt(ts.length || 1);
      const topical = Math.min(conceptsIn(s).length, 3) * 0.7;
      const lead = order === 0 ? 0.9 : order < 3 ? 0.4 : 0;
      return { text: s, order, score: weight + topical + lead - (DANGLING.test(s) ? 1.4 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.order - b.order);
}

export function summarize(text: string, count = 2): string {
  const top = rankSentences(text).slice(0, count).sort((a, b) => a.order - b.order);
  if (top.length) return top.map((s) => (/[.!?]["”)]?$/.test(s.text) ? s.text : `${s.text}.`)).join(" ");
  return text.replace(/\s+/g, " ").trim().slice(0, 240);
}

export const keyPoints = (text: string, count = 5): string[] =>
  rankSentences(text).slice(0, count).sort((a, b) => a.order - b.order).map((s) => s.text);
