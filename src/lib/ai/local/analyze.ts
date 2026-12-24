import type { Concept, Connection, DocNode, Insight, Note, NoteAnalysis } from "@/types";
import { docBlocks } from "@/lib/content/doc";
import { buildIndex, isLive, noteSimilarity, type SearchIndex } from "@/lib/retrieval";
import { sentences, stemLine } from "@/lib/retrieval/text";
import type { Analysis } from "@/lib/ai/schemas";
import { conceptKey, conceptPhrases, extractConcepts, mentions } from "./concepts";
import { extractQuestions, extractTasks } from "./tasks";
import { summarize } from "./summarize";

interface Context {
  notes: Note[];
  analyses: Record<string, NoteAnalysis>;
  index?: SearchIndex;
  now?: Date;
}

/** Concepts for a note: the stored analysis if there is one, otherwise extracted now. */
export const conceptsOf = (note: Note, analyses: Record<string, NoteAnalysis>, known: Concept[] = []): Concept[] =>
  analyses[note.id]?.concepts ?? extractConcepts(note, known);

export function knownConcepts(analyses: Record<string, NoteAnalysis>): Concept[] {
  const seen = new Map<string, Concept>();
  for (const a of Object.values(analyses)) for (const c of a.concepts) if (!seen.has(conceptKey(c.name))) seen.set(conceptKey(c.name), c);
  return [...seen.values()];
}

