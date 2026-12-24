"use client";
import { MessageSquareText, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { cn, timeAgo } from "@/lib/utils";
import { deleteChat } from "@/stores/actions";
import { messagesOf } from "@/stores/chat";
import { useData, useLiveNotes } from "@/stores/selectors";
import { NotePicker } from "../notes/note-picker";
import { revealSource } from "../rich-text";
import { Page } from "../shell/page";
import { Button, IconButton } from "../ui/button";
import { Confirm } from "../ui/dialog";
import { Segmented } from "../ui/controls";
import { Conversation } from "./conversation";

export function AssistantView() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useData();
  const notes = useLiveNotes();
  const chat = params.get("chat");
  const session = chat ? data.chatSessions[chat] : undefined;
  const [mode, setMode] = useState<"workspace" | "note">("workspace");
  const [picked, setPicked] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const noteId = session ? (session.mode === "note" ? session.noteId : null) : mode === "note" ? picked : null;
  const scopeNote = noteId ? data.notes[noteId] : undefined;
  const sessions = useMemo(() => Object.values(data.chatSessions).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [data.chatSessions]);
  const cited = useMemo(() => {
    const last = messagesOf(data.chatMessages, session?.id ?? null).filter((m) => m.role === "assistant" && m.text).at(-1);
    return last?.sources.filter((s) => last.text.includes(`[${s.n}]`)) ?? [];
  }, [data.chatMessages, session?.id]);
  const select = (id: string) => router.replace(`/assistant?chat=${id}`, { scroll: false });
  const blocked = !session && mode === "note" && !picked;

  return (
    <Page fill crumbs={[{ label: "AI assistant", href: "/assistant" }, ...(session ? [{ label: session.title }] : [])]} actions={<Button size="sm" onClick={() => router.push("/assistant")}><Plus />New chat</Button>}>
      <div className="flex min-h-0 flex-1">
        <section aria-label="Conversations" className="hidden w-56 shrink-0 overflow-y-auto border-r border-line p-2 md:block">
          {sessions.length === 0 && <p className="p-2 text-sm text-faint">Your conversations will be listed here.</p>}
          {sessions.map((s) => (
            <div key={s.id} className={cn("group relative rounded-lg transition-colors hover:bg-hover", s.id === session?.id && "bg-hover")}>
              <Link href={`/assistant?chat=${s.id}`} aria-current={s.id === session?.id ? "page" : undefined} className="block rounded-lg py-2 pr-9 pl-2.5"><span className="block truncate text-sm">{s.title}</span><span className="block text-xs text-faint">{timeAgo(s.updatedAt)}</span></Link>
              <IconButton label={`Delete conversation: ${s.title}`} className="absolute top-2 right-1 size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" onClick={() => setRemoving(s.id)}><Trash2 /></IconButton>
            </div>
          ))}
        </section>
        <section aria-label="Conversation" className="flex min-w-0 flex-1 flex-col">
          {session ? scopeNote && <p className="border-b border-line px-4 py-2 text-sm text-muted">Answering only from <Link className="font-medium text-text hover:underline" href={`/notes/${scopeNote.id}`}>{scopeNote.title || "Untitled"}</Link></p> : (
            <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 px-4 pt-6">
              <Segmented label="Where to look for answers" value={mode} onChange={setMode} items={[{ value: "workspace", label: "Ask entire workspace" }, { value: "note", label: "Ask one note" }]} />
              {mode === "note" && <div className="w-64"><NotePicker label="Note to ask" value={picked} onChange={setPicked} notes={notes} /></div>}
            </div>
          )}
          {blocked ? <p className="mx-auto w-full max-w-3xl px-4 py-8 text-muted">Choose a note to ask about.</p> : (
            <Conversation key={session?.id ?? noteId ?? "new"} sessionId={session?.id ?? null} noteId={noteId} onSession={select} className="mx-auto w-full max-w-3xl" autoFocus placeholder="Ask a question about your notes"
              empty={<div className="pt-6"><MessageSquareText className="size-7 text-faint" strokeWidth={1.5} aria-hidden /><h1 className="mt-3 text-2xl font-semibold">Ask your notes</h1><p className="mt-1 max-w-lg text-muted">Every claim links to the passage it came from. If your notes don&apos;t cover something, the assistant says so.</p></div>} />
          )}
        </section>
        <aside aria-label="Sources" className="hidden w-72 shrink-0 overflow-y-auto border-l border-line bg-surface p-4 min-[1180px]:block">
          <h2 className="font-semibold">Sources in this answer</h2>
          {cited.length === 0 && <p className="mt-1 text-sm text-muted">Passages used in the latest answer appear here.</p>}
          <ol className="mt-2">
            {cited.map((s) => (
              <li key={s.n} className="border-b border-line last:border-0">
                <Link href={`/notes/${s.noteId}`} onClick={() => revealSource(s)} className="flex gap-2.5 rounded py-3 transition-colors hover:bg-hover">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-cyan-soft text-xs font-semibold text-cyan-text">{s.n}</span>
                  <span className="min-w-0"><span className="block font-medium">{s.noteTitle}</span>{s.page && <span className="block text-xs text-faint">Page {s.page}</span>}<span className="mt-0.5 line-clamp-4 text-sm text-muted">{s.quote}</span></span>
                </Link>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <Confirm open={removing !== null} onOpenChange={(v) => !v && setRemoving(null)} title="Delete this conversation?" body="Its questions and answers are removed for good. Your notes aren't affected." action="Delete conversation"
        onConfirm={() => { if (removing) deleteChat(removing); if (removing === session?.id) router.replace("/assistant"); }} />
    </Page>
  );
}
