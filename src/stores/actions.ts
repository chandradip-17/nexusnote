import { toast } from "sonner";
import type {
  Card, Collection, Connection, DocNode, Engine, Note, NoteSource, Priority, StudySet, Task, TaskStatus,
} from "@/types";
import { docText, emptyDoc } from "@/lib/content/doc";
import type { Analysis, StudyOutput } from "@/lib/ai/schemas";
import { schedule as nextReview } from "@/lib/study/spacing";
import { noteHash, nowIso, uid } from "@/lib/utils";
import { drop, mutate, patch, put, useWorkspace } from "./workspace";

const data = () => useWorkspace.getState().data;
const stamps = () => {
  const now = nowIso();
  return { createdAt: now, updatedAt: now };
};

export const getNote = (id: string) => data().notes[id];

export function findNoteByTitle(title: string): Note | undefined {
  const wanted = title.trim().toLowerCase();
  return Object.values(data().notes).find((n) => !n.deletedAt && n.title.trim().toLowerCase() === wanted);
}

export const resolveTitle = (title: string) => findNoteByTitle(title)?.id ?? null;

/* Notes */

export function createNote(input: { title?: string; content?: DocNode; tags?: string[]; collectionId?: string | null; source?: NoteSource } = {}): Note {
  const content = input.content ?? emptyDoc();
  const note: Note = {
    id: uid(), title: input.title ?? "", content, text: docText(content), tags: normalizeTags(input.tags ?? []),
    collectionId: input.collectionId ?? null, favorite: false, source: input.source ?? "manual",
    archivedAt: null, deletedAt: null, lastOpenedAt: nowIso(), ...stamps(),
  };
  put("notes", note);
  return note;
}

/** Opens a blank note, reusing one that was never written in so empties don't pile up. */
export function blankNoteId(): string {
  const blank = Object.values(data().notes).find((n) => !n.title && !n.text && !n.tags.length && !n.deletedAt && !n.archivedAt && n.source === "manual" && n.content.content?.length === 1);
  return (blank ?? createNote()).id;
}

