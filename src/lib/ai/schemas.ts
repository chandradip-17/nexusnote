import { z } from "zod";
import { containsQuote } from "@/lib/retrieval/text";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), "Not a calendar date");

export const PrioritySchema = z.enum(["low", "medium", "high"]);

export const SuggestedTaskSchema = z.object({
  title: z.string().min(1),
  priority: PrioritySchema,
  due_date: dateKey.nullable().describe("YYYY-MM-DD, only when the note states a date or deadline. Otherwise null."),
  assignee: z.string().nullable().describe("Only when the note names who owns the task. Otherwise null."),
  evidence: z.string().describe("The exact sentence or line in the note this task comes from."),
});

export const RelationshipSchema = z.enum(["shared_concept", "semantic_similarity", "supports", "contrasts", "extends"]);

export const AnalysisSchema = z.object({
  summary: z.string().min(1),
  concepts: z.array(z.object({ name: z.string().min(1), description: z.string() })),
  suggested_tags: z.array(z.string()),
  suggested_tasks: z.array(SuggestedTaskSchema),
  open_questions: z.array(z.string()),
  connections: z.array(
    z.object({
      target_note_id: z.string(),
      relationship: RelationshipSchema,
      explanation: z.string().min(1),
      shared_concepts: z.array(z.string()),
      source_quote: z.string().describe("Verbatim quote from the analysed note that supports the connection."),
      target_quote: z.string().describe("Verbatim quote from the target note that supports the connection."),
      confidence: z.number().describe("0 to 1"),
    }),
  ),
  insight: z
    .object({ text: z.string().min(1), concept: z.string().nullable(), note_ids: z.array(z.string()) })
    .nullable()
    .describe("One observation that only becomes visible across several notes, or null."),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const StudySchema = z.object({
  title: z.string().min(1),
  cards: z.array(
    z.object({
      kind: z.enum(["flashcard", "quiz"]),
      front: z.string().min(1),
      back: z.string().min(1).describe("The answer. For a quiz, the text of the correct option."),
      options: z.array(z.string()).nullable().describe("Exactly four options for a quiz, null for a flashcard."),
      answer_index: z.number().int().nullable(),
      explanation: z.string(),
      source_note_id: z.string(),
      source_quote: z.string().describe("Verbatim quote from the source note that supports the answer."),
    }),
  ),
});
export type StudyOutput = z.infer<typeof StudySchema>;

export const MeetingSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  key_points: z.array(z.string()),
  decisions: z.array(z.string()),
  action_items: z.array(SuggestedTaskSchema),
  suggested_tags: z.array(z.string()),
});
export type MeetingOutput = z.infer<typeof MeetingSchema>;

export interface NoteForAi {
  id: string;
  title: string;
  text: string;
}

/**
 * Drops anything a model returned that the notes do not support: unknown note ids,
 * quotes that do not appear in the note they are attributed to, and tasks without evidence.
 */
export function groundAnalysis(analysis: Analysis, note: NoteForAi, candidates: NoteForAi[]): Analysis {
  const byId = new Map(candidates.filter((c) => c.id !== note.id).map((c) => [c.id, c]));
  const own = `${note.title}\n${note.text}`;
  const seen = new Set<string>();
  const connections = analysis.connections.filter((c) => {
    const target = byId.get(c.target_note_id);
    if (!target || seen.has(c.target_note_id)) return false;
    if (!containsQuote(own, c.source_quote) || !containsQuote(`${target.title}\n${target.text}`, c.target_quote)) return false;
    seen.add(c.target_note_id);
    return true;
  });
  const insight = analysis.insight;
  const insightIds = [...new Set(insight?.note_ids.filter((id) => id === note.id || byId.has(id)) ?? [])];
  return {
    ...analysis,
    concepts: analysis.concepts.slice(0, 12),
    suggested_tags: analysis.suggested_tags.slice(0, 6),
    suggested_tasks: analysis.suggested_tasks.filter((t) => containsQuote(own, t.evidence)).slice(0, 12),
    open_questions: analysis.open_questions.slice(0, 6),
    connections: connections
      .map((c) => ({ ...c, confidence: Math.min(1, Math.max(0, c.confidence)) }))
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 6),
    insight: insight && insightIds.length >= 2 ? { ...insight, note_ids: insightIds } : null,
  };
}

export function groundStudy(output: StudyOutput, notes: NoteForAi[]): StudyOutput {
  const byId = new Map(notes.map((n) => [n.id, n]));
  return {
    ...output,
    cards: output.cards.filter((c) => {
      const note = byId.get(c.source_note_id);
      if (!note || !containsQuote(`${note.title}\n${note.text}`, c.source_quote)) return false;
      if (c.kind === "flashcard") return true;
      return c.options?.length === 4 && new Set(c.options).size === 4 && c.answer_index !== null && c.answer_index >= 0 && c.answer_index < 4;
    }),
  };
}

export function groundMeeting(output: MeetingOutput, transcript: string): MeetingOutput {
  return { ...output, action_items: output.action_items.filter((t) => containsQuote(transcript, t.evidence)) };
}

export const TRANSFORM_ACTIONS = [
  "summarize", "professional", "simplify", "expand", "shorten", "beginner",
  "key_points", "action_items", "translate", "flashcards", "quiz", "brainstorm",
] as const;
export type TransformAction = (typeof TRANSFORM_ACTIONS)[number];
