import { describe, expect, it } from "vitest";
import { createDemoWorkspace } from "@/lib/demo/seed";
import { SAMPLE_ANSWERS, SEED_CONNECTIONS, SEED_INSIGHTS } from "@/lib/demo/links";
import { containsQuote } from "@/lib/retrieval/text";
import { linkedNoteIds } from "@/lib/content/doc";
import { noteHash } from "@/lib/utils";

const data = createDemoWorkspace(new Date("2026-06-10T09:00:00"));

describe("demo workspace", () => {
  it("has 10 to 15 substantial notes", () => {
    const notes = Object.values(data.notes);
    expect(notes.length).toBeGreaterThanOrEqual(10);
    expect(notes.length).toBeLessThanOrEqual(15);
    for (const n of notes) expect(n.text.length, n.title).toBeGreaterThan(400);
  });

  it("grounds every seeded connection in both notes", () => {
    for (const c of SEED_CONNECTIONS) {
      expect(containsQuote(data.notes[c.a]!.text, c.aQuote), `${c.a}: ${c.aQuote}`).toBe(true);
      expect(containsQuote(data.notes[c.b]!.text, c.bQuote), `${c.b}: ${c.bQuote}`).toBe(true);
    }
  });

  it("grounds every claim in the sample answers", () => {
    for (const claim of SAMPLE_ANSWERS.flatMap((s) => s.sections.flatMap((x) => x.claims)))
      expect(containsQuote(data.notes[claim.noteId]!.text, claim.quote), claim.quote).toBe(true);
  });

  it("grounds every task in its source note", () => {
    for (const t of Object.values(data.tasks)) expect(containsQuote(data.notes[t.sourceNoteId!]!.text, t.evidence!), t.title).toBe(true);
  });

  it("only references notes that exist", () => {
    for (const i of SEED_INSIGHTS) for (const id of i.noteIds) expect(data.notes[id]).toBeDefined();
    const links = Object.values(data.notes).flatMap((n) => linkedNoteIds(n.content));
    expect(links.length).toBeGreaterThan(8);
    for (const id of links) expect(data.notes[id]).toBeDefined();
    for (const n of Object.values(data.notes)) expect(n.text, n.title).not.toContain("[[");
  });

  it("marks seeded analyses as simulated and current", () => {
    for (const a of Object.values(data.analyses)) {
      expect(a.engine).toBe("simulated");
      expect(a.contentHash).toBe(noteHash(data.notes[a.noteId]!));
      for (const c of a.concepts) expect(c.description, c.name).not.toBe("");
    }
  });

  it("ships study cards that are due", () => {
    const cards = Object.values(data.cards);
    expect(cards.filter((c) => c.kind === "quiz").length).toBeGreaterThanOrEqual(3);
    expect(cards.filter((c) => c.kind === "flashcard").length).toBeGreaterThanOrEqual(6);
  });
});