export const normalizeTags = (tags: string[]) =>
  [...new Set(tags.map((t) => t.trim().replace(/^#/, "").toLowerCase().replace(/\s+/g, "-").slice(0, 40)).filter(Boolean))].slice(0, 12);

export const setNoteContent = (id: string, content: DocNode) => patch("notes", id, { content, text: docText(content) });
export const setNoteTitle = (id: string, title: string) => patch("notes", id, { title: title.slice(0, 200) });
export const setNoteTags = (id: string, tags: string[]) => patch("notes", id, { tags: normalizeTags(tags) });
export const setNoteCollection = (id: string, collectionId: string | null) => patch("notes", id, { collectionId });
export const markOpened = (id: string) => patch("notes", id, { lastOpenedAt: nowIso() }, false);

export function toggleFavorite(id: string) {
  const note = getNote(id);
  if (note) patch("notes", id, { favorite: !note.favorite }, false);
}

export function duplicateNote(id: string): Note | undefined {
  const note = getNote(id);
  if (!note) return;
  return createNote({ title: `${note.title || "Untitled"} (copy)`, content: structuredClone(note.content), tags: note.tags, collectionId: note.collectionId, source: note.source });
}

export function archiveNote(id: string) {
  patch("notes", id, { archivedAt: nowIso() }, false);
  toast("Note archived", { action: { label: "Undo", onClick: () => restoreNote(id) } });
}

export function trashNote(id: string) {
  patch("notes", id, { deletedAt: nowIso() }, false);
  toast("Moved to trash", { action: { label: "Undo", onClick: () => restoreNote(id) } });
}

export const restoreNote = (id: string) => patch("notes", id, { deletedAt: null, archivedAt: null }, false);

/** Permanent: removes the note and everything that only makes sense with it. */
export function deleteNoteForever(id: string) {
  mutate((d) => {
    const keep = <T extends { id: string }>(rows: Record<string, T>, test: (row: T) => boolean) =>
      Object.fromEntries(Object.entries(rows).filter(([, r]) => test(r)));
    return {
      notes: keep(d.notes, (n) => n.id !== id),
      analyses: keep(d.analyses, (a) => a.noteId !== id),
      connections: keep(d.connections, (c) => c.sourceNoteId !== id && c.targetNoteId !== id),
      attachments: keep(d.attachments, (a) => a.noteId !== id),
      insights: keep(d.insights, (i) => !i.noteIds.includes(id)),
      tasks: Object.fromEntries(
        Object.values(d.tasks)
          .filter((t) => !(t.sourceNoteId === id && (t.status === "suggested" || t.status === "dismissed")))
          .map((t) => [t.id, t.sourceNoteId === id ? { ...t, sourceNoteId: null, updatedAt: nowIso() } : t]),
      ),
      cards: Object.fromEntries(Object.values(d.cards).map((c) => [c.id, c.sourceNoteId === id ? { ...c, sourceNoteId: null, updatedAt: nowIso() } : c])),
      studySets: Object.fromEntries(
        Object.values(d.studySets).map((s) => [s.id, s.noteIds.includes(id) ? { ...s, noteIds: s.noteIds.filter((n) => n !== id), updatedAt: nowIso() } : s]),
      ),
      chatSessions: Object.fromEntries(
        Object.values(d.chatSessions).map((s) => [s.id, s.noteId === id ? { ...s, noteId: null, mode: "workspace" as const, updatedAt: nowIso() } : s]),
      ),
    };
  });
}

/* Collections */

export function createCollection(name: string, description = ""): Collection {
  const row: Collection = { id: uid(), name: name.trim().slice(0, 80) || "Untitled collection", description: description.slice(0, 200), ...stamps() };
  put("collections", row);
  return row;
}
export const updateCollection = (id: string, changes: Partial<Pick<Collection, "name" | "description">>) => patch("collections", id, changes);

/** Notes survive; they just lose their collection. */
export function deleteCollection(id: string) {
  mutate((d) => ({
    notes: Object.fromEntries(Object.values(d.notes).map((n) => [n.id, n.collectionId === id ? { ...n, collectionId: null } : n])),
    collections: Object.fromEntries(Object.entries(d.collections).filter(([k]) => k !== id)),
  }));
}

/* Tasks */

export function createTask(input: { title: string; status?: TaskStatus; priority?: Priority; dueDate?: string | null; assignee?: string | null; sourceNoteId?: string | null }): Task {
  const task: Task = {
    id: uid(), title: input.title.trim().slice(0, 240), status: input.status ?? "todo", priority: input.priority ?? "medium",
    dueDate: input.dueDate ?? null, assignee: input.assignee?.trim() || null, sourceNoteId: input.sourceNoteId ?? null,
    evidence: null, origin: "manual", completedAt: input.status === "done" ? nowIso() : null, ...stamps(),
  };
  put("tasks", task);
  return task;
}

/** Adds AI-found tasks as suggestions. They join the list only when accepted. */
export function suggestTasks(noteId: string, items: Analysis["suggested_tasks"]) {
  put("tasks", ...items.map((t): Task => ({
    id: uid(), title: t.title, status: "suggested", priority: t.priority, dueDate: t.due_date, assignee: t.assignee,
    sourceNoteId: noteId, evidence: t.evidence, origin: "ai", completedAt: null, ...stamps(),
  })));
}

export function updateTask(id: string, changes: Partial<Pick<Task, "title" | "status" | "priority" | "dueDate" | "assignee" | "sourceNoteId">>) {
  const completion = changes.status ? { completedAt: changes.status === "done" ? nowIso() : null } : {};
  patch("tasks", id, { ...changes, ...completion });
}
export const acceptTask = (id: string) => updateTask(id, { status: "todo" });
export const dismissTask = (id: string) => updateTask(id, { status: "dismissed" });
export function deleteTask(id: string) {
  const task = data().tasks[id];
  if (!task) return;
  drop("tasks", [id]);
  toast("Task deleted", { action: { label: "Undo", onClick: () => put("tasks", task) } });
}

/* Connections */

export const setConnectionStatus = (id: string, status: Connection["status"]) => patch("connections", id, { status });

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function connectNotes(sourceNoteId: string, targetNoteId: string, explanation: string): Connection | null {
  if (sourceNoteId === targetNoteId) return null;
  const existing = Object.values(data().connections).find((c) => pairKey(c.sourceNoteId, c.targetNoteId) === pairKey(sourceNoteId, targetNoteId));
  if (existing) {
    patch("connections", existing.id, { status: "accepted", ...(explanation.trim() && { explanation: explanation.trim(), origin: "manual" as const }) });
    return data().connections[existing.id] ?? null;
  }
  const row: Connection = {
    id: uid(), sourceNoteId, targetNoteId, relationship: "related", explanation: explanation.trim() || "Connected by you.",
    sharedConcepts: [], sourceQuote: null, targetQuote: null, strength: 1, status: "accepted", origin: "manual", engine: null, runId: null, ...stamps(),
  };
  put("connections", row);
  return row;
}
export const deleteConnection = (id: string) => drop("connections", [id]);

/* Analysis */

/**
 * Stores an analysis. Decisions the user already made win: an accepted or dismissed
 * connection or task is never reopened, and stale suggestions are replaced.
 */
export function applyAnalysis(note: Note, analysis: Analysis, engine: Engine, runId: string) {
  mutate((d) => {
    const now = nowIso();
    const pairs = new Map(Object.values(d.connections).map((c) => [pairKey(c.sourceNoteId, c.targetNoteId), c]));
    const connections = Object.fromEntries(
      Object.entries(d.connections).filter(([, c]) => !(c.status === "suggested" && c.sourceNoteId === note.id && c.origin === "ai")),
    );
    for (const c of analysis.connections) {
      const previous = pairs.get(pairKey(note.id, c.target_note_id));
      if (previous && connections[previous.id]) continue;
      const id = previous?.id ?? uid();
      connections[id] = {
        id, sourceNoteId: note.id, targetNoteId: c.target_note_id, relationship: c.relationship, explanation: c.explanation,
        sharedConcepts: c.shared_concepts, sourceQuote: c.source_quote, targetQuote: c.target_quote, strength: c.confidence,
        status: "suggested", origin: "ai", engine, runId, createdAt: previous?.createdAt ?? now, updatedAt: now,
      };
    }

    const mine = Object.values(d.tasks).filter((t) => t.sourceNoteId === note.id);
    const decided = new Set(mine.filter((t) => t.status !== "suggested").flatMap((t) => [t.title.toLowerCase(), t.evidence?.toLowerCase() ?? ""]));
    const tasks = Object.fromEntries(Object.entries(d.tasks).filter(([, t]) => !(t.sourceNoteId === note.id && t.status === "suggested")));
    for (const t of analysis.suggested_tasks) {
      if (decided.has(t.title.toLowerCase()) || decided.has(t.evidence.toLowerCase())) continue;
      const id = mine.find((m) => m.status === "suggested" && m.title === t.title)?.id ?? uid();
      tasks[id] = {
        id, title: t.title, status: "suggested", priority: t.priority, dueDate: t.due_date, assignee: t.assignee,
        sourceNoteId: note.id, evidence: t.evidence, origin: "ai", completedAt: null, createdAt: now, updatedAt: now,
      };
    }

    const insights = Object.fromEntries(Object.entries(d.insights).filter(([, i]) => i.noteIds[0] !== note.id || i.dismissed));
    if (analysis.insight && !Object.values(insights).some((i) => i.text === analysis.insight!.text)) {
      const id = uid();
      // The analysed note goes first: that is how a later run finds and replaces this insight.
      const noteIds = [note.id, ...analysis.insight.note_ids.filter((n) => n !== note.id)];
      insights[id] = { id, text: analysis.insight.text, concept: analysis.insight.concept, noteIds, engine, dismissed: false, createdAt: now, updatedAt: now };
    }

    return {
      connections, tasks, insights,
      analyses: {
        ...d.analyses,
        [note.id]: {
          id: note.id, noteId: note.id, contentHash: noteHash(note), summary: analysis.summary, concepts: analysis.concepts,
          suggestedTags: normalizeTags(analysis.suggested_tags).filter((t) => !note.tags.includes(t)), openQuestions: analysis.open_questions,
          engine, createdAt: d.analyses[note.id]?.createdAt ?? now, updatedAt: now,
        },
      },
    };
  });
}

export const dismissInsight = (id: string) => patch("insights", id, { dismissed: true });

/* Study */

export function saveStudySet(output: StudyOutput, noteIds: string[], engine: Engine, title = output.title): StudySet {
  const set: StudySet = { id: uid(), title, description: "", noteIds, engine, ...stamps() };
  const cards = output.cards.map((c): Card => ({
    id: uid(), setId: set.id, kind: c.kind, front: c.front, back: c.back, options: c.options, answerIndex: c.answer_index,
    explanation: c.explanation, sourceNoteId: c.source_note_id, sourceQuote: c.source_quote,
    ease: 2.5, intervalDays: 0, repetitions: 0, dueAt: nowIso(), ...stamps(),
  }));
  mutate((d) => ({
    studySets: { ...d.studySets, [set.id]: set },
    cards: { ...d.cards, ...Object.fromEntries(cards.map((c) => [c.id, c])) },
  }));
  return set;
}

export function reviewCard(card: Card, grade: "again" | "hard" | "good" | "easy") {
  mutate((d) => {
    const id = uid();
    return {
      cards: { ...d.cards, [card.id]: { ...card, ...nextReview(card, grade), updatedAt: nowIso() } },
      reviews: { ...d.reviews, [id]: { id, cardId: card.id, setId: card.setId, correct: grade !== "again", ...stamps() } },
    };
  });
}

export function deleteStudySet(id: string) {
  mutate((d) => ({
    studySets: Object.fromEntries(Object.entries(d.studySets).filter(([k]) => k !== id)),
    cards: Object.fromEntries(Object.entries(d.cards).filter(([, c]) => c.setId !== id)),
    reviews: Object.fromEntries(Object.entries(d.reviews).filter(([, r]) => r.setId !== id)),
  }));
}

/* Chat */

export function deleteChat(id: string) {
  mutate((d) => ({
    chatSessions: Object.fromEntries(Object.entries(d.chatSessions).filter(([k]) => k !== id)),
    chatMessages: Object.fromEntries(Object.entries(d.chatMessages).filter(([, m]) => m.sessionId !== id)),
  }));
}
