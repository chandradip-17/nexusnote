import type { Chunk, DocNode } from "@/types";
import { docBlocks } from "@/lib/content/doc";
import { wordCount } from "@/lib/utils";

const TARGET_WORDS = 110;

/**
 * Splits a note into passages that follow its structure: a chunk never crosses a
 * heading, and it carries the heading (and PDF page) it came from for citations.
 */
export function chunkNote(note: { id: string; title: string; content: DocNode }): Chunk[] {
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let page: number | null = null;
  let lines: string[] = [];
  let size = 0;

  const flush = () => {
    if (lines.length) {
      const index = chunks.length;
      chunks.push({ id: `${note.id}:${index}`, noteId: note.id, noteTitle: note.title, index, heading, page, text: lines.join("\n") });
    }
    lines = [];
    size = 0;
  };

  for (const block of docBlocks(note.content)) {
    if (block.kind === "heading") {
      flush();
      const pageMatch = /^Page (\d+)$/i.exec(block.text);
      if (pageMatch) page = Number(pageMatch[1]);
      heading = block.text;
      continue;
    }
    const count = wordCount(block.text);
    if (size && size + count > TARGET_WORDS * 1.4) flush();
    lines.push(block.text);
    size += count;
    if (size >= TARGET_WORDS) flush();
  }
  flush();
  return chunks;
}
