import type { Connection, Note, SourceRef, Task } from "@/types";
import { searchChunks, type ScoredChunk, type SearchIndex } from "@/lib/retrieval";
import { sentences, stemLine, terms, containsQuote } from "@/lib/retrieval/text";
import { formatDue, plural } from "@/lib/utils";
import { conceptPhrases, conceptsIn, mentions, relatedPhrases } from "./concepts";
import { stem } from "@/lib/retrieval/text";
import { keyPoints } from "./summarize";

export interface LocalAnswer {
  text: string;
  sources: SourceRef[];
}

interface Context {
  question: string;
  notes: Note[];
  index: SearchIndex;
  tasks: Task[];
  connections: Connection[];
  noteId?: string | null;
  samples?: SampleAnswer[];
  now?: Date;
}

/** A hand-written demo answer. Each claim is tied to a quote and is dropped if the quote is gone. */
export interface SampleAnswer {
  match: RegExp;
  intro: string;
  sections: { heading: string; claims: { text: string; noteId: string; quote: string }[] }[];
  suggestion: string;
}

const QUESTION_WORDS = new Set(["learn", "know", "tell", "explain", "summar", "summari", "summariz", "compar", "idea", "note", "discuss", "similar", "concept", "creat", "studi", "study", "plan", "find", "think", "say", "question", "answer", "topic", "research", "relat", "main", "show", "list", "give", "week", "identify", "work", "lecture", "best", "thing", "detail"].map(stem));

const inlineName = (name: string) => (/^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);

class Citations {
  readonly list: SourceRef[] = [];
  cite(noteId: string, noteTitle: string, quote: string, heading: string | null = null, page: number | null = null): string {
    const hit = this.list.find((s) => s.noteId === noteId && s.quote === quote);
    if (hit) return `[${hit.n}]`;
    const n = this.list.length + 1;
    this.list.push({ n, noteId, noteTitle, heading, page, quote });
    return `[${n}]`;
  }
}

/** The sentence of a passage that best answers the question. */
function bestSentences(chunk: ScoredChunk["chunk"], question: string, count: number): string[] {
  const wanted = new Set(terms(question).filter((t) => !QUESTION_WORDS.has(t)));
  const concepts = conceptsIn(question);
  const direct = concepts.flatMap(conceptPhrases);
  const near = concepts.flatMap(relatedPhrases);
  return sentences(chunk.text)
    .filter((s) => s.length > 24 && !s.endsWith("?") && !s.includes(" | "))
    .map((s, i) => {
      const line = stemLine(s);
      const hits = terms(s).filter((t) => wanted.has(t)).length;
      return { s, i, score: hits * 1.2 + Math.min(mentions(line, direct), 2) * 1.5 + Math.min(mentions(line, near), 2) * 0.5 - i * 0.05 };
    })
    .filter((x) => x.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s.replace(/\s+/g, " "));
}

