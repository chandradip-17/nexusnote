"use client";
import { ArrowUp, CircleStop, Copy, RefreshCw, SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { ChatMessage, Engine, SourceRef } from "@/types";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { cn, truncate } from "@/lib/utils";
import { createNote, resolveTitle } from "@/stores/actions";
import { messagesOf, retryAnswer, sendMessage, stopAnswer, useChat } from "@/stores/chat";
import { useLiveNotes } from "@/stores/selectors";
import { useWorkspace } from "@/stores/workspace";
import { RichText } from "../rich-text";
import { EngineLabel, Notice } from "../ui/bits";
import { Button, IconButton } from "../ui/button";

const stripCitations = (text: string) => text.replace(/\s*\[\d{1,2}\]/g, "");

function Answer({ text, sources, engine, streaming, children }: { text: string; sources: SourceRef[]; engine: Engine | null; streaming?: boolean; children?: ReactNode }) {
  const used = useMemo(() => sources.filter((s) => text.includes(`[${s.n}]`)), [sources, text]);
  const noteCount = new Set(used.map((s) => s.noteId)).size;
  return (
    <div>
      {text ? <RichText markdown={text} sources={used} /> : streaming ? <p role="status" className="text-muted animate-breathe">Reading your notes…</p> : null}
      {!streaming && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-faint">
          {engine && <EngineLabel engine={engine} />}
          {text && <span>{used.length ? `Based on ${noteCount} ${noteCount === 1 ? "note" : "notes"}` : "No sources cited"}</span>}
          {children}
        </div>
      )}
    </div>
  );
}

/** Starter questions built from what is actually in the workspace. */
export function useStarters(noteId: string | null): string[] {
  const { data, meta } = useWorkspace();
  const notes = useLiveNotes();
  return useMemo(() => {
    if (noteId) {
      const concept = data.analyses[noteId]?.concepts[0]?.name;
      return ["Summarize the main points", ...(concept ? [`What does this note say about ${concept.toLowerCase()}?`] : []), "What tasks come from this note?"];
    }
    if (meta.kind === "demo") return ["How does our technical architecture support the business strategy?", "Which notes discuss vector databases?", "What tasks are due this week?", "Compare my startup notes"];
    const counts = new Map<string, number>();
    for (const n of notes) for (const c of data.analyses[n.id]?.concepts ?? []) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => `Which notes discuss ${c.toLowerCase()}?`);
    return notes.length ? [...top, "What tasks are due this week?", ...(notes[0]?.title ? [`What are the main points of ${truncate(notes[0].title, 40)}?`] : [])] : [];
  }, [data.analyses, meta.kind, noteId, notes]);
}

export function Composer({ onSend, busy, placeholder, autoFocus }: { onSend: (text: string) => void; busy: boolean; placeholder: string; autoFocus?: boolean }) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim() || busy) return;
    onSend(text);
    setText("");
  };
  return (
    <form className="relative" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea
        value={text} autoFocus={autoFocus} rows={1} maxLength={2000} aria-label="Your question" placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        className="field field-sizing-content max-h-40 min-h-11 resize-none rounded-xl py-2.5 pr-12"
      />
      {busy
        ? <IconButton label="Stop answering" side="top" className="absolute right-1.5 bottom-1.5" onClick={stopAnswer}><CircleStop /></IconButton>
        : <Button type="submit" variant="primary" size="icon" aria-label="Send question" disabled={!text.trim()} className="absolute right-1.5 bottom-1.5"><ArrowUp /></Button>}
    </form>
  );
}

export function Conversation({ sessionId, noteId, onSession, empty, className, placeholder, autoFocus }: { sessionId: string | null; noteId: string | null; onSession: (id: string) => void; empty: ReactNode; className?: string; placeholder: string; autoFocus?: boolean }) {
  const router = useRouter();
  const all = useWorkspace((s) => s.data.chatMessages);
  const messages = useMemo(() => messagesOf(all, sessionId), [all, sessionId]);
  const stream = useChat((s) => (s.stream && s.stream.sessionId === sessionId ? s.stream : null));
  const starters = useStarters(noteId);
  const end = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ask = (text: string) => onSession(sendMessage(text, { sessionId, noteId }));

  useEffect(() => {
    // Follow the answer unless the reader has scrolled up.
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) end.current?.scrollIntoView({ block: "end" });
  }, [stream?.text, messages.length]);

  const save = (m: ChatMessage) => {
    const index = messages.indexOf(m);
    const question = messages[index - 1]?.text ?? "Assistant answer";
    const cited = m.sources.filter((s) => m.text.includes(`[${s.n}]`));
    const sources = cited.length ? `\n\n## Sources\n${[...new Set(cited.map((s) => `- [[${s.noteTitle}]]`))].join("\n")}` : "";
    const note = createNote({ title: truncate(question, 80), content: markdownToDoc(stripCitations(m.text) + sources, resolveTitle), source: "ai" });
    toast("Saved as a note", { action: { label: "Open", onClick: () => router.push(`/notes/${note.id}`) } });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn("space-y-5 p-4", className)} aria-live="polite" aria-busy={Boolean(stream)}>
          {!messages.length && !stream && (
            <div>
              {empty}
              <div className="mt-4 space-y-1.5">
                {starters.map((s) => <button key={s} type="button" onClick={() => ask(s)} className="block w-full rounded-lg border border-line px-3 py-2.5 text-left text-muted transition-colors hover:border-line-strong hover:bg-hover hover:text-text">{s}</button>)}
              </div>
            </div>
          )}
          {messages.map((m) => m.role === "user" ? (
            <p key={m.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-violet-soft px-3.5 py-2 whitespace-pre-wrap">{m.text}</p>
          ) : (
            <div key={m.id}>
              <Answer text={m.text} sources={m.sources} engine={m.engine}>
                {m.text && <>
                  <IconButton label="Copy answer" className="size-7" onClick={() => void navigator.clipboard.writeText(stripCitations(m.text)).then(() => toast("Answer copied"), () => toast.error("Your browser blocked the copy"))}><Copy /></IconButton>
                  <IconButton label="Save as note" className="size-7" onClick={() => save(m)}><SquarePen /></IconButton>
                </>}
              </Answer>
              {m.error && <Notice tone="danger" className="mt-2 flex items-center gap-2"><span className="flex-1">{m.error}</span>{m === messages.at(-1) && <Button size="sm" variant="ghost" onClick={() => retryAnswer(m)}><RefreshCw />Retry</Button>}</Notice>}
            </div>
          ))}
          {stream && <Answer text={stream.text} sources={stream.sources} engine={stream.engine} streaming />}
          <div ref={end} />
        </div>
      </div>
      <div className={cn("shrink-0 px-4 pt-1 pb-4", className, "space-y-0 py-3")}>
        <Composer onSend={ask} busy={Boolean(stream)} placeholder={placeholder} autoFocus={autoFocus} />
      </div>
    </div>
  );
}
