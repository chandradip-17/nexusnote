import { useMemo } from "react";
import type { Connection, Note, WorkspaceData } from "@/types";
import { linkedNoteIds } from "@/lib/content/doc";
import { buildIndex, isLive, type SearchIndex } from "@/lib/retrieval";
import { useWorkspace } from "./workspace";

export const useData = () => useWorkspace((s) => s.data);
export const useNotes = () => useWorkspace((s) => s.data.notes);

const recent = (a: Note, b: Note) => b.updatedAt.localeCompare(a.updatedAt);

/** Memoises on the record identity, which only changes when that table changes. */
function memo<K extends object, V>(compute: (key: K) => V) {
  const cache = new WeakMap<K, V>();
  return (key: K): V => {
    let value = cache.get(key);
    if (value === undefined) cache.set(key, (value = compute(key)));
    return value;
  };
}

type Notes = WorkspaceData["notes"];
export const liveNotes = memo((notes: Notes) => Object.values(notes).filter(isLive).sort(recent));
export const getIndex: (notes: Notes) => SearchIndex = memo((notes: Notes) => buildIndex(Object.values(notes)));
const linksOf = memo((content: Note["content"]) => linkedNoteIds(content));

export interface NoteLinkEdge {
  from: string;
  to: string;
}
export const explicitLinks = memo((notes: Notes): NoteLinkEdge[] =>
  liveNotes(notes).flatMap((n) => linksOf(n.content).filter((id) => id !== n.id && notes[id] && isLive(notes[id])).map((to) => ({ from: n.id, to }))),
);

export const useLiveNotes = () => liveNotes(useNotes());

/** Connections whose two notes are both visible, strongest first. */
export function visibleConnections(data: Pick<WorkspaceData, "notes" | "connections">, noteId?: string): Connection[] {
  return Object.values(data.connections)
    .filter((c) => c.status !== "dismissed" && (!noteId || c.sourceNoteId === noteId || c.targetNoteId === noteId))
    .filter((c) => data.notes[c.sourceNoteId] && data.notes[c.targetNoteId] && isLive(data.notes[c.sourceNoteId]!) && isLive(data.notes[c.targetNoteId]!))
    .sort((a, b) => b.strength - a.strength);
}

export function useNoteConnections(noteId?: string) {
  const data = useData();
  return useMemo(() => visibleConnections(data, noteId), [data, noteId]);
}

export const allTags = memo((notes: Notes): [string, number][] => {
  const counts = new Map<string, number>();
  for (const n of liveNotes(notes)) for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
});

export const useOpenTasks = () => {
  const tasks = useWorkspace((s) => s.data.tasks);
  return useMemo(() => Object.values(tasks).filter((t) => t.status === "todo" || t.status === "in_progress"), [tasks]);
};