function taskAnswer(ctx: Context, cites: Citations): string | null {
  if (!/\b(tasks?|to-?dos?|action items?|next steps)\b/i.test(ctx.question)) return null;
  const now = ctx.now ?? new Date();
  const thisWeek = /\bthis week\b|\brecent/i.test(ctx.question);
  const since = now.getTime() - 7 * 86_400_000;
  const titles = new Map(ctx.notes.map((n) => [n.id, n.title]));
  const open = ctx.tasks.filter(
    (t) => t.status !== "dismissed" && t.status !== "done" && (!ctx.noteId || t.sourceNoteId === ctx.noteId) && (!thisWeek || new Date(t.createdAt).getTime() >= since),
  );
  if (!open.length) return `There are no open tasks ${thisWeek ? "from the past seven days " : ""}in ${ctx.noteId ? "this note" : "this workspace"}.`;
  const line = (t: Task) => {
    const title = t.sourceNoteId ? titles.get(t.sourceNoteId) : undefined;
    const cite = title ? ` ${cites.cite(t.sourceNoteId!, title, t.evidence ?? t.title)}` : "";
    const detail = [t.dueDate && `due ${formatDue(t.dueDate, now).replace(/^To/, "to").replace(/^Y/, "y")}`, t.assignee && `owner ${t.assignee}`].filter(Boolean).join(", ");
    return `- **${t.title}**${detail ? ` (${detail})` : ""}${cite}`;
  };
  const rank = { high: 0, medium: 1, low: 2 };
  const sorted = [...open].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || rank[a.priority] - rank[b.priority]);
  const accepted = sorted.filter((t) => t.status !== "suggested");
  const suggested = sorted.filter((t) => t.status === "suggested");
  return [
    `You have ${plural(open.length, "open task")}${thisWeek ? " captured in the past seven days" : ""}.`,
    accepted.length ? `### On your board\n${accepted.slice(0, 8).map(line).join("\n")}` : "",
    suggested.length ? `### Suggested, waiting for your decision\n${suggested.slice(0, 6).map(line).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

function sampleAnswer(ctx: Context, cites: Citations): string | null {
  const sample = !ctx.noteId && ctx.samples?.find((s) => s.match.test(ctx.question));
  if (!sample) return null;
  const byId = new Map(ctx.notes.map((n) => [n.id, n]));
  const sections = sample.sections
    .map((s) => ({ ...s, claims: s.claims.filter((c) => { const n = byId.get(c.noteId); return n && containsQuote(n.text, c.quote); }) }))
    .filter((s) => s.claims.length);
  if (sections.length < 2) return null;
  return [
    sample.intro,
    ...sections.map((s) => `### ${s.heading}\n${s.claims.map((c) => `- ${c.text} ${cites.cite(c.noteId, byId.get(c.noteId)!.title, c.quote)}`).join("\n")}`),
    `### Suggestion, not from your notes\n${sample.suggestion}`,
  ].join("\n\n");
}

/**
 * Answers from retrieved passages only. The on-device engine quotes and arranges
 * what the notes say; it never writes a claim that has no source.
 */
