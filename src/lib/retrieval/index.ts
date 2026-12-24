import type { Chunk, Note } from "@/types";
import { conceptKey, conceptPhrases, conceptsIn, relatedPhrases } from "@/lib/ai/local/concepts";
import { chunkNote } from "./chunk";
import { stemLine, terms } from "./text";

export interface ScoredChunk {
  chunk: Chunk;
  score: number;
  /** Query terms found verbatim (after stemming) in the passage. */
  matched: string[];
}

interface Entry {
  chunk: Chunk;
  line: string;
  freq: Map<string, number>;
  length: number;
  title: Set<string>;
  concepts: Set<string>;
}

export interface SearchIndex {
  entries: Entry[];
  df: Map<string, number>;
  avgLength: number;
}

// Chunks are cached per note object; the store replaces a note whenever it changes.
const cache = new WeakMap<object, Entry[]>();

function entriesFor(note: Note): Entry[] {
  const hit = cache.get(note);
  if (hit) return hit;
  const title = new Set(terms(note.title));
  const chunks = chunkNote(note);
  // A note with only a title is still findable.
  const usable = chunks.length
    ? chunks
    : [{ id: `${note.id}:0`, noteId: note.id, noteTitle: note.title, index: 0, heading: null, page: null, text: note.title }];
  const entries = usable.map((chunk) => {
    const list = terms(`${chunk.heading ?? ""} ${chunk.text}`);
    const freq = new Map<string, number>();
    for (const t of list) freq.set(t, (freq.get(t) ?? 0) + 1);
    return {
      chunk, freq, title, length: list.length || 1,
      line: stemLine(`${note.title} ${chunk.heading ?? ""} ${chunk.text}`),
      concepts: new Set(conceptsIn(`${chunk.heading ?? ""} ${chunk.text}`).map(conceptKey)),
    };
  });
  cache.set(note, entries);
  return entries;
}

export const isLive = (note: Note) => !note.deletedAt && !note.archivedAt;

export function buildIndex(notes: Iterable<Note>): SearchIndex {
  const entries: Entry[] = [];
  for (const note of notes) if (isLive(note)) entries.push(...entriesFor(note));
  const df = new Map<string, number>();
  let total = 0;
  for (const e of entries) {
    total += e.length;
    for (const t of new Set([...e.freq.keys(), ...e.title])) df.set(t, (df.get(t) ?? 0) + 1);
  }
  return { entries, df, avgLength: total / (entries.length || 1) };
}

/**
 * Hybrid passage ranking: BM25 over stems, plus concept overlap, plus a smaller
 * weight for neighbouring concepts. The concept layer is what lets "business
 * strategy" find a pricing note that never uses either word.
 */
export function searchChunks(index: SearchIndex, query: string, options: { limit?: number; noteId?: string } = {}): ScoredChunk[] {
  const queryTerms = [...new Set(terms(query))];
  const queryConcepts = conceptsIn(query);
  const conceptKeys = queryConcepts.map(conceptKey);
  const neighbours = [...new Set(queryConcepts.flatMap(relatedPhrases))];
  const n = index.entries.length;
  const scored: ScoredChunk[] = [];

  for (const e of index.entries) {
    if (options.noteId && e.chunk.noteId !== options.noteId) continue;
    let score = 0;
    const matched: string[] = [];
    for (const t of queryTerms) {
      const idf = Math.log(1 + (n - (index.df.get(t) ?? 0) + 0.5) / ((index.df.get(t) ?? 0) + 0.5));
      const tf = e.freq.get(t) ?? 0;
      if (tf) {
        score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * e.length) / index.avgLength));
        matched.push(t);
      }
      if (e.title.has(t)) {
        score += idf * 0.9;
        if (!tf) matched.push(t);
      }
    }
    for (const key of conceptKeys) if (e.concepts.has(key)) score += 1.6;
    let near = 0;
    for (const p of neighbours) if (e.line.includes(p)) near++;
    score += Math.min(near, 3) * 0.45;
    if (score > 0) scored.push({ chunk: e.chunk, score, matched });
  }
  return scored.sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id)).slice(0, options.limit ?? 8);
}

export interface NoteHit {
  note: Note;
  score: number;
  kind: "title" | "text" | "semantic";
  snippet: string;
}

/** Note search for the palette and the notes list. `tag:x` narrows by tag. */
export function searchNotes(notes: Note[], index: SearchIndex, rawQuery: string, limit = 12): NoteHit[] {
  const tags = [...rawQuery.matchAll(/(?:^|\s)(?:tag:|#)([\p{L}\p{N}_-]+)/gu)].map((m) => m[1]!.toLowerCase());
  const query = rawQuery.replace(/(?:^|\s)(?:tag:|#)[\p{L}\p{N}_-]+/gu, " ").trim();
  const allowed = notes.filter((n) => isLive(n) && tags.every((t) => n.tags.some((x) => x.toLowerCase().startsWith(t))));
  if (!query) return tags.length ? allowed.slice(0, limit).map((note) => ({ note, score: 1, kind: "title", snippet: note.text.slice(0, 140) })) : [];

  const lower = query.toLowerCase();
  const byId = new Map(allowed.map((n) => [n.id, n]));
  const hits = new Map<string, NoteHit>();
  for (const note of allowed) {
    const at = note.title.toLowerCase().indexOf(lower);
    if (at >= 0) hits.set(note.id, { note, kind: "title", score: 100 - at - note.title.length / 100, snippet: note.text.slice(0, 140) });
    else {
      const pos = note.text.toLowerCase().indexOf(lower);
      if (pos >= 0 && lower.length > 2) hits.set(note.id, { note, kind: "text", score: 50, snippet: note.text.slice(Math.max(0, pos - 40), pos + 110) });
    }
  }
  for (const { chunk, score, matched } of searchChunks(index, query, { limit: 60 })) {
    const note = byId.get(chunk.noteId);
    if (note && !hits.has(note.id)) hits.set(note.id, { note, score: Math.min(score, 40), kind: matched.length ? "text" : "semantic", snippet: chunk.text.slice(0, 150) });
  }
  return [...hits.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** TF-IDF cosine similarity between two notes. */
export function noteSimilarity(index: SearchIndex, a: string, b: string): number {
  const vector = (id: string) => {
    const v = new Map<string, number>();
    for (const e of index.entries) if (e.chunk.noteId === id) for (const [t, f] of e.freq) v.set(t, (v.get(t) ?? 0) + f);
    for (const [t, f] of v) v.set(t, (1 + Math.log(f)) * Math.log(1 + index.entries.length / (index.df.get(t) ?? 1)));
    return v;
  };
  const va = vector(a);
  const vb = vector(b);
  let dot = 0;
  for (const [t, w] of va) dot += w * (vb.get(t) ?? 0);
  const norm = (v: Map<string, number>) => Math.sqrt([...v.values()].reduce((s, w) => s + w * w, 0));
  return dot / (norm(va) * norm(vb) || 1);
}

export { conceptPhrases };
