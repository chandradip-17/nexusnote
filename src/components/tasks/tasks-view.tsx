"use client";
import { CalendarDays, FileText, Flag, Kanban, ListChecks, Plus, Rows3, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Task, TaskStatus } from "@/types";
import { cn, dayDiff, formatDue, plural } from "@/lib/utils";
import { acceptTask, createTask, updateTask } from "@/stores/actions";
import { useData } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { revealSource } from "../rich-text";
import { Page } from "../shell/page";
import { Chip, Empty } from "../ui/bits";
import { Button } from "../ui/button";
import { Checkbox, Segmented } from "../ui/controls";
import { Select } from "../ui/menu";
import { SuggestedTask } from "./suggested-task";
import { PRIORITY_LABEL, STATUS_LABEL, TaskDialog } from "./task-dialog";

type View = "list" | "board" | "upcoming";
type Column = keyof typeof STATUS_LABEL;
const COLUMNS: Column[] = ["todo", "in_progress", "done"];
const RANK = { high: 0, medium: 1, low: 2 };
const byUrgency = (a: Task, b: Task) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || RANK[a.priority] - RANK[b.priority] || a.createdAt.localeCompare(b.createdAt);

const complete = (task: Task, done: boolean) => {
  updateTask(task.id, { status: done ? "done" : "todo" });
  if (done) toast("Task completed", { action: { label: "Undo", onClick: () => updateTask(task.id, { status: task.status }) } });
};

function Meta({ task }: { task: Task }) {
  const note = useData().notes[task.sourceNoteId ?? ""];
  const late = task.dueDate && task.status !== "done" ? dayDiff(task.dueDate) : 1;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {task.priority === "high" && <Chip tone="warn"><Flag className="size-3" />High</Chip>}
      {task.dueDate && <Chip tone={late < 0 ? "danger" : late === 0 ? "warn" : "plain"}><CalendarDays className="size-3" />{formatDue(task.dueDate)}</Chip>}
      {task.assignee && <Chip><User className="size-3" />{task.assignee}</Chip>}
      {note && !note.deletedAt && <Link href={`/notes/${note.id}`} onClick={() => task.evidence && revealSource({ noteId: note.id, quote: task.evidence })} className="relative z-10 inline-flex min-w-0 items-center gap-1 rounded text-xs text-faint hover:text-text"><FileText className="size-3 shrink-0" aria-hidden /><span className="truncate">{note.title || "Untitled"}</span></Link>}
    </div>
  );
}

function TaskRow({ task, onEdit }: { task: Task; onEdit: (t: Task) => void }) {
  const done = task.status === "done";
  return (
    <li className="group relative flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-hover">
      <Checkbox className="relative z-10 mt-0.5" label={done ? `Reopen ${task.title}` : `Complete ${task.title}`} checked={done} onChange={(v) => complete(task, v)} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={() => onEdit(task)} className={cn("min-w-0 text-left font-medium after:absolute after:inset-0 after:rounded-lg", done && "text-faint line-through")}>{task.title}</button>
        <div className="sm:ml-auto"><Meta task={task} /></div>
      </div>
    </li>
  );
}

const Section = ({ title, count, children }: { title: string; count: number; children: ReactNode }) => (
  <section className="mt-6"><h2 className="mb-1 px-2 font-semibold">{title} <span className="ml-1 text-sm font-normal text-faint tabular-nums">{count}</span></h2><ul className="divide-y divide-line">{children}</ul></section>
);