export function answerLocally(ctx: Context): LocalAnswer {
  const cites = new Citations();
  const done = (text: string): LocalAnswer => ({ text, sources: cites.list });
  const scope = ctx.noteId ? ctx.notes.filter((n) => n.id === ctx.noteId) : ctx.notes;
  if (!scope.some((n) => n.text.trim())) return done(ctx.noteId ? "This note is empty, so there is nothing to answer from yet." : "This workspace has no notes yet. Capture one and ask again.");

  const sample = sampleAnswer(ctx, cites);
  if (sample) return done(sample);
  const tasks = taskAnswer(ctx, cites);
  if (tasks) return done(tasks);

  if (ctx.noteId && /\b(summar|overview|about|key points?|tl;?dr|main)/i.test(ctx.question)) {
    const note = scope[0]!;
    const points = keyPoints(note.text, 4);
    if (points.length) return done(`Here is what “${note.title}” says:\n\n${points.map((p) => `- ${p} ${cites.cite(note.id, note.title, p)}`).join("\n")}`);
  }

  const asked = [...new Set(terms(ctx.question))].filter((t) => !QUESTION_WORDS.has(t));
  const concepts = conceptsIn(ctx.question);
  // Search on the topic, not on the phrasing of the question.
  const query = [...asked, ...concepts].join(" ") || ctx.question;
  const ranked = searchChunks(ctx.index, query, { limit: 24, noteId: ctx.noteId ?? undefined });
  const direct = concepts.flatMap(conceptPhrases);
  const onConcept = direct.length > 0 && ranked.slice(0, 8).some((r) => mentions(stemLine(`${r.chunk.noteTitle} ${r.chunk.text}`), direct) > 0);
  const top = ranked[0]?.score ?? 0;
  const covered = new Set(ranked.slice(0, 8).flatMap((r) => r.matched));
  const missing = asked.filter((t) => !covered.has(t));
  // The topic itself is absent, though neighbouring ideas may still be worth showing.
  const absent = !onConcept && asked.length > 0 && missing.length > asked.length / 2;
  const refuse = () => {
    const near = ctx.notes.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3).map((n) => `“${n.title}”`);
    return done(`I couldn't find anything about that in ${ctx.noteId ? "this note" : "your notes"}, so I won't guess.${!ctx.noteId && near.length ? `\n\nYour most recent notes are ${near.join(", ")}. You could ask about one of those, or capture a note on this topic first.` : ""}`);
  };
  if (!ranked.length || (absent && !concepts.length)) return refuse();

  // Keep the strongest passage or two from each of up to five notes.
  const relevant = ranked.filter((r) => r.score >= top * 0.3);
  const groups = new Map<string, ScoredChunk[]>();
  for (const r of relevant) {
    const g = groups.get(r.chunk.noteId) ?? [];
    if (g.length < 2 && (groups.size < 5 || groups.has(r.chunk.noteId))) groups.set(r.chunk.noteId, [...g, r]);
  }
  if (/\bcompar/i.test(ctx.question) && groups.size < 3) {
    // "Compare my startup notes" names one note; its connections supply the others.
    for (const c of ctx.connections) {
      const other = c.status === "dismissed" ? null : groups.has(c.sourceNoteId) ? c.targetNoteId : groups.has(c.targetNoteId) ? c.sourceNoteId : null;
      const note = other && !groups.has(other) && groups.size < 4 ? ctx.notes.find((n) => n.id === other) : null;
      const [first] = note ? keyPoints(note.text, 1) : [];
      if (note && first) groups.set(note.id, [{ chunk: { id: `${note.id}:0`, noteId: note.id, noteTitle: note.title, index: 0, heading: null, page: null, text: first }, score: 0, matched: [] }]);
    }
  }
  const plan = /\b(study|learning|revision)\s+plan\b/i.test(ctx.question);
  const which = /\bwhich notes?\b|\bsimilar\b/i.test(ctx.question);
  const compare = /\bcompar|\bdifference|\bversus\b|\bvs\b/i.test(ctx.question);

  const body = [...groups.values()].flatMap((group, i) => {
    const { noteTitle } = group[0]!.chunk;
    const note = compare ? ctx.notes.find((n) => n.id === group[0]!.chunk.noteId) : null;
    // A comparison reads better from each note's main points than from keyword hits.
    const picked = note ? keyPoints(note.text, 2).map((s) => ({ s, chunk: group[0]!.chunk })) : group.flatMap(({ chunk, score }) => (score === 0 ? [chunk.text] : bestSentences(chunk, query, groups.size === 1 ? 3 : 1)).map((s) => ({ s, chunk })));
    if (!picked.length) return [];
    const text = picked.map(({ s, chunk }) => `${s} ${cites.cite(chunk.noteId, noteTitle, s, chunk.heading, chunk.page)}`).join(" ");
    if (plan) return [`${i + 1}. **Review “${noteTitle}”.** ${text}`];
    if (ctx.noteId) return picked.map(({ s, chunk }) => `- ${s} ${cites.cite(chunk.noteId, noteTitle, s, chunk.heading, chunk.page)}`);
    return [`- **${noteTitle}:** ${text}`];
  });
  if (!body.length && absent) return refuse();
  if (!body.length) return done("The closest passages are lists or tables that don't answer this directly, so I'd rather not guess. Try naming the topic more specifically.");

  const count = body.length;
  const intro = absent
    ? `None of your notes mention ${concepts.map(inlineName).join(" or ")} directly. The closest related material:`
    : ctx.noteId
    ? "This note says:"
    : plan ? "A study order built from your notes, strongest match first:"
    : which ? `${plural(count, "note")} ${count === 1 ? "discusses" : "discuss"} this:`
    : compare ? "Side by side, in your own words:"
    : `Your notes cover this in ${plural(count, "place")}:`;

  const links = ctx.connections.filter((c) => c.status !== "dismissed" && groups.has(c.sourceNoteId) && groups.has(c.targetNoteId)).slice(0, 3);
  const titleOf = (id: string) => ctx.notes.find((n) => n.id === id)?.title ?? "";
  return done(
    [
      intro,
      body.join("\n"),
      links.length && !plan && !absent ? `### How they connect\n${links.map((c) => `- “${titleOf(c.sourceNoteId)}” and “${titleOf(c.targetNoteId)}”: ${c.explanation}`).join("\n")}` : "",
      plan ? "### Suggestion, not from your notes\nTurn the first two notes into a study set, then review the due cards a day later." : "",
      missing.length && asked.length > 1 && !concepts.length ? `I found nothing that mentions “${missing[0]}”, so that part is unanswered.` : "",
    ].filter(Boolean).join("\n\n"),
  );
}
