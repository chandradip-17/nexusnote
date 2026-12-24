import type { Engine, Note, SourceRef } from "@/types";
import { answerLocally } from "@/lib/ai/local/answer";
import { analyzeLocally, conceptsOf, knownConcepts, workspaceInsights } from "@/lib/ai/local/analyze";
import { structureMeeting } from "@/lib/ai/local/meeting";
import { buildStudySet } from "@/lib/ai/local/study";
import { transformLocally } from "@/lib/ai/local/transform";
import { AnalysisSchema, MeetingSchema, StudySchema, groundAnalysis, type Analysis, type MeetingOutput, type StudyOutput, type TransformAction } from "@/lib/ai/schemas";
import { SAMPLE_ANSWERS } from "@/lib/demo/links";
import { noteSimilarity, searchChunks } from "@/lib/retrieval";
import { noteHash, uid } from "@/lib/utils";
import { applyAnalysis } from "@/stores/actions";
import { getIndex, liveNotes } from "@/stores/selectors";
import { isLiveAI, useUi } from "@/stores/ui";
import { flush, put, useWorkspace } from "@/stores/workspace";

export class AiError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AiError("Couldn't reach the server. Check your connection and try again.", "network");
  }
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
    throw new AiError(detail?.error ?? "The AI service returned an unexpected error.", detail?.code ?? "unknown");
  }
  return response;
}

const cloudId = () => {
  const { meta } = useWorkspace.getState();
  return meta.kind === "cloud" ? meta.id : null;
};
const forAi = (n: Note) => ({ id: n.id, title: n.title, text: n.text });

