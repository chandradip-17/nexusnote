import type { NoteAnalysis, Priority, Task, TaskStatus, WorkspaceData } from "@/types";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { docText } from "@/lib/content/doc";
import { addDays, noteHash, toDateKey } from "@/lib/utils";
import { LEXICON } from "@/lib/ai/local/lexicon";
import { buildStudySet } from "@/lib/ai/local/study";
import { SEED_COLLECTIONS, SEED_NOTES } from "./notes";
import { SEED_CONNECTIONS, SEED_INSIGHTS } from "./links";

export const emptyWorkspace = (): WorkspaceData => ({
  notes: {}, collections: {}, analyses: {}, connections: {}, insights: {}, tasks: {},
  studySets: {}, cards: {}, reviews: {}, chatSessions: {}, chatMessages: {}, attachments: {},
});

const byId = <T extends { id: string }>(rows: T[]): Record<string, T> => Object.fromEntries(rows.map((r) => [r.id, r]));

const TASKS: [title: string, status: TaskStatus, priority: Priority, dueIn: number | null, assignee: string | null, note: string, evidence: string][] = [
  ["Cache embeddings so the first answer of the day is fast", "in_progress", "high", 1, "Devon", "demo-meeting", "Devon to cache embeddings so the first answer of the day is fast"],
  ["Draft the security questionnaire for the review", "todo", "high", 3, "Priya", "demo-meeting", "Priya to draft the security questionnaire for the review"],
  ["Ask each pilot for a retention number", "todo", "medium", 6, "Maya", "demo-meeting", "Maya to ask each pilot for a retention number"],
  ["Show the last-updated date beside every citation", "in_progress", "medium", 9, null, "demo-feedback", "We need to show the last-updated date beside every citation."],
  ["Write up the browser extension idea for later", "done", "low", null, "Tomás", "demo-meeting", "Tomás to write up the browser extension idea for later"],
  ["Record a two-minute product demo", "todo", "low", 14, null, "demo-launch", "Record a two-minute product demo"],
  ["Replace the market slide with numbers from Market research", "suggested", "medium", null, null, "demo-pitch", "We need to replace the market slide with numbers from Market research."],
  ["Email the 23 people who answered the market survey", "suggested", "medium", null, null, "demo-launch", "Email the 23 people who answered the market survey"],
];

/** Builds the demo workspace. Dates are relative to `now`, so it never looks abandoned. */
export function createDemoWorkspace(now = new Date()): WorkspaceData {
  const data = emptyWorkspace();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const daysAgo = (d: number) => hoursAgo(d * 24);
  const stamp = (h: number) => ({ createdAt: hoursAgo(h), updatedAt: hoursAgo(h) });
  const titles = new Map(SEED_NOTES.map((n) => [n.title.toLowerCase(), n.id]));
  const describe = new Map(LEXICON.map((l) => [l.name, l.description]));

  data.collections = byId(SEED_COLLECTIONS.map(({ id, name, description }) => ({ id, name, description, ...stamp(24 * 42) })));

  for (const seed of SEED_NOTES) {
    const content = markdownToDoc(seed.body, (title) => titles.get(title.toLowerCase()) ?? null);
    const text = docText(content);
    data.notes[seed.id] = {
      id: seed.id, title: seed.title, content, text, tags: seed.tags,
      collectionId: `demo-c-${seed.collection}`, favorite: Boolean(seed.favorite),
      source: seed.id === "demo-meeting" ? "meeting" : "manual",
      archivedAt: null, deletedAt: null, lastOpenedAt: seed.editedHoursAgo < 60 ? hoursAgo(seed.editedHoursAgo) : null,
      createdAt: daysAgo(seed.createdDaysAgo), updatedAt: hoursAgo(seed.editedHoursAgo),
    };
    const analysis: NoteAnalysis = {
      id: seed.id, noteId: seed.id, contentHash: noteHash({ title: seed.title, text }), summary: seed.summary,
      concepts: seed.concepts.map((name) => ({ name, description: describe.get(name) ?? "" })),
      suggestedTags: [], openQuestions: seed.questions ?? [], engine: "simulated", ...stamp(seed.editedHoursAgo),
    };
    data.analyses[seed.id] = analysis;
  }

  data.connections = byId(
    SEED_CONNECTIONS.map((c, i) => ({
      id: `demo-l-${i + 1}`, sourceNoteId: c.a, targetNoteId: c.b, relationship: c.relationship, explanation: c.explanation,
      sharedConcepts: c.concepts, sourceQuote: c.aQuote, targetQuote: c.bQuote, strength: c.strength, status: c.status,
      origin: "ai" as const, engine: "simulated" as const, runId: null, ...stamp(c.status === "suggested" ? 6 + i : 100 + i * 9),
    })),
  );
  data.insights = byId(SEED_INSIGHTS.map((x) => ({ ...x, engine: "simulated" as const, dismissed: false, ...stamp(8) })));

  data.tasks = byId(
    TASKS.map(([title, status, priority, dueIn, assignee, sourceNoteId, evidence], i): Task => ({
      id: `demo-t-${i + 1}`, title, status, priority, assignee, sourceNoteId, evidence,
      dueDate: dueIn === null ? null : toDateKey(addDays(now, dueIn)), origin: "ai",
      completedAt: status === "done" ? hoursAgo(20) : null, ...stamp(30 + i),
    })),
  );

  const studyNotes = ["demo-rag", "demo-vectors", "demo-quality"].map((id) => data.notes[id]!);
  const set = buildStudySet(studyNotes, data.analyses, { flashcards: 8, quiz: 4 });
  data.studySets["demo-s-1"] = {
    id: "demo-s-1", title: "How Cairn finds answers", description: "Retrieval, vectors and measuring quality",
    noteIds: studyNotes.map((n) => n.id), engine: "simulated", ...stamp(48),
  };
  data.cards = byId(
    set.cards.map((c, i) => ({
      id: `demo-k-${i + 1}`, setId: "demo-s-1", kind: c.kind, front: c.front, back: c.back, options: c.options, answerIndex: c.answer_index,
      explanation: c.explanation, sourceNoteId: c.source_note_id, sourceQuote: c.source_quote,
      ease: 2.5, intervalDays: 0, repetitions: 0, dueAt: hoursAgo(1), ...stamp(48),
    })),
  );
  return data;
}

