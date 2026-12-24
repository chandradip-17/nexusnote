"use client";
import { CircleCheck, Waypoints } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useData, useNoteConnections } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { SuggestedTask } from "../tasks/suggested-task";
import { Empty } from "../ui/bits";
import { Button } from "../ui/button";
import { ConnectionItem } from "./connection-item";

/** Everything the AI proposed that still needs a decision. */
export function ReviewPanel() {
  const { tasks, analyses, notes } = useData();
  const connections = useNoteConnections().filter((c) => c.status === "suggested");
  const suggested = useMemo(() => Object.values(tasks).filter((t) => t.status === "suggested" && !(t.sourceNoteId && notes[t.sourceNoteId]?.deletedAt)), [tasks, notes]);
  const questions = useMemo(
    () => Object.values(analyses).filter((a) => notes[a.noteId] && !notes[a.noteId]!.deletedAt && !notes[a.noteId]!.archivedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).flatMap((a) => a.openQuestions.map((q) => ({ q, note: notes[a.noteId]! }))).slice(0, 5),
    [analyses, notes],
  );
  if (!connections.length && !suggested.length && !questions.length) {
    return (
      <Empty icon={CircleCheck} title="Nothing to review" body="Run Knowledge Fusion to look for new connections and tasks in your notes.">
        <Button variant="ai" onClick={() => setUi({ fusion: "workspace" })}><Waypoints />Run Knowledge Fusion</Button>
      </Empty>
    );
  }
  return (
    <div className="space-y-6 p-4">
      <p className="text-sm text-muted">The AI found these in your notes. They stay suggestions until you accept them.</p>
      {connections.length > 0 && (
        <section aria-labelledby="rv-links"><h2 id="rv-links" className="font-semibold">Connections to review</h2>{connections.slice(0, 6).map((c) => <ConnectionItem key={c.id} connection={c} />)}</section>
      )}
      {suggested.length > 0 && (
        <section aria-labelledby="rv-tasks">
          <h2 id="rv-tasks" className="font-semibold">Tasks to review</h2>
          {suggested.slice(0, 5).map((t) => <SuggestedTask key={t.id} task={t} showSource />)}
          {suggested.length > 5 && <Link href="/tasks" className="mt-2 inline-block text-sm text-violet-text hover:underline">See all {suggested.length}</Link>}
        </section>
      )}
      {questions.length > 0 && (
        <section aria-labelledby="rv-questions">
          <h2 id="rv-questions" className="font-semibold">Still unanswered</h2>
          <ul className="mt-1.5 space-y-2.5">
            {questions.map(({ q, note }) => <li key={note.id + q}><p>{q}</p><Link href={`/notes/${note.id}`} className="text-xs text-faint hover:text-text">{note.title || "Untitled"}</Link></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
