import type { Concept } from "@/types";
import { isStop, sentences, stem, stemLine, words } from "@/lib/retrieval/text";
import { slugify, truncate } from "@/lib/utils";
import { LEXICON, type LexiconEntry } from "./lexicon";

export const conceptKey = (name: string) => slugify(name);

const phrase = (alias: string) => stemLine(alias.replace(/-/g, " "));

interface Compiled extends LexiconEntry {
  phrases: string[];
}

const compiled: Compiled[] = LEXICON.map((entry) => ({ ...entry, phrases: [...new Set(entry.aliases.map(phrase))] }));
const byKey = new Map(compiled.map((c) => [conceptKey(c.name), c]));

/** Stemmed phrases that signal a concept. Works for concepts outside the lexicon too. */
export const conceptPhrases = (name: string): string[] => byKey.get(conceptKey(name))?.phrases ?? [phrase(name)];

export function relatedPhrases(name: string): string[] {
  return (byKey.get(conceptKey(name))?.related ?? []).flatMap((r) => conceptPhrases(r).slice(0, 4));
}

function occurrences(line: string, needle: string): number {
  let count = 0;
  // Step back one so the shared padding space can start the next match.
  for (let at = line.indexOf(needle); at !== -1; at = line.indexOf(needle, at + needle.length - 1)) count++;
  return count;
}

export const mentions = (line: string, phrases: string[]) => phrases.reduce((sum, p) => sum + occurrences(line, p), 0);

export const conceptsIn = (text: string): string[] => {
  const line = stemLine(text);
  return compiled.filter((c) => mentions(line, c.phrases) > 0).map((c) => c.name);
};

/** Multi-word phrases a note repeats, for topics the lexicon has never heard of. */
function repeatedPhrases(text: string): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const sentence of sentences(text)) {
    for (const run of sentence.split(/[,;:()"“”.!?|–—]+/)) {
      const tokens = words(run);
      for (const size of [3, 2]) {
        for (let i = 0; i + size <= tokens.length; i++) {
          const gram = tokens.slice(i, i + size);
          if (gram.some((w) => isStop(w) || w.length < 3 || /^\d/.test(w))) continue;
          const key = gram.map(stem).join(" ");
          const hit = counts.get(key);
          if (hit) hit.count++;
          else counts.set(key, { name: gram.join(" "), count: 1 });
        }
      }
    }
  }
  const repeated = [...counts.entries()].filter(([, v]) => v.count >= 2);
  return repeated
    .filter(([key, v]) => !repeated.some(([other, o]) => other !== key && other.includes(key) && o.count >= v.count))
    .map(([, v]) => ({ ...v, name: v.name.charAt(0).toUpperCase() + v.name.slice(1) }));
}

const mentionSentence = (text: string, phrases: string[]) =>
  sentences(text).find((s) => mentions(stemLine(s), phrases) > 0);

/**
 * Finds the concepts a note is really about. `known` holds concepts already used in
 * the workspace, so vocabulary the user (or live AI) introduced keeps being recognised.
 */
export function extractConcepts(note: { title: string; text: string }, known: Concept[] = [], limit = 10): Concept[] {
  const title = stemLine(note.title);
  const body = stemLine(note.text);
  const scored = new Map<string, { concept: Concept; score: number }>();

  const consider = (concept: Concept, phrases: string[], weight = 1) => {
    const key = conceptKey(concept.name);
    if (scored.has(key)) return;
    const score = (mentions(body, phrases) + mentions(title, phrases) * 3) * weight;
    if (score > 0) scored.set(key, { concept, score });
  };

  for (const c of compiled) consider({ name: c.name, description: c.description }, c.phrases);
  for (const c of known) consider(c, conceptPhrases(c.name), 1.2);
  for (const p of repeatedPhrases(note.text)) {
    const phrases = [phrase(p.name)];
    // Skip phrases that only restate a concept already found.
    if ([...scored.values()].some((s) => conceptPhrases(s.concept.name).some((x) => x.includes(phrases[0]!.trim()) || phrases[0]!.includes(x)))) continue;
    consider({ name: p.name, description: truncate(mentionSentence(note.text, phrases) ?? "Recurring phrase in this note.", 140) }, phrases, 0.8);
  }

  return [...scored.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.concept);
}
