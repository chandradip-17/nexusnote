"use client";
import { Folder, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Collection } from "@/types";
import { plural, timeAgo } from "@/lib/utils";
import { createCollection, deleteCollection, updateCollection } from "@/stores/actions";
import { useLiveNotes } from "@/stores/selectors";
import { useWorkspace } from "@/stores/workspace";
import { Page } from "../shell/page";
import { Empty } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Confirm, Dialog } from "../ui/dialog";

function CollectionForm({ collection, onClose }: { collection: Collection | null; onClose: () => void }) {
  const [name, setName] = useState(collection?.name ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const submit = () => {
    if (!name.trim()) return;
    if (collection) updateCollection(collection.id, { name: name.trim(), description: description.trim() });
    else createCollection(name, description.trim());
    onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title={collection ? "Edit collection" : "New collection"} className="max-w-md">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div><label htmlFor="c-name" className="text-sm font-medium">Name</label><input id="c-name" autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field mt-1.5" /></div>
        <div><label htmlFor="c-desc" className="text-sm font-medium">What belongs here (optional)</label><input id="c-desc" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} className="field mt-1.5" /></div>
        <div className="flex justify-end pt-1"><Button type="submit" variant="primary" disabled={!name.trim()}>{collection ? "Save changes" : "Create collection"}</Button></div>
      </form>
    </Dialog>
  );
}

export function CollectionsView() {
  const collections = Object.values(useWorkspace((s) => s.data.collections)).sort((a, b) => a.name.localeCompare(b.name));
  const notes = useLiveNotes();
  const [editing, setEditing] = useState<Collection | "new" | null>(null);
  const [removing, setRemoving] = useState<Collection | null>(null);
  return (
    <Page crumbs={[{ label: "Collections" }]} actions={<Button size="sm" variant="primary" onClick={() => setEditing("new")}><Plus />New collection</Button>}>
      <h1 className="text-2xl font-semibold">Collections</h1>
      <p className="mt-0.5 text-muted">Group notes by project, course or client. A note lives in one collection.</p>
      {collections.length ? (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {collections.map((c) => {
            const inside = notes.filter((n) => n.collectionId === c.id);
            return (
              <li key={c.id} className="panel relative p-4 transition-colors hover:border-line-strong">
                <h2 className="pr-16 text-lg font-semibold"><Link href={`/notes?collection=${c.id}`} className="after:absolute after:inset-0 after:rounded-xl">{c.name}</Link></h2>
                {c.description && <p className="text-sm text-muted">{c.description}</p>}
                <ul className="mt-3 space-y-0.5 text-sm text-muted">{inside.slice(0, 3).map((n) => <li key={n.id} className="truncate">{n.title || "Untitled"}</li>)}</ul>
                <p className="mt-3 text-xs text-faint">{plural(inside.length, "note")}{inside[0] && `, last edited ${timeAgo(inside[0].updatedAt)}`}</p>
                <div className="absolute top-2.5 right-2.5 z-10 flex"><IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil /></IconButton><IconButton label={`Delete ${c.name}`} onClick={() => setRemoving(c)}><Trash2 /></IconButton></div>
              </li>
            );
          })}
        </ul>
      ) : <Empty icon={Folder} title="No collections yet" body="Make one for each project or course, then choose it at the top of a note."><Button variant="primary" onClick={() => setEditing("new")}><Plus />New collection</Button></Empty>}
      {editing && <CollectionForm collection={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <Confirm open={removing !== null} onOpenChange={(v) => !v && setRemoving(null)} title={`Delete “${removing?.name}”?`} body="The notes inside are kept. They just won't belong to a collection." action="Delete collection" onConfirm={() => removing && deleteCollection(removing.id)} />
    </Page>
  );
}
