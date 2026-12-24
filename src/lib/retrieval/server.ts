import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocNode } from "@/types";
import { embed, embeddingConfig } from "@/lib/embeddings/provider";
import type { NoteForAi } from "@/lib/ai/schemas";
import { ApiError } from "@/lib/validation/api";
import { hashText } from "@/lib/utils";
import { chunkNote } from "./chunk";

export interface Passage {
  id: string;
  noteId: string;
  noteTitle: string;
  heading: string | null;
  page: number | null;
  text: string;
}

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** Reads notes as the caller. Row-level security drops ids from other workspaces. */
export async function readNotes(db: SupabaseClient, workspaceId: string, ids: string[]): Promise<NoteForAi[]> {
  const { data, error } = await db.from("notes").select("id, title, text").eq("workspace_id", workspaceId).is("deleted_at", null).in("id", ids);
  fail(error);
  const byId = new Map((data ?? []).map((n) => [n.id as string, n as NoteForAi]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

type PassageRow = { id: string; note_id: string; note_title: string; heading: string | null; page: number | null; content: string };

/** Takes the best of each list in turn, keeping the first place a passage appears. */
export function interleave<T extends { id: string }>(lists: T[][], limit: number): T[] {
  const out = new Map<string, T>();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const list of lists) if (list[i] && !out.has(list[i]!.id)) out.set(list[i]!.id, list[i]!);
  return [...out.values()].slice(0, limit);
}

/**
 * Full-text search, joined by vector search when embeddings are configured. Using both
 * finds exact names as well as paraphrases, and passages that have no embedding yet.
 */
export async function searchPassages(db: SupabaseClient, workspaceId: string, query: string, options: { noteId?: string | null; limit?: number } = {}): Promise<Passage[]> {
  const limit = options.limit ?? 12;
  const search = async (vector: number[] | null) => {
    const { data, error } = await db.rpc("match_note_chunks", {
      p_workspace_id: workspaceId,
      p_query: query,
      p_embedding: vector ? JSON.stringify(vector) : null,
      p_note_id: options.noteId ?? null,
      p_limit: limit,
    });
    fail(error);
    return (data ?? []) as PassageRow[];
  };
  const byMeaning = async () => {
    try {
      return await search((await embed([query], "query")).vectors[0] ?? null);
    } catch (error) {
      console.error("Vector search failed, using full-text search only:", error instanceof Error ? error.message : error);
      return [];
    }
  };
  const lists = await Promise.all(embeddingConfig() ? [byMeaning(), search(null)] : [search(null)]);
  return interleave(lists, limit).map((r) => ({
    id: r.id, noteId: r.note_id, noteTitle: r.note_title, heading: r.heading, page: r.page, text: r.content,
  }));
}

/** Chunks a note and embeds only the passages whose text changed. */
export async function indexNote(db: SupabaseClient, noteId: string): Promise<number> {
  const { data: note, error } = await db.from("notes").select("id, workspace_id, title, content, deleted_at").eq("id", noteId).maybeSingle();
  fail(error);
  if (!note) throw new ApiError(404, "not_found", "That note doesn't exist or isn't yours.");
  const chunks = note.deleted_at ? [] : chunkNote({ id: note.id, title: note.title, content: note.content as DocNode });
  const model = embeddingConfig()?.model ?? null;

  const { data: stored, error: readError } = await db.from("note_chunks").select("id, chunk_index, content_hash, embedding_model").eq("note_id", noteId);
  fail(readError);
  const current = new Map((stored ?? []).map((r) => [r.chunk_index as number, r]));
  const rows = chunks.map((c) => ({ chunk: c, hash: hashText(`${note.title}\n${c.heading ?? ""}\n${c.text}`) }));
  const changed = rows.filter(({ chunk, hash }) => {
    const old = current.get(chunk.index);
    return !old || old.content_hash !== hash || old.embedding_model !== model;
  });

  if (changed.length) {
    const vectors = model ? (await embed(changed.map(({ chunk }) => `${note.title}\n${chunk.heading ?? ""}\n${chunk.text}`), "document")).vectors : null;
    const { error: writeError } = await db.from("note_chunks").upsert(
      changed.map(({ chunk, hash }, i) => ({
        note_id: noteId, workspace_id: note.workspace_id, chunk_index: chunk.index, heading: chunk.heading, page: chunk.page,
        content: chunk.text, content_hash: hash, embedding: vectors ? JSON.stringify(vectors[i]) : null, embedding_model: model,
      })),
      { onConflict: "note_id,chunk_index" },
    );
    fail(writeError);
  }
  const { error: trimError } = await db.from("note_chunks").delete().eq("note_id", noteId).gte("chunk_index", chunks.length);
  fail(trimError);
  return changed.length;
}