/** The notes worth comparing against: closest by wording or by shared concepts. */
function candidatesFor(note: Note, limit: number): Note[] {
  const { data } = useWorkspace.getState();
  const index = getIndex(data.notes);
  const known = knownConcepts(data.analyses);
  const mine = new Set(conceptsOf(note, {}, known).map((c) => c.name));
  return liveNotes(data.notes)
    .filter((n) => n.id !== note.id && n.text.trim())
    .map((n) => ({ n, score: noteSimilarity(index, note.id, n.id) + conceptsOf(n, data.analyses, known).filter((c) => mine.has(c.name)).length * 0.08 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.n);
}

export const needsAnalysis = (note: Note) => {
  const analysis = useWorkspace.getState().data.analyses[note.id];
  return note.text.trim().length > 0 && analysis?.contentHash !== noteHash(note);
};

/**
 * Runs Knowledge Fusion on one note. An unchanged note returns its stored analysis,
 * keyed by content hash, unless `force` is set.
 */
export async function fuseNote(noteId: string, options: { force?: boolean; signal?: AbortSignal } = {}): Promise<{ runId: string; engine: Engine; cached: boolean }> {
  const { data } = useWorkspace.getState();
  const note = data.notes[noteId];
  if (!note?.text.trim()) throw new AiError("Write something in this note first. There is nothing to analyze yet.", "empty");
  if (!options.force && !needsAnalysis(note)) {
    const last = Object.values(data.connections).filter((c) => c.sourceNoteId === noteId && c.runId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { runId: last?.runId ?? "", engine: data.analyses[noteId]!.engine, cached: true };
  }

  const runId = uid();
  let analysis: Analysis;
  let engine: Engine = "simulated";
  if (isLiveAI()) {
    const candidates = candidatesFor(note, 12);
    const workspaceId = cloudId();
    // In a cloud workspace the server reads notes itself, so it has to see the latest text.
    if (workspaceId) await flush();
    const response = await post("/api/ai/analyze", {
      workspaceId, note: forAi(note), candidates: candidates.map(forAi),
      existingTags: [...new Set(Object.values(data.notes).flatMap((n) => n.tags))].slice(0, 60),
    }, options.signal);
    const parsed = AnalysisSchema.safeParse(await response.json());
    if (!parsed.success) throw new AiError("The AI returned an analysis in an unexpected shape. Nothing was changed.", "invalid_output");
    analysis = groundAnalysis(parsed.data, note, candidates);
    engine = "claude";
  } else {
    analysis = analyzeLocally(note, { notes: Object.values(data.notes), analyses: data.analyses, index: getIndex(data.notes) });
  }

  options.signal?.throwIfAborted();
  if (!useWorkspace.getState().data.notes[noteId]) throw new AiError("This note was deleted while it was being analyzed.", "gone");
  // Keyed to the text that was analysed: edits made meanwhile leave the note marked as changed.
  applyAnalysis(note, analysis, engine, runId);
  return { runId, engine, cached: false };
}

/** Workspace-wide run: analyses changed notes, then looks for unlinked common ground. */
export async function fuseWorkspace(options: { signal?: AbortSignal; onProgress?: (done: number, total: number, title: string) => void } = {}) {
  const pending = liveNotes(useWorkspace.getState().data.notes).filter(needsAnalysis);
  for (const [i, note] of pending.entries()) {
    options.signal?.throwIfAborted();
    options.onProgress?.(i, pending.length, note.title || "Untitled");
    await fuseNote(note.id, { signal: options.signal });
  }
  const { data } = useWorkspace.getState();
  const existing = new Set(Object.values(data.insights).map((i) => i.text));
  const found = workspaceInsights(Object.values(data.notes), data.analyses, Object.values(data.connections)).filter((i) => !existing.has(i.text));
  const now = new Date().toISOString();
  if (found.length) put("insights", ...found.map((i) => ({ ...i, id: uid(), engine: "simulated" as const, dismissed: false, createdAt: now, updatedAt: now })));
  return { analyzed: pending.length, insights: found.length };
}

export type AskEvent = { type: "sources"; sources: SourceRef[]; engine: Engine } | { type: "delta"; text: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Answers a question from the notes, as a stream of text with numbered sources. */
export async function* ask(
  question: string,
  options: { noteId: string | null; history: { role: "user" | "assistant"; text: string }[]; signal?: AbortSignal },
): AsyncGenerator<AskEvent> {
  const { data, meta } = useWorkspace.getState();
  const index = getIndex(data.notes);

  if (!isLiveAI()) {
    const answer = answerLocally({
      question, notes: liveNotes(data.notes), index, tasks: Object.values(data.tasks), connections: Object.values(data.connections),
      noteId: options.noteId, samples: meta.kind === "demo" ? SAMPLE_ANSWERS : undefined,
    });
    yield { type: "sources", sources: answer.sources, engine: "simulated" };
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const words = answer.text.split(/(?<=\s)/);
    for (let i = 0; i < words.length; i += 3) {
      options.signal?.throwIfAborted();
      yield { type: "delta", text: words.slice(i, i + 3).join("") };
      if (!instant) await wait(14);
    }
    return;
  }

  const workspaceId = cloudId();
  if (workspaceId) await flush();
  const hits = searchChunks(index, question, { limit: 12, noteId: options.noteId ?? undefined }).map((h) => h.chunk);
  const response = await post("/api/ai/chat", {
    workspaceId, question, noteId: options.noteId, history: options.history.slice(-8),
    chunks: hits.map(({ id, noteId, noteTitle, heading, page, text }) => ({ id, noteId, noteTitle, heading, page, text })),
    tasks: Object.values(data.tasks).filter((t) => t.status !== "dismissed" && (!options.noteId || t.sourceNoteId === options.noteId)).slice(0, 60)
      .map(({ title, status, priority, dueDate, assignee, createdAt }) => ({ title, status, priority, dueDate, assignee, createdAt })),
  }, options.signal);

  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += value ?? "";
    const lines = buffer.split("\n");
    buffer = done ? "" : lines.pop()!;
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as AskEvent | { type: "error"; error: string; code: string };
      if (event.type === "error") throw new AiError(event.error, event.code);
      yield event;
    }
    if (done) return;
  }
}

export async function transform(action: TransformAction, input: { title: string; text: string }, language: string, signal?: AbortSignal): Promise<{ markdown: string; engine: Engine }> {
  if (!input.text.trim()) throw new AiError("There is no text to work with yet.", "empty");
  if (!isLiveAI()) return { markdown: transformLocally(action, input), engine: "simulated" };
  const response = await post("/api/ai/transform", { action, language, ...input }, signal);
  return { markdown: ((await response.json()) as { markdown: string }).markdown, engine: "claude" };
}

export async function generateStudySet(notes: Note[], counts: { flashcards: number; quiz: number }, signal?: AbortSignal): Promise<{ output: StudyOutput; engine: Engine }> {
  if (!isLiveAI()) return { output: buildStudySet(notes, useWorkspace.getState().data.analyses, counts), engine: "simulated" };
  const workspaceId = cloudId();
  if (workspaceId) await flush();
  const response = await post("/api/ai/study", { workspaceId, notes: notes.map(forAi), ...counts }, signal);
  const parsed = StudySchema.safeParse(await response.json());
  if (!parsed.success) throw new AiError("The AI returned a study set in an unexpected shape. Nothing was saved.", "invalid_output");
  return { output: parsed.data, engine: "claude" };
}

export async function processMeeting(transcript: string, signal?: AbortSignal): Promise<{ output: MeetingOutput; engine: Engine }> {
  if (!transcript.trim()) throw new AiError("Paste or record a transcript first.", "empty");
  if (!isLiveAI()) {
    const tags = Object.values(useWorkspace.getState().data.notes).flatMap((n) => n.tags);
    return { output: structureMeeting(transcript, { existingTags: tags }), engine: "simulated" };
  }
  const response = await post("/api/ai/meeting", { transcript }, signal);
  const parsed = MeetingSchema.safeParse(await response.json());
  if (!parsed.success) throw new AiError("The AI returned meeting notes in an unexpected shape. Nothing was saved.", "invalid_output");
  return { output: parsed.data, engine: "claude" };
}

export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<string> {
  if (!useUi.getState().server.transcription) throw new AiError("Transcription isn't configured on this deployment.", "not_configured");
  const form = new FormData();
  form.append("audio", audio, "recording.webm");
  const response = await fetch("/api/transcribe", { method: "POST", body: form, signal });
  const result = (await response.json().catch(() => null)) as { text?: string; error?: string } | null;
  if (!response.ok || !result?.text) throw new AiError(result?.error ?? "The recording couldn't be transcribed.", "transcription");
  return result.text;
}

/** Meaning-based note ids from pgvector. Empty when the deployment has no embeddings. */
export async function semanticSearch(query: string, signal?: AbortSignal): Promise<string[]> {
  const workspaceId = cloudId();
  if (!workspaceId || !useUi.getState().server.embeddings) return [];
  const response = await post("/api/search", { workspaceId, query }, signal);
  return ((await response.json()) as { noteIds: string[] }).noteIds;
}
