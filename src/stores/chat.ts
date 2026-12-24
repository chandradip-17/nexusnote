import { create } from "zustand";
import type { ChatMessage, ChatSession, Engine, SourceRef } from "@/types";
import { ask, AiError } from "@/lib/ai/client";
import { errorMessage, nowIso, truncate, uid } from "@/lib/utils";
import { drop, patch, put, useWorkspace } from "./workspace";

interface Stream {
  sessionId: string;
  text: string;
  sources: SourceRef[];
  engine: Engine | null;
}
interface ChatState {
  stream: Stream | null;
  /** Session shown in the right panel, per context ("workspace" or a note id). */
  panelSessions: Record<string, string>;
}
export const useChat = create<ChatState>(() => ({ stream: null, panelSessions: {} }));
let controller: AbortController | null = null;

export const stopAnswer = () => controller?.abort();

export const messagesOf = (messages: Record<string, ChatMessage>, sessionId: string | null) =>
  Object.values(messages).filter((m) => m.sessionId === sessionId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

const message = (sessionId: string, role: ChatMessage["role"], text: string, extra: Partial<ChatMessage> = {}): ChatMessage => {
  const now = nowIso();
  return { id: uid(), sessionId, role, text, sources: [], engine: null, error: null, createdAt: now, updatedAt: now, ...extra };
};

/** Asks a question, creating the session if needed. Returns the session id at once; the answer streams. */
export function sendMessage(question: string, options: { sessionId: string | null; noteId: string | null }): string {
  const text = question.trim();
  const { data } = useWorkspace.getState();
  let session: ChatSession | undefined = options.sessionId ? data.chatSessions[options.sessionId] : undefined;
  if (!session) {
    const now = nowIso();
    session = { id: uid(), title: truncate(text, 60), mode: options.noteId ? "note" : "workspace", noteId: options.noteId, createdAt: now, updatedAt: now };
    put("chatSessions", session);
  }
  const history = messagesOf(data.chatMessages, session.id).filter((m) => !m.error && m.text).map(({ role, text: t }) => ({ role, text: t }));
  put("chatMessages", message(session.id, "user", text));
  patch("chatSessions", session.id, {});
  void answer(session, text, history);
  return session.id;
}

async function answer(session: ChatSession, question: string, history: { role: "user" | "assistant"; text: string }[]) {
  controller?.abort();
  const own = (controller = new AbortController());
  const stream: Stream = { sessionId: session.id, text: "", sources: [], engine: null };
  useChat.setState({ stream: { ...stream } });
  let error: string | null = null;
  try {
    for await (const event of ask(question, { noteId: session.mode === "note" ? session.noteId : null, history, signal: own.signal })) {
      if (event.type === "delta") stream.text += event.text;
      else Object.assign(stream, { sources: event.sources, engine: event.engine });
      if (controller === own) useChat.setState({ stream: { ...stream } });
    }
    if (!stream.text.trim()) error = "The assistant returned an empty answer. Try rephrasing the question.";
  } catch (e) {
    error = own.signal.aborted ? "Stopped before the answer was complete." : e instanceof AiError ? e.message : errorMessage(e);
  }
  if (useWorkspace.getState().data.chatSessions[session.id]) {
    put("chatMessages", message(session.id, "assistant", stream.text.trim(), { sources: stream.sources, engine: stream.engine, error }));
  }
  if (controller === own) {
    controller = null;
    useChat.setState({ stream: null });
  }
}

/** Replaces a failed answer by asking the same question again. */
export function retryAnswer(failed: ChatMessage) {
  const { data } = useWorkspace.getState();
  const session = data.chatSessions[failed.sessionId];
  const before = messagesOf(data.chatMessages, failed.sessionId).filter((m) => m.createdAt <= failed.createdAt && m.id !== failed.id);
  const question = before.at(-1);
  if (!session || question?.role !== "user") return;
  drop("chatMessages", [failed.id]);
  void answer(session, question.text, before.slice(0, -1).filter((m) => !m.error && m.text).map(({ role, text }) => ({ role, text })));
}
