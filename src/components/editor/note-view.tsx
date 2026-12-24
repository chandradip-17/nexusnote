"use client";
import { Archive, ArchiveRestore, Copy, Download, Ellipsis, FileText, Focus, GraduationCap, ListTodo, Printer, Star, Trash2, Waypoints, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Note } from "@/types";
import { docToMarkdown } from "@/lib/content/to-markdown";
import { useKeys } from "@/hooks/use-shortcuts";
import { cn, downloadFile, plural, readingMinutes, slugify, timeAgo, wordCount } from "@/lib/utils";
import { archiveNote, createTask, deleteNoteForever, duplicateNote, markOpened, restoreNote, setNoteCollection, setNoteTags, setNoteTitle, toggleFavorite, trashNote } from "@/stores/actions";
import { allTags } from "@/stores/selectors";
import { useEditorStore } from "@/stores/editor";
import { setUi, useUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { Page } from "../shell/page";
import { Empty, Skeleton } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Confirm } from "../ui/dialog";
import { Menu, MenuItem, MenuSeparator, Select } from "../ui/menu";
import { NoteEditor } from "./note-editor";

function TagField({ note, disabled }: { note: Note; disabled: boolean }) {
  const [text, setText] = useState("");
  const known = allTags(useWorkspace((s) => s.data.notes)).map(([t]) => t).filter((t) => !note.tags.includes(t));
  const add = (raw: string) => {
    if (raw.trim()) setNoteTags(note.id, [...note.tags, ...raw.split(",")]);
    setText("");
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {note.tags.map((t) => (
        <span key={t} className="inline-flex h-7 items-center gap-0.5 rounded-md bg-hover pl-2 text-sm text-muted">{t}
          {!disabled ? <button type="button" aria-label={`Remove tag ${t}`} className="no-print grid h-7 w-6 place-items-center rounded-md hover:text-text" onClick={() => setNoteTags(note.id, note.tags.filter((x) => x !== t))}><X className="size-3" /></button> : <span className="w-2" />}
        </span>
      ))}
      {!disabled && (
        <>
          <input value={text} list="known-tags" aria-label="Add a tag" placeholder="Add tag" className="no-print h-7 w-24 rounded-md bg-transparent px-1.5 text-sm hover:bg-hover"
            onChange={(e) => setText(e.target.value)} onBlur={() => add(text)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === ",") && text.trim()) { e.preventDefault(); add(text); }
              if (e.key === "Backspace" && !text && note.tags.length) setNoteTags(note.id, note.tags.slice(0, -1));
            }} />
          <datalist id="known-tags">{known.map((t) => <option key={t} value={t} />)}</datalist>
        </>
      )}
    </div>
  );
}

const SOURCE: Record<Note["source"], string | null> = { manual: null, text: "Imported text", pdf: "From a PDF", voice: "Voice note", meeting: "Meeting notes", ai: "Written by AI" };

