import { z } from "zod";
import { TRANSFORM_ACTIONS } from "@/lib/ai/schemas";

const id = z.string().min(1).max(80);
const workspaceId = z.uuid().nullable();
const NoteInput = z.object({ id, title: z.string().max(400), text: z.string().max(200_000) });

export const AnalyzeRequest = z.object({
  workspaceId, note: NoteInput, candidates: z.array(NoteInput).max(20), existingTags: z.array(z.string().max(60)).max(100),
});
export const ChatRequest = z.object({
  workspaceId,
  noteId: id.nullable(),
  question: z.string().trim().min(1).max(4000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(20_000) })).max(12),
  chunks: z.array(z.object({ id: z.string().max(120), noteId: id, noteTitle: z.string().max(400), heading: z.string().max(1000).nullable(), page: z.number().int().nullable(), text: z.string().max(20_000) })).max(20),
  tasks: z.array(z.object({ title: z.string().max(400), status: z.string().max(20), priority: z.string().max(20), dueDate: z.string().max(20).nullable(), assignee: z.string().max(200).nullable(), createdAt: z.string().max(40) })).max(80),
});
export const TransformRequest = z.object({
  action: z.enum(TRANSFORM_ACTIONS), language: z.string().regex(/^[\p{L} ()-]{2,40}$/u), title: z.string().max(400), text: z.string().min(1).max(200_000),
});
export const StudyRequest = z.object({
  workspaceId, notes: z.array(NoteInput).min(1).max(12), flashcards: z.number().int().min(0).max(30), quiz: z.number().int().min(0).max(20),
});
export const MeetingRequest = z.object({ transcript: z.string().min(1).max(300_000) });
export const SearchRequest = z.object({ workspaceId: z.uuid(), query: z.string().trim().min(2).max(500) });
export const IndexRequest = z.object({ noteIds: z.array(z.uuid()).min(1).max(20) });
