"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import type { Priority, Task, TaskStatus } from "@/types";
import { createTask, deleteTask, updateTask } from "@/stores/actions";
import { useLiveNotes } from "@/stores/selectors";
import { NotePicker } from "../notes/note-picker";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Select } from "../ui/menu";

export const STATUS_LABEL: Record<"todo" | "in_progress" | "done", string> = { todo: "To do", in_progress: "In progress", done: "Done" };
export const PRIORITY_LABEL: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };
const options = <T extends string>(labels: Record<T, string>) => (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));

export function TaskDialog({ task, status = "todo", onClose }: { task: Task | null; status?: TaskStatus; onClose: () => void }) {
  const notes = useLiveNotes();
  const [form, setForm] = useState({ title: task?.title ?? "", status: task?.status ?? status, priority: task?.priority ?? ("medium" as Priority), dueDate: task?.dueDate ?? "", assignee: task?.assignee ?? "", sourceNoteId: task?.sourceNoteId ?? null });
  const set = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });
  const submit = () => {
    if (!form.title.trim()) return;
    const values = { ...form, title: form.title.trim(), dueDate: form.dueDate || null, assignee: form.assignee.trim() || null };
    if (task) updateTask(task.id, values);
    else createTask(values);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title={task ? "Edit task" : "New task"}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div><label htmlFor="t-title" className="text-sm font-medium">Task</label><input id="t-title" autoFocus maxLength={240} value={form.title} onChange={(e) => set({ title: e.target.value })} className="field mt-1.5" placeholder="What needs doing?" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="t-status" className="text-sm font-medium">Status</label><Select id="t-status" label="Status" value={form.status} onChange={(v) => set({ status: v as TaskStatus })} options={options(STATUS_LABEL)} className="mt-1.5 h-9 w-full" /></div>
          <div><label htmlFor="t-priority" className="text-sm font-medium">Priority</label><Select id="t-priority" label="Priority" value={form.priority} onChange={(v) => set({ priority: v as Priority })} options={options(PRIORITY_LABEL)} className="mt-1.5 h-9 w-full" /></div>
          <div><label htmlFor="t-due" className="text-sm font-medium">Due date (optional)</label><input id="t-due" type="date" value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} className="field mt-1.5 h-9" /></div>
          <div><label htmlFor="t-who" className="text-sm font-medium">Assignee (optional)</label><input id="t-who" maxLength={80} value={form.assignee} onChange={(e) => set({ assignee: e.target.value })} className="field mt-1.5 h-9" /></div>
        </div>
        <div><span className="text-sm font-medium">Source note (optional)</span><div className="mt-1.5"><NotePicker label="Source note" value={form.sourceNoteId} onChange={(sourceNoteId) => set({ sourceNoteId })} notes={notes} allowNone="No source note" /></div></div>
        {task?.evidence && <blockquote className="border-l-2 border-cyan/50 pl-3 text-sm text-muted">{task.evidence}</blockquote>}
        <div className="flex items-center gap-2">
          {task && <Button variant="danger" onClick={() => { deleteTask(task.id); onClose(); }}><Trash2 />Delete</Button>}
          <Button type="submit" variant="primary" className="ml-auto" disabled={!form.title.trim()}>{task ? "Save changes" : "Add task"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