function Board({ tasks, onEdit, onAdd }: { tasks: Task[]; onEdit: (t: Task) => void; onAdd: (s: TaskStatus) => void }) {
  const [over, setOver] = useState<Column | null>(null);
  return (
    <div className="mt-5 grid gap-3 md:grid-cols-3">
      {COLUMNS.map((column) => {
        const inside = tasks.filter((t) => t.status === column);
        return (
          <section key={column} aria-label={STATUS_LABEL[column]} data-testid={`column-${column}`} className={cn("rounded-xl border border-transparent bg-hover p-2 transition-colors", over === column && "border-violet bg-violet-soft")}
            onDragOver={(e) => { e.preventDefault(); setOver(column); }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as globalThis.Node | null) && setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/task"); if (id && tasks.find((t) => t.id === id)?.status !== column) updateTask(id, { status: column }); }}>
            <h2 className="flex items-center gap-2 px-2 pt-1 pb-2 font-semibold">{STATUS_LABEL[column]}<span className="text-sm font-normal text-faint tabular-nums">{inside.length}</span><Button size="icon" variant="ghost" className="ml-auto size-7" aria-label={`Add task to ${STATUS_LABEL[column]}`} onClick={() => onAdd(column)}><Plus /></Button></h2>
            <ul className="min-h-16 space-y-2">
              {inside.map((t) => (
                <li key={t.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/task", t.id); e.dataTransfer.effectAllowed = "move"; }} className="relative cursor-grab rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-strong active:cursor-grabbing">
                  <button type="button" onClick={() => onEdit(t)} className={cn("mb-2 block w-full text-left font-medium after:absolute after:inset-0 after:rounded-lg", column === "done" && "text-faint")}>{t.title}</button>
                  <Meta task={t} />
                  <div className="relative z-10 mt-2 w-fit"><Select label={`Move ${t.title}`} value={t.status} onChange={(v) => updateTask(t.id, { status: v as TaskStatus })} options={COLUMNS.map((c) => ({ value: c, label: STATUS_LABEL[c] }))} className="h-7 text-xs text-muted" /></div>
                </li>
              ))}
              {!inside.length && <li className="px-2 py-4 text-sm text-faint">{column === "done" ? "Finished tasks land here." : "Drag a task here, or add one."}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function TasksView() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useData();
  const view = (params.get("view") ?? "list") as View;
  const priority = params.get("priority") ?? "";
  const assignee = params.get("assignee") ?? "";
  const noteId = params.get("note") ?? "";
  const [editing, setEditing] = useState<{ task: Task | null; status: TaskStatus } | null>(null);
  const [draft, setDraft] = useState("");
  const setParam = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    router.replace(`/tasks${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const { tasks, suggested, people, sources, total } = useMemo(() => {
    const all = Object.values(data.tasks).filter((t) => t.status !== "dismissed" && t.status !== "suggested");
    return {
      total: all.length,
      tasks: all.filter((t) => (!priority || t.priority === priority) && (!assignee || t.assignee === assignee) && (!noteId || t.sourceNoteId === noteId)).sort(byUrgency),
      suggested: Object.values(data.tasks).filter((t) => t.status === "suggested" && !data.notes[t.sourceNoteId ?? ""]?.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      people: [...new Set(all.flatMap((t) => t.assignee ?? []))].sort(),
      sources: [...new Set(all.flatMap((t) => t.sourceNoteId ?? []))].filter((id) => data.notes[id]),
    };
  }, [data.tasks, data.notes, priority, assignee, noteId]);
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const filtered = Boolean(priority || assignee || noteId);
  const edit = (task: Task) => setEditing({ task, status: task.status });
  const rows = (list: Task[]) => list.map((t) => <TaskRow key={t.id} task={t} onEdit={edit} />);
  const due = (test: (d: number) => boolean) => open.filter((t) => t.dueDate && test(dayDiff(t.dueDate)));
  const buckets: [string, Task[]][] = [["Overdue", due((d) => d < 0)], ["Today", due((d) => d === 0)], ["Next 7 days", due((d) => d > 0 && d <= 7)], ["Later", due((d) => d > 7)], ["No date", open.filter((t) => !t.dueDate)]];

  return (
    <Page crumbs={[{ label: "Tasks" }]} actions={<Button size="sm" variant="primary" onClick={() => setEditing({ task: null, status: "todo" })}><Plus />New task</Button>}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Tasks</h1>
        <Segmented label="Task view" value={view} onChange={(v) => setParam({ view: v === "list" ? "" : v })} items={[{ value: "list", label: "List", icon: <Rows3 /> }, { value: "board", label: "Board", icon: <Kanban /> }, { value: "upcoming", label: "Upcoming", icon: <CalendarDays /> }]} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Select label="Priority" value={priority} onChange={(v) => setParam({ priority: v })} options={[{ value: "", label: "Any priority" }, ...Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label }))]} />
        {people.length > 0 && <Select label="Assignee" value={assignee} onChange={(v) => setParam({ assignee: v })} options={[{ value: "", label: "Anyone" }, ...people.map((p) => ({ value: p, label: p }))]} />}
        {sources.length > 0 && <Select label="Source note" value={noteId} onChange={(v) => setParam({ note: v })} options={[{ value: "", label: "Any note" }, ...sources.map((id) => ({ value: id, label: data.notes[id]!.title || "Untitled" }))]} className="max-w-52" />}
        {filtered && <Button size="sm" variant="ghost" onClick={() => setParam({ priority: "", assignee: "", note: "" })}><X />Clear filters</Button>}
        <span role="status" className="ml-auto text-sm text-faint">{plural(open.length, "open task")}</span>
      </div>

      {suggested.length > 0 && (
        <section aria-labelledby="suggested" className="mt-5 rounded-xl border border-cyan/30 bg-cyan-soft px-4 pt-3 pb-1">
          <div className="flex items-center gap-3"><h2 id="suggested" className="font-semibold">Suggested from your notes</h2>{suggested.length > 1 && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { suggested.forEach((t) => acceptTask(t.id)); toast(`${plural(suggested.length, "task")} added`, { action: { label: "Undo", onClick: () => suggested.forEach((t) => updateTask(t.id, { status: "suggested" })) } }); }}>Accept all</Button>}</div>
          <div className="grid gap-x-8 md:grid-cols-2">{suggested.map((t) => <SuggestedTask key={t.id} task={t} showSource />)}</div>
        </section>
      )}

      {view !== "board" && (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) createTask({ title: draft }); setDraft(""); }}>
          <label htmlFor="quick-task" className="sr-only">Add a task</label>
          <input id="quick-task" value={draft} maxLength={240} onChange={(e) => setDraft(e.target.value)} placeholder="Add a task and press Enter" className="field" />
        </form>
      )}

      {view === "board" ? <Board tasks={tasks} onEdit={edit} onAdd={(status) => setEditing({ task: null, status })} />
        : !tasks.length ? (filtered ? <Empty icon={ListChecks} title="No tasks match" body="Try a different filter."><Button onClick={() => setParam({ priority: "", assignee: "", note: "" })}>Clear filters</Button></Empty>
          : total === 0 && <Empty icon={ListChecks} title="No tasks yet" body="Add one above, or run Knowledge Fusion to find the ones hiding in your notes."><Button variant="ai" onClick={() => setUi({ fusion: "workspace" })}>Run Knowledge Fusion</Button></Empty>)
          : view === "upcoming" ? buckets.map(([title, list]) => list.length > 0 && <Section key={title} title={title} count={list.length}>{rows(list)}</Section>)
            : <>
              {(["in_progress", "todo"] as const).map((s) => { const list = open.filter((t) => t.status === s); return list.length > 0 && <Section key={s} title={STATUS_LABEL[s]} count={list.length}>{rows(list)}</Section>; })}
              {done.length > 0 && <Section title="Done" count={done.length}>{rows(done.slice(0, 20))}</Section>}
            </>}
      {editing && <TaskDialog task={editing.task} status={editing.status} onClose={() => setEditing(null)} />}
    </Page>
  );
}
