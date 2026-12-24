import type { Note, NoteAnalysis } from "@/types";
import type { StudyOutput } from "@/lib/ai/schemas";
import { sentences } from "@/lib/retrieval/text";
import { conceptsOf, evidenceFor, inline } from "./analyze";
import { conceptKey } from "./concepts";
import { LEXICON } from "./lexicon";

const DEFINITION = /^(?:An?\s+|The\s+)?([A-Z][\p{L}\p{N} -]{2,48}?)\s+(is|are|means|refers to|lets?|stores?|measures?|splits?|improves?|enables?|turns?)\s+(.{18,220})$/u;
const PRONOUN = /^(it|this|that|they|there|we|he|she|these|those|what|our|if|when|one|nothing|everyone)\b/i;

/** Small deterministic shuffle, so the same note always yields the same quiz. */
function order<T>(items: T[], seed: string): T[] {
  const key = (i: number) => {
    let h = 2166136261;
    for (const ch of seed + i) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  return items.map((x, i) => [key(i), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}

export function buildStudySet(
  notes: Note[],
  analyses: Record<string, NoteAnalysis>,
  options: { flashcards: number; quiz: number },
): StudyOutput {
  const flash: StudyOutput["cards"] = [];
  const quiz: StudyOutput["cards"] = [];
  const fronts = new Set<string>();
  const add = (into: StudyOutput["cards"], card: StudyOutput["cards"][number]) => {
    if (fronts.has(card.front.toLowerCase())) return;
    fronts.add(card.front.toLowerCase());
    into.push(card);
  };

  const pool = [...new Set([...notes.flatMap((n) => conceptsOf(n, analyses).map((c) => c.name)), ...LEXICON.map((l) => l.name)])];

  for (const note of notes) {
    for (const sentence of sentences(note.text)) {
      const m = DEFINITION.exec(sentence);
      if (!m || PRONOUN.test(m[1]!) || sentence.includes(" | ")) continue;
      const subject = m[1]!.trim();
      // Only clean, short subjects make a fair question.
      if (subject.split(" ").length > 4 || /^(most|some|many|all|every|keeping|using)\b/i.test(subject) || /\b(on|of|for)\b/i.test(subject)) continue;
      if (/^(is|are)$/.test(m[2]!) && /\b(most|least|\w{3,}est)\b/i.test(m[3]!)) continue;
      const front = /^(is|are)$/.test(m[2]!) ? `What ${m[2]} ${inline(subject)}?` : /^(means|refers to)$/.test(m[2]!) ? `What does “${subject}” mean?` : `What does your note say about ${inline(subject)}?`;
      add(flash, { kind: "flashcard", front, back: sentence, options: null, answer_index: null, explanation: `From “${note.title}”.`, source_note_id: note.id, source_quote: sentence });
    }
    for (const concept of conceptsOf(note, analyses)) {
      const quote = evidenceFor(note.text, [concept.name]);
      if (!quote || quote.endsWith("?")) continue;
      add(flash, {
        kind: "flashcard", front: `In “${note.title}”, what is the point about ${inline(concept.name)}?`, back: quote, options: null, answer_index: null,
        explanation: concept.description, source_note_id: note.id, source_quote: quote,
      });

      // Cloze question: blank the concept where it is written out in the note.
      const written = new RegExp(`\\b${concept.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[- ]/g, "[- ]")}s?\\b`, "i").exec(quote);
      const distractors = order(pool.filter((p) => conceptKey(p) !== conceptKey(concept.name) && !quote.toLowerCase().includes(p.toLowerCase())), concept.name).slice(0, 3);
      if (distractors.length < 3) continue;
      const options = order([concept.name, ...distractors], quote);
      add(quiz, {
        kind: "quiz",
        front: written ? `Which term completes this line from “${note.title}”?\n\n${quote.slice(0, written.index)}_____${quote.slice(written.index + written[0].length)}` : `Which idea does this line from “${note.title}” describe?\n\n${quote}`,
        back: concept.name, options, answer_index: options.indexOf(concept.name),
        explanation: `${concept.description} The full line reads: “${quote}”`,
        source_note_id: note.id, source_quote: quote,
      });
    }
  }

  // Interleave notes so a long note does not crowd out the others.
  const spread = (cards: StudyOutput["cards"], n: number) => {
    const queues = notes.map((note) => cards.filter((c) => c.source_note_id === note.id));
    const out: StudyOutput["cards"] = [];
    while (out.length < n && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < n) out.push(q.shift()!);
    return out;
  };
  return {
    title: notes.length === 1 ? notes[0]!.title : `${notes[0]?.title ?? "Study set"} and ${notes.length - 1} more`,
    cards: [...spread(flash, options.flashcards), ...spread(quiz, options.quiz)],
  };
}
