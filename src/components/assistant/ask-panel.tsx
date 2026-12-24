"use client";
import { SquarePen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Note } from "@/types";
import { useChat } from "@/stores/chat";
import { useWorkspace } from "@/stores/workspace";
import { Button } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Conversation } from "./conversation";

export function AskPanel({ note }: { note: Note | null }) {
  const [scope, setScope] = useState<"note" | "workspace">(note ? "note" : "workspace");
  const noteId = scope === "note" && note ? note.id : null;
  const key = noteId ?? "workspace";
  const stored = useChat((s) => s.panelSessions[key]);
  const exists = useWorkspace((s) => Boolean(stored && s.data.chatSessions[stored]));
  const sessionId = exists && stored ? stored : null;
  const setSession = (id: string) => useChat.setState((s) => ({ panelSessions: { ...s.panelSessions, [key]: id } }));
  return (
    <>
      <div className="flex items-center gap-2 px-4 pt-3">
        {note ? <Segmented label="Where to look for answers" value={scope} onChange={setScope} items={[{ value: "note", label: "This note" }, { value: "workspace", label: "Entire workspace" }]} /> : <p className="text-sm text-muted">Answers use every note in this workspace.</p>}
        {sessionId && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSession("")}><SquarePen />New</Button>}
      </div>
      <Conversation key={key} sessionId={sessionId} noteId={noteId} onSession={setSession} placeholder={noteId ? "Ask about this note" : "Ask your notes"}
        empty={<p className="text-muted">{noteId ? "Ask about this note. Answers quote it, and say so when it doesn't cover something." : "Ask a question and get an answer with sources from your notes."}</p>} />
      {sessionId && <Link href={`/assistant?chat=${sessionId}`} className="px-4 pb-3 text-xs text-faint hover:text-text">Open this conversation in full view</Link>}
    </>
  );
}