/** The sentence that best evidences a concept: the most mentions, then the most readable length. */
export function evidenceFor(text: string, concepts: string[]): string | null {
  const phrases = concepts.flatMap(conceptPhrases);
  let best: { s: string; score: number } | null = null;
  for (const s of sentences(text)) {
    if (s.length < 20 || s.length > 300 || s.includes(" | ")) continue;
    const hits = mentions(stemLine(s), phrases);
    if (!hits) continue;
    const score = Math.min(hits, 3) + (s.length > 45 && s.length < 200 ? 0.5 : 0) - (s.endsWith("?") ? 0.8 : 0);
    if (!best || score > best.score) best = { s, score };
  }
  return best?.s ?? null;
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** Lower-cases a concept for use mid-sentence, leaving acronyms and names like "AI assistant" alone. */
export const inline = (name: string) => (/^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);

/** The on-device counterpart of the Claude analysis route. Same output contract, no network. */
export function analyzeLocally(note: { id: string; title: string; text: string; content: DocNode }, context: Context): Analysis {
  const others = context.notes.filter((n) => n.id !== note.id && isLive(n));
  const known = knownConcepts(context.analyses);
  const concepts = extractConcepts(note, known);
  const openTodos = docBlocks(note.content).filter((b) => b.kind === "todo" && !b.checked).map((b) => b.text);

  const index = context.index ?? buildIndex(context.notes);
  const conceptsByNote = new Map(others.map((n) => [n.id, conceptsOf(n, context.analyses, known)]));
  const df = new Map<string, number>();
  for (const cs of conceptsByNote.values()) for (const c of cs) df.set(conceptKey(c.name), (df.get(conceptKey(c.name)) ?? 0) + 1);
  const rarity = (key: string) => Math.log(1 + others.length / (df.get(key) ?? others.length));
  const mine = new Map(concepts.map((c, rank) => [conceptKey(c.name), { name: c.name, weight: 1 - rank * 0.04 }]));

  const connections = others
    .flatMap((other): Analysis["connections"] => {
      const shared = (conceptsByNote.get(other.id) ?? [])
        .map((c, rank) => ({ key: conceptKey(c.name), rank }))
        .filter((c) => mine.has(c.key))
        .map((c) => ({ name: mine.get(c.key)!.name, score: rarity(c.key) * mine.get(c.key)!.weight * (1 - c.rank * 0.05) }))
        .sort((a, b) => b.score - a.score);
      const cosine = noteSimilarity(index, note.id, other.id);
      const overlap = shared.reduce((s, c) => s + c.score, 0);
      const confidence = Math.min(0.97, 0.62 * Math.min(1, overlap / 2.8) + 0.38 * Math.min(1, cosine / 0.3));
      if (confidence < 0.34 || !shared.length) return [];

      // A connection is only reported when both notes contain a sentence that shows it.
      for (const lead of shared) {
        const source = evidenceFor(note.text, [lead.name]);
        const target = evidenceFor(other.text, [lead.name]);
        if (!source || !target) continue;
        const names = [lead.name, ...shared.filter((s) => s !== lead).slice(0, 2).map((s) => s.name)];
        return [{
          target_note_id: other.id,
          relationship: "shared_concept",
          explanation: `Both notes discuss ${list(names.map(inline))}.`,
          shared_concepts: names,
          source_quote: source,
          target_quote: target,
          confidence,
        }];
      }
      return [];
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5);

  return {
    summary: summarize(note.text),
    concepts,
    suggested_tags: suggestTags(concepts, context.notes.flatMap((n) => n.tags)),
    suggested_tasks: extractTasks(note.text, { now: context.now, openTodos }),
    open_questions: extractQuestions(note.text),
    connections,
    insight: insightFrom(note, connections, others),
  };
}

function insightFrom(note: { id: string; title: string }, connections: Analysis["connections"], others: Note[]): Analysis["insight"] {
  const [first] = connections;
  if (!first) return null;
  const title = (id: string) => others.find((n) => n.id === id)?.title ?? "";
  // Prefer a second note that joins through the same idea.
  // An idea that merely restates the note's title is not a discovery.
  const telling = (c: Analysis["connections"][number]) => {
    const line = stemLine(title(c.target_note_id));
    return c.shared_concepts.find((name) => !mentions(line, conceptPhrases(name))) ?? c.shared_concepts[0]!;
  };
  const lead = telling(first);
  const same = connections.slice(1).find((c) => c.shared_concepts.includes(lead));
  if (same) {
    return {
      text: `Your notes “${title(first.target_note_id)}” and “${title(same.target_note_id)}” are connected to “${note.title}” through ${inline(lead)}.`,
      concept: lead,
      note_ids: [note.id, first.target_note_id, same.target_note_id],
    };
  }
  const second = connections[1];
  if (!second) return null;
  return {
    text: `“${note.title}” joins two threads: ${inline(lead)} in “${title(first.target_note_id)}” and ${inline(telling(second))} in “${title(second.target_note_id)}”.`,
    concept: lead,
    note_ids: [note.id, first.target_note_id, second.target_note_id],
  };
}

const TAGS: [RegExp, string][] = [
  [/retrieval|vector|embedding|semantic|language model|machine learning|ai assistant|contextual|prompt|chunk/i, "ai"],
  [/pricing|economics|business|strategy|competitive|market|fundrais|budget/i, "strategy"],
  [/user|onboarding|customer support|accessib|experience/i, "customers"],
  [/roadmap|launch|pilot|product/i, "product"],
  [/security|privacy|isolation|risk/i, "security"],
  [/evaluation|research|quality/i, "research"],
  [/climate|sustainab/i, "climate"],
  [/recall|repetition/i, "learning"],
];

/** Prefers tags the workspace already uses, so suggestions converge instead of sprawling. */
export function suggestTags(concepts: Concept[], existing: string[]): string[] {
  const used = new Map(existing.map((t) => [t.toLowerCase(), t]));
  const out = new Set<string>();
  for (const c of concepts) for (const [re, tag] of TAGS) if (re.test(c.name)) out.add(used.get(tag) ?? tag);
  if (!out.size && concepts[0]) out.add(conceptKey(concepts[0].name));
  return [...out].slice(0, 4);
}

/** Workspace-level insights: concepts that bridge notes nobody has connected yet. */
export function workspaceInsights(
  notes: Note[],
  analyses: Record<string, NoteAnalysis>,
  connections: Connection[],
  limit = 3,
): Pick<Insight, "text" | "noteIds" | "concept">[] {
  const live = notes.filter(isLive);
  const linked = new Set(connections.filter((c) => c.status === "accepted").flatMap((c) => [`${c.sourceNoteId}|${c.targetNoteId}`, `${c.targetNoteId}|${c.sourceNoteId}`]));
  const byConcept = new Map<string, { name: string; notes: Note[] }>();
  for (const note of live) {
    for (const c of analyses[note.id]?.concepts ?? []) {
      const entry = byConcept.get(conceptKey(c.name)) ?? { name: c.name, notes: [] };
      if (evidenceFor(note.text, [c.name])) entry.notes.push(note);
      byConcept.set(conceptKey(c.name), entry);
    }
  }
  const out: (Pick<Insight, "text" | "noteIds" | "concept"> & { score: number })[] = [];
  for (const { name, notes: group } of byConcept.values()) {
    if (group.length < 2 || group.length > live.length * 0.6) continue;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i]!, group[j]!];
        if (linked.has(`${a.id}|${b.id}`) || a.collectionId === b.collectionId) continue;
        out.push({
          text: `“${a.title}” and “${b.title}” both lean on ${inline(name)}, but nothing links them yet.`,
          noteIds: [a.id, b.id],
          concept: name,
          score: 1 / group.length,
        });
      }
    }
  }
  const usedConcepts = new Set<string>();
  const usedNotes = new Set<string>();
  return out
    .sort((a, b) => b.score - a.score || a.text.localeCompare(b.text))
    .filter((x) => {
      if (usedConcepts.has(x.concept!) || x.noteIds.every((id) => usedNotes.has(id))) return false;
      usedConcepts.add(x.concept!);
      x.noteIds.forEach((id) => usedNotes.add(id));
      return true;
    })
    .slice(0, limit)
    .map(({ text, noteIds, concept }) => ({ text, noteIds, concept }));
}
