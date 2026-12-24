import type { SupabaseClient } from "@supabase/supabase-js";
import type { Concept, Note, NoteAnalysis, TableName, WorkspaceData, WorkspaceMeta } from "@/types";
import { emptyWorkspace } from "@/lib/demo/seed";
import type { TableChange, WorkspaceRepository } from "./repository";

export const SQL_TABLE: Record<TableName, string> = {
  collections: "collections", notes: "notes", analyses: "note_analyses", connections: "note_connections",
  insights: "insights", tasks: "tasks", studySets: "study_sets", cards: "flashcards", reviews: "study_reviews",
  chatSessions: "chat_sessions", chatMessages: "chat_messages", attachments: "attachments",
};

type Row = Record<string, unknown>;
const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** Columns that live in join tables and are written through RPCs instead. */
const JOINED: Partial<Record<TableName, string[]>> = { notes: ["tags"], analyses: ["concepts"] };

export function toRow(table: TableName, entity: object, workspaceId: string): Row {
  const row: Row = { workspace_id: workspaceId };
  for (const [key, value] of Object.entries(entity)) if (!JOINED[table]?.includes(key)) row[snake(key)] = value;
  return row;
}

export function fromRow(table: TableName, row: Row): WorkspaceData[TableName][string] {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) out[camel(key)] = value;
  delete out.workspaceId;
  delete out.search;
  if (table === "notes") {
    const joined = (row.note_tags as { tags: { name: string } | null }[] | undefined) ?? [];
    out.tags = joined.flatMap((t) => (t.tags ? [t.tags.name] : []));
    delete out.noteTags;
  }
  if (table === "analyses") {
    const joined = (row.note_concepts as { rank: number; concepts: Concept | null }[] | undefined) ?? [];
    out.concepts = joined.slice().sort((a, b) => a.rank - b.rank).flatMap((c) => (c.concepts ? [c.concepts] : []));
    delete out.noteConcepts;
  }
  return out as unknown as WorkspaceData[TableName][string];
}

const SELECT: Partial<Record<TableName, string>> = {
  notes: "*, note_tags(tags(name))",
  analyses: "*, note_concepts(rank, concepts(name, description))",
};
const PAGE = 1000;

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** Cloud storage. Every query runs as the signed-in user, so row-level security applies. */
export function supabaseRepository(db: SupabaseClient, onNotesSaved?: (ids: string[]) => void): WorkspaceRepository {
  async function loadTable(table: TableName, workspaceId: string) {
    const rows: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db
        .from(SQL_TABLE[table])
        .select(SELECT[table] ?? "*")
        .eq("workspace_id", workspaceId)
        .order("id")
        .range(from, from + PAGE - 1);
      check(error);
      rows.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < PAGE) break;
    }
    return Object.fromEntries(rows.map((r) => [r.id as string, fromRow(table, r)]));
  }

  async function saveChange(workspaceId: string, { table, upsert, remove }: TableChange) {
    if (upsert.length) {
      const { error } = await db.from(SQL_TABLE[table]).upsert(upsert.map((e) => toRow(table, e, workspaceId)));
      check(error);
    }
    if (table === "notes") {
      for (const note of upsert as Note[]) check((await db.rpc("set_note_tags", { p_note_id: note.id, p_names: note.tags })).error);
    }
    if (table === "analyses") {
      for (const a of upsert as NoteAnalysis[]) check((await db.rpc("set_note_concepts", { p_note_id: a.noteId, p_concepts: a.concepts })).error);
    }
    if (remove.length) check((await db.from(SQL_TABLE[table]).delete().eq("workspace_id", workspaceId).in("id", remove)).error);
  }

  return {
    async load(meta: WorkspaceMeta) {
      const data = emptyWorkspace();
      const tables = Object.keys(SQL_TABLE) as TableName[];
      const loaded = await Promise.all(tables.map((t) => loadTable(t, meta.id)));
      tables.forEach((t, i) => Object.assign(data, { [t]: loaded[i] }));
      return data;
    },
    async save(meta, changes) {
      for (const change of changes) await saveChange(meta.id, change);
      const notes = changes.find((c) => c.table === "notes")?.upsert.map((n) => n.id);
      if (notes?.length) onNotesSaved?.(notes);
    },
  };
}

/** The signed-in user's workspaces. The first sign-in creates one. */
export async function listCloudWorkspaces(db: SupabaseClient): Promise<WorkspaceMeta[]> {
  const { data, error } = await db.from("workspaces").select("id, name").order("created_at");
  check(error);
  if (data?.length) return data.map((w) => ({ id: w.id as string, name: w.name as string, kind: "cloud" }));
  return [await createCloudWorkspace(db, "My workspace")];
}

export async function createCloudWorkspace(db: SupabaseClient, name: string): Promise<WorkspaceMeta> {
  const { data, error } = await db.rpc("create_workspace", { p_name: name });
  check(error);
  return { id: data as string, name, kind: "cloud" };
}
