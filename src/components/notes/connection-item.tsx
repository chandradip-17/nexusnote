"use client";
import { Check, ChevronRight, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Connection, Relationship } from "@/types";
import { cn } from "@/lib/utils";
import { deleteConnection, setConnectionStatus } from "@/stores/actions";
import { useNotes } from "@/stores/selectors";
import { put } from "@/stores/workspace";
import { toast } from "sonner";
import { revealSource } from "../rich-text";
import { Chip, EngineLabel } from "../ui/bits";
import { Button, IconButton } from "../ui/button";

export const RELATIONSHIP: Record<Relationship, string> = {
  shared_concept: "Shares a concept", semantic_similarity: "Similar meaning", supports: "Supports", contrasts: "Contrasts", extends: "Builds on", related: "Linked by you",
};

export function acceptConnection(c: Connection) {
  setConnectionStatus(c.id, "accepted");
}
export function dismissConnection(c: Connection) {
  setConnectionStatus(c.id, "dismissed");
  toast("Connection dismissed", { action: { label: "Undo", onClick: () => setConnectionStatus(c.id, c.status) } });
}
export function removeConnection(c: Connection) {
  deleteConnection(c.id);
  toast("Connection removed", { action: { label: "Undo", onClick: () => put("connections", c) } });
}

/**
 * The thread: two notes joined by a line that names what they share, with the
 * quote from each side as evidence.
 */
export function ConnectionItem({ connection: c, from, defaultOpen = false }: { connection: Connection; from?: string; defaultOpen?: boolean }) {
  const notes = useNotes();
  const [open, setOpen] = useState(defaultOpen);
  const source = notes[c.sourceNoteId];
  const target = notes[c.targetNoteId];
  if (!source || !target) return null;
  const flip = from === c.targetNoteId;
  const [near, far] = flip ? [target, source] : [source, target];
  const [nearQuote, farQuote] = flip ? [c.targetQuote, c.sourceQuote] : [c.sourceQuote, c.targetQuote];
  const shared = c.sharedConcepts[0] ?? RELATIONSHIP[c.relationship];
  const suggested = c.status === "suggested";
  const quotes = [[near, nearQuote], [far, farQuote]] as const;

  return (
    <article className="border-b border-line py-3 last:border-0">
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1">
          {!from && <Link href={`/notes/${near.id}`} className="block truncate font-medium hover:text-violet-text">{near.title || "Untitled"}</Link>}
          <div className={cn("flex items-center gap-2 text-xs text-cyan-text", from ? "mb-0.5" : "my-0.5")}>
            {!from && <span aria-hidden className="ml-1 h-4 w-px bg-cyan/60" />}
            <span className="truncate">{shared}</span>
          </div>
          <Link href={`/notes/${far.id}`} className="block truncate font-medium hover:text-violet-text">{far.title || "Untitled"}</Link>
        </div>
        {suggested ? (
          <div className="flex shrink-0 gap-0.5">
            <IconButton label={`Accept connection to ${far.title}`} className="text-cyan-text hover:text-cyan-text" onClick={() => acceptConnection(c)}><Check /></IconButton>
            <IconButton label={`Dismiss connection to ${far.title}`} onClick={() => dismissConnection(c)}><X /></IconButton>
          </div>
        ) : c.origin === "manual" ? <IconButton label="Remove connection" onClick={() => removeConnection(c)}><Trash2 /></IconButton> : <IconButton label="Dismiss connection" onClick={() => dismissConnection(c)}><X /></IconButton>}
      </div>
      <p className="mt-1 text-sm text-muted">{c.explanation}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {suggested && <Chip tone="cyan">Suggested</Chip>}
        <Chip>{c.origin === "manual" ? "Added by you" : RELATIONSHIP[c.relationship]}</Chip>
        {(c.sourceQuote || c.targetQuote) && (
          <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronRight className={cn("transition-transform", open && "rotate-90")} />Evidence</Button>
        )}
      </div>
      {open && (
        <div className="mt-2 space-y-2 animate-fade">
          {quotes.map(([note, quote]) => quote && (
            <Link key={note.id} href={`/notes/${note.id}`} onClick={() => revealSource({ noteId: note.id, quote })} className="block rounded-r-md border-l-2 border-cyan/50 py-0.5 pl-2.5 text-sm text-muted transition-colors hover:bg-hover hover:text-text">
              <span className="block text-xs text-faint">{note.title}</span>{quote}
            </Link>
          ))}
          {c.engine && <EngineLabel engine={c.engine} />}
        </div>
      )}
    </article>
  );
}
