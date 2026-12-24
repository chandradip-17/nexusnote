"use client";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import type { Task } from "@/types";
import { formatDue } from "@/lib/utils";
import { acceptTask, dismissTask, updateTask } from "@/stores/actions";
import { useNotes } from "@/stores/selectors";
import { revealSource } from "../rich-text";
import { IconButton } from "../ui/button";

/** An AI-found task. It joins the task list only when accepted. */
export function SuggestedTask({ task, showSource }: { task: Task; showSource?: boolean }) {
  const note = useNotes()[task.sourceNoteId ?? ""];
  const detail = [task.assignee && `Owner ${task.assignee}`, task.dueDate && `Due ${formatDue(task.dueDate).toLowerCase()}`].filter(Boolean).join(", ");
  return (
    <div className="flex items-start gap-1.5 border-b border-line py-2.5 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{task.title}</p>
        {detail && <p className="text-sm text-muted">{detail}</p>}
        {showSource && note && (
          <Link href={`/notes/${note.id}`} onClick={() => task.evidence && revealSource({ noteId: note.id, quote: task.evidence })} className="mt-0.5 block truncate text-xs text-faint hover:text-text">From {note.title || "Untitled"}</Link>
        )}
      </div>
      <IconButton label={`Accept task: ${task.title}`} className="text-cyan-text hover:text-cyan-text" onClick={() => { acceptTask(task.id); toast("Added to your tasks", { action: { label: "Undo", onClick: () => updateTask(task.id, { status: "suggested" }) } }); }}><Check /></IconButton>
      <IconButton label={`Dismiss task: ${task.title}`} onClick={() => { dismissTask(task.id); toast("Suggestion dismissed", { action: { label: "Undo", onClick: () => updateTask(task.id, { status: "suggested" }) } }); }}><X /></IconButton>
    </div>
  );
}
