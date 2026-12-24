import { describe, expect, it } from "vitest";
import type { Card } from "@/types";
import { answerLocally } from "@/lib/ai/local/answer";
import { parseDueDate } from "@/lib/ai/local/dates";
import { structureMeeting } from "@/lib/ai/local/meeting";
import { buildStudySet } from "@/lib/ai/local/study";
import { extractTasks } from "@/lib/ai/local/tasks";
import { groundAnalysis, groundStudy, type Analysis, type StudyOutput } from "@/lib/ai/schemas";
import { SAMPLE_ANSWERS, SAMPLE_TRANSCRIPT } from "@/lib/demo/links";
import { createDemoWorkspace } from "@/lib/demo/seed";
import { buildIndex, searchNotes } from "@/lib/retrieval";
import { containsQuote } from "@/lib/retrieval/text";
import { schedule } from "@/lib/study/spacing";
import { createRateLimiter } from "@/lib/validation/rate-limit";

const demo = createDemoWorkspace();
const notes = Object.values(demo.notes);
const now = new Date(2026, 11, 24, 10); // a Thursday

describe("tasks", () => {
  it("never invents an owner or a date", () => {
    const [task] = extractTasks("We need to review the onboarding script before new customers join.", { now });
    expect(task).toMatchObject({ due_date: null, assignee: null });
  });
  it("keeps an owner and a date that were stated", () => {
    const task = extractTasks("- Devon will prototype gap clustering by Friday", { now })[0]!;
    expect(task.assignee).toBe("Devon");
    expect(task.due_date).toBe("2026-12-25");
  });
  it("reads only explicit dates", () => {
    expect(parseDueDate("by 2027-01-15", now)).toBe("2027-01-15");
    expect(parseDueDate("soon, ideally", now)).toBeNull();
  });
  it("structures a meeting without adding facts", () => {
    const m = structureMeeting(SAMPLE_TRANSCRIPT, { now });
    expect(m.decisions.length).toBeGreaterThan(0);
    for (const t of m.action_items) expect(containsQuote(SAMPLE_TRANSCRIPT, t.evidence)).toBe(true);
    expect(m.action_items.find((t) => /onboarding/.test(t.title))?.due_date ?? null).toBeNull();
  });
});

describe("grounding AI output", () => {
  const note = { id: "a", title: "A", text: "Retrieval lowers cost. Devon will test it." };
  const other = { id: "b", title: "B", text: "Cost drives the margin." };
  const link = (target: string, quote: string) => ({ target_note_id: target, relationship: "supports" as const, explanation: "x", shared_concepts: ["Cost"], source_quote: "Retrieval lowers cost.", target_quote: quote, confidence: 3 });
  const base: Analysis = {
    summary: "s", concepts: [], suggested_tags: [], open_questions: [],
    suggested_tasks: [{ title: "Test it", priority: "medium", due_date: null, assignee: "Devon", evidence: "Devon will test it." }, { title: "Fire everyone", priority: "high", due_date: null, assignee: null, evidence: "The CEO said so." }],
    connections: [link("b", "Cost drives the margin."), link("other-tenant", "Cost drives the margin."), link("b", "duplicate"), link("a", "Retrieval lowers cost.")],
    insight: { text: "i", concept: null, note_ids: ["a", "other-tenant"] },
  };
  it("rejects unknown notes, invented quotes and unsupported tasks", () => {
    const g = groundAnalysis(base, note, [other]);
    expect(g.connections.map((c) => c.target_note_id)).toEqual(["b"]);
    expect(g.connections[0]!.confidence).toBe(1);
    expect(g.suggested_tasks.map((t) => t.title)).toEqual(["Test it"]);
    expect(g.insight).toBeNull();
  });
  it("rejects study cards without a real source or with broken options", () => {
    const card = { kind: "quiz" as const, front: "q", back: "a", options: ["1", "2", "3", "4"], answer_index: 0, explanation: "", source_note_id: "b", source_quote: "Cost drives the margin." };
    const out: StudyOutput = { title: "t", cards: [card, { ...card, options: ["1", "1", "2", "3"] }, { ...card, answer_index: 7 }, { ...card, source_note_id: "zzz" }, { ...card, source_quote: "made up" }] };
    expect(groundStudy(out, [other]).cards).toHaveLength(1);
  });
});

describe("answers and search", () => {
  const context = (question: string, noteId: string | null = null) => answerLocally({ question, noteId, notes, index: buildIndex(notes), connections: Object.values(demo.connections), tasks: Object.values(demo.tasks), samples: SAMPLE_ANSWERS });
  it("cites real passages from several notes", () => {
    const a = context("How does our technical architecture support the business strategy?");
    expect(new Set(a.sources.map((s) => s.noteId)).size).toBeGreaterThan(2);
    for (const s of a.sources) expect(containsQuote(demo.notes[s.noteId]!.text, s.quote)).toBe(true);
  });
  it("says so when the notes have no answer", () => {
    const a = context("What is the boiling point of tungsten?");
    expect(a.sources).toHaveLength(0);
  });
  it("stays inside one note when asked to", () => {
    const a = context("What does it cost?", "demo-pricing");
    expect(a.sources.every((s) => s.noteId === "demo-pricing")).toBe(true);
  });
  it("finds notes by title, body and tag", () => {
    const index = buildIndex(notes);
    expect(searchNotes(notes, index, "Pricing strategy")[0]?.note.id).toBe("demo-pricing");
    const tag = demo.notes["demo-rag"]!.tags[0]!;
    expect(searchNotes(notes, index, `tag:${tag}`).every((h) => h.note.tags.includes(tag))).toBe(true);
  });
  it("makes study cards that quote their source", () => {
    const picked = ["demo-rag", "demo-vectors"].map((id) => demo.notes[id]!);
    const set = buildStudySet(picked, demo.analyses, { flashcards: 8, quiz: 4 });
    expect(set.cards.length).toBeGreaterThan(3);
    expect(groundStudy(set, picked).cards).toHaveLength(set.cards.length);
  });
});

describe("spacing and rate limits", () => {
  const card = { ease: 2.5, intervalDays: 0, repetitions: 0 } as Card;
  it("widens after a hit and resets after a miss", () => {
    const one = schedule(card, "good", now);
    const two = schedule(one, "good", now);
    const three = schedule(two, "good", now);
    expect([one.intervalDays, two.intervalDays]).toEqual([1, 3]);
    expect(three.intervalDays).toBeGreaterThan(3);
    expect(schedule(three, "again", now)).toMatchObject({ intervalDays: 0, repetitions: 0 });
    expect(schedule({ ...card, ease: 1.3 }, "again", now).ease).toBe(1.3);
  });
  it("limits each caller separately and refills", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect([limiter.take("a", 0), limiter.take("a", 0)]).toEqual([0, 0]);
    expect(limiter.take("a", 0)).toBeGreaterThan(0);
    expect(limiter.take("b", 0)).toBe(0);
    expect(limiter.take("a", 1000)).toBe(0);
  });
});

describe("the tour's brainstorm", () => {
  it("is summarized in whole sentences", async () => {
    const { GUIDE_NOTE } = await import("@/lib/demo/links");
    const { summarize } = await import("@/lib/ai/local/summarize");
    const { markdownToDoc } = await import("@/lib/content/from-markdown");
    const { docText } = await import("@/lib/content/doc");
    expect(summarize(docText(markdownToDoc(GUIDE_NOTE.markdown)), 2)).toMatchInlineSnapshot(`"Every time retrieval finds nothing, that's a gap. Customers trust an answer more when they can see the citation."`);
  });
});