export function NoteView({ id }: { id: string }) {
  const router = useRouter();
  const ready = useWorkspace((s) => s.status === "ready");
  const note = useWorkspace((s) => s.data.notes[id]);
  const collections = useWorkspace((s) => s.data.collections);
  const file = useWorkspace((s) => Object.values(s.data.attachments).find((a) => a.noteId === id));
  const saveState = useWorkspace((s) => s.saveState);
  const focusMode = useUi((s) => s.focusMode);
  const [removing, setRemoving] = useState(false);
  const title = useRef<HTMLTextAreaElement>(null);
  const keys = { focus: useKeys("focus"), fusion: useKeys("fusion") };
  const exists = Boolean(note);
  const heading = note?.title;

  useEffect(() => {
    if (!ready || !exists) return;
    markOpened(id);
    if (!useWorkspace.getState().data.notes[id]?.title) title.current?.focus();
  }, [id, ready, exists]);
  useEffect(() => {
    if (heading !== undefined) document.title = `${heading || "Untitled"} | NexusNote AI`;
  }, [heading]);

  if (!ready) return <div className="mx-auto w-full max-w-[46rem] space-y-4 p-8"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-64" /></div>;
  if (!note) {
    return (
      <Page crumbs={[{ label: "All notes", href: "/notes" }, { label: "Not found" }]}>
        <Empty icon={FileText} title="This note isn't here" body="It may have been deleted, or it belongs to another workspace."><Button variant="primary" onClick={() => router.push("/notes")}>See all notes</Button></Empty>
      </Page>
    );
  }

  const collection = note.collectionId ? collections[note.collectionId] : undefined;
  const words = wordCount(note.text);
  const locked = Boolean(note.deletedAt);
  const exportMarkdown = () => {
    downloadFile(`${slugify(note.title || "untitled")}.md`, docToMarkdown(useEditorStore.getState().editor?.getJSON() as typeof note.content ?? note.content, note.title), "text/markdown;charset=utf-8");
    toast("Markdown file downloaded");
  };
  const source = SOURCE[note.source];

  return (
    <Page fill crumbs={[{ label: "All notes", href: "/notes" }, ...(collection ? [{ label: collection.name, href: `/notes?collection=${collection.id}` }] : []), { label: note.title || "Untitled" }]}
      actions={<>
        <span role="status" className={cn("mr-1 text-xs text-faint max-sm:hidden", saveState === "error" && "text-danger")}>{{ saved: "Saved", pending: "Saving…", error: "Not saved, retrying" }[saveState]}</span>
        {!locked && <Button size="sm" variant="ai" title={keys.fusion} onClick={() => setUi({ fusion: note.id })}><Waypoints /><span className="max-sm:sr-only">Run Fusion</span></Button>}
        <IconButton label={note.favorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={note.favorite} onClick={() => toggleFavorite(note.id)}><Star className={cn(note.favorite && "fill-current text-warn")} /></IconButton>
        <Menu trigger={<Button variant="ghost" size="icon" aria-label="Note actions"><Ellipsis /></Button>}>
          <MenuItem hint={keys.focus} onSelect={() => setUi({ focusMode: !focusMode })}><Focus />{focusMode ? "Leave focus mode" : "Focus mode"}</MenuItem>
          <MenuItem onSelect={() => { const copy = duplicateNote(note.id); if (copy) router.push(`/notes/${copy.id}`); }}><Copy />Duplicate</MenuItem>
          <MenuItem onSelect={() => { createTask({ title: `Follow up on ${note.title || "Untitled"}`, sourceNoteId: note.id }); toast("Task added", { action: { label: "Open tasks", onClick: () => router.push("/tasks") } }); }}><ListTodo />Add a follow-up task</MenuItem>
          <MenuItem onSelect={() => router.push(`/study?note=${note.id}`)}><GraduationCap />Make study cards</MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={exportMarkdown}><Download />Export as Markdown</MenuItem>
          <MenuItem onSelect={() => setTimeout(() => window.print(), 150)}><Printer />Print or save as PDF</MenuItem>
          <MenuSeparator />
          {note.archivedAt ? <MenuItem onSelect={() => restoreNote(note.id)}><ArchiveRestore />Move out of archive</MenuItem> : <MenuItem onSelect={() => { archiveNote(note.id); router.push("/notes"); }}><Archive />Archive</MenuItem>}
          <MenuItem danger onSelect={() => { trashNote(note.id); router.push("/notes"); }}><Trash2 />Move to trash</MenuItem>
        </Menu>
      </>}>
      {(note.deletedAt || note.archivedAt) && (
        <div className="no-print flex flex-wrap items-center gap-2 border-b border-line bg-warn-soft px-5 py-2 text-sm">
          <span className="flex-1">{locked ? "This note is in the trash and can't be edited." : "This note is archived. Search, the graph and the assistant skip it."}</span>
          <Button size="sm" onClick={() => restoreNote(note.id)}>Restore</Button>
          {locked && <Button size="sm" variant="danger" onClick={() => setRemoving(true)}>Delete forever</Button>}
        </div>
      )}
      <NoteEditor note={note} readOnly={locked}
        header={
          <div>
            <textarea ref={title} value={note.title} rows={1} readOnly={locked} aria-label="Note title" placeholder="Untitled" maxLength={200}
              onChange={(e) => setNoteTitle(note.id, e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => { if (e.key === "Enter" || (e.key === "ArrowDown" && e.currentTarget.selectionStart === note.title.length)) { e.preventDefault(); useEditorStore.getState().editor?.commands.focus("start"); } }}
              className="no-print field-sizing-content w-full resize-none bg-transparent text-3xl font-semibold outline-none placeholder:text-faint" />
            <h1 className="print-only text-3xl font-semibold">{note.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="no-print"><Select label="Collection" value={note.collectionId ?? ""} onChange={(v) => setNoteCollection(note.id, v || null)} options={[{ value: "", label: "No collection" }, ...Object.values(collections).map((c) => ({ value: c.id, label: c.name }))]} className="h-7 border-transparent bg-hover" /></div>
              <TagField note={note} disabled={locked} />
            </div>
            <p className="mt-3 flex flex-wrap gap-x-4 text-xs text-faint">
              <span>Edited {timeAgo(note.updatedAt)}</span><span>{plural(words, "word")}</span><span>{plural(readingMinutes(words), "minute")} to read</span>{file ? <span className="break-all">From {file.name}{file.pageCount ? `, ${plural(file.pageCount, "page")}` : ""}</span> : source && <span>{source}</span>}
            </p>
          </div>
        } footer={null} />
      <Confirm open={removing} onOpenChange={setRemoving} title="Delete this note forever?" body="Its connections, analysis and suggested tasks go with it. This can't be undone." action="Delete forever" onConfirm={() => { deleteNoteForever(note.id); router.push("/notes?view=trash"); }} />
    </Page>
  );
}
