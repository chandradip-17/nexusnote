"use client";
import { Link2, Plus, Waypoints, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { Note } from "@/types";
import { noteHash, truncate } from "@/lib/utils";
import { connectNotes, dismissInsight, setNoteTags } from "@/stores/actions";
import { explicitLinks, useData, useLiveNotes, useNoteConnections } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { SuggestedTask } from "../tasks/suggested-task";
import { EngineLabel, SectionTitle } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { ConnectionItem } from "./connection-item";
import { NotePicker } from "./note-picker";

export function ConnectForm({ noteId, onDone }: { noteId: string; onDone: () => void }) {
  const notes = useLiveNotes();
  const [target, setTarget] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  return (
    <form className="mt-2 space-y-2 rounded-lg border border-line p-3" onSubmit={(e) => {
      e.preventDefault();
      if (!target) return;
      connectNotes(noteId, target, why);
      toast("Notes connected");
      onDone();
    }}>
      <NotePicker label="Connect to" value={target} onChange={setTarget} notes={notes.filter((n) => n.id !== noteId)} />
      <label className="sr-only" htmlFor="why">Why are they related?</label>
      <input id="why" className="field" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why are they related? (optional)" />
      <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!target}>Connect</Button></div>
    </form>
  );
}

export function NoteInsights({ note }: { note: Note }) {
  const data = useData();
  const analysis = data.analyses[note.id];
  const connections = useNoteConnections(note.id);
  const [adding, setAdding] = useState(false);
  const stale = analysis && analysis.contentHash !== noteHash(note);
  const tasks = Object.values(data.tasks).filter((t) => t.sourceNoteId === note.id && t.status === "suggested");
  const insights = Object.values(data.insights).filter((i) => !i.dismissed && i.noteIds.includes(note.id));
  const newTags = analysis?.suggestedTags.filter((t) => !note.tags.includes(t)) ?? [];
  const links = useMemo(() => {
    const seen = new Set<string>();
    return explicitLinks(data.notes).filter((l) => l.from === note.id || l.to === note.id).flatMap((l) => {
      const id = l.from === note.id ? l.to : l.from;
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ id, title: data.notes[id]!.title, incoming: l.to === note.id }];
    });
  }, [data.notes, note.id]);

  return (
    <div className="space-y-6 p-4">
      <div>
        <Button variant="ai" className="w-full" onClick={() => setUi({ fusion: note.id, panelDrawer: false })}><Waypoints />Run Knowledge Fusion</Button>
        <p className="mt-2 text-xs text-faint" role="status">
          {!analysis ? "Not analyzed yet. Fusion reads this note and compares it with the rest of your workspace." : stale ? "This note changed since its last analysis." : "Up to date with this note."}
        </p>
      </div>

      {analysis && (
        <section aria-labelledby="in-summary">
          <SectionTitle action={<EngineLabel engine={analysis.engine} />}><span id="in-summary">Summary</span></SectionTitle>
          <p className="text-muted">{analysis.summary}</p>
        </section>
      )}

      {analysis && analysis.concepts.length > 0 && (
        <section aria-labelledby="in-concepts">
          <SectionTitle><span id="in-concepts">Key concepts</span></SectionTitle>
          <ul className="flex flex-wrap gap-1.5">
            {analysis.concepts.map((c) => (
              <li key={c.name}><Link title={c.description || undefined} href={`/graph?concept=${encodeURIComponent(c.name)}`} className="inline-flex rounded-md bg-cyan-soft px-2 py-1 text-xs text-cyan-text transition-colors hover:bg-cyan/20">{c.name}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="in-related">
        <SectionTitle className="mb-0" action={<Button size="sm" variant="ghost" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus />Connect</Button>}><span id="in-related">Related notes</span></SectionTitle>
        {adding && <ConnectForm noteId={note.id} onDone={() => setAdding(false)} />}
        {connections.map((c) => <ConnectionItem key={c.id} connection={c} from={note.id} />)}
        {links.length > 0 && (
          <ul className="mt-2 space-y-1">
            {links.map((l) => (
              <li key={l.id}><Link href={`/notes/${l.id}`} className="flex items-center gap-2 rounded-md py-1 text-sm text-muted hover:text-text"><Link2 className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{l.title || "Untitled"}</span><span className="ml-auto shrink-0 text-xs text-faint">{l.incoming ? "Links here" : "Linked"}</span></Link></li>
            ))}
          </ul>
        )}
        {!connections.length && !links.length && !adding && <p className="mt-1 text-sm text-muted">No connections yet. Run Fusion, type [[ in the note to link another, or connect one here.</p>}
      </section>

      {tasks.length > 0 && <section aria-labelledby="in-tasks"><SectionTitle className="mb-0"><span id="in-tasks">Tasks found in this note</span></SectionTitle>{tasks.map((t) => <SuggestedTask key={t.id} task={t} />)}</section>}

      {insights.length > 0 && (
        <section aria-labelledby="in-insights">
          <SectionTitle><span id="in-insights">Across your notes</span></SectionTitle>
          <ul className="space-y-3">
            {insights.map((i) => (
              <li key={i.id} className="flex gap-1.5">
                <div className="min-w-0 flex-1"><p>{i.text}</p><p className="mt-0.5 text-xs text-faint">{i.noteIds.filter((id) => id !== note.id && data.notes[id]).map((id, n) => <span key={id}>{n > 0 && ", "}<Link className="hover:text-text" href={`/notes/${id}`}>{truncate(data.notes[id]!.title, 32)}</Link></span>)}</p></div>
                <IconButton label="Dismiss insight" onClick={() => dismissInsight(i.id)}><X /></IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analysis && analysis.openQuestions.length > 0 && (
        <section aria-labelledby="in-questions"><SectionTitle><span id="in-questions">Unanswered questions</span></SectionTitle><ul className="space-y-2 text-muted">{analysis.openQuestions.map((q) => <li key={q}>{q}</li>)}</ul></section>
      )}

      {newTags.length > 0 && (
        <section aria-labelledby="in-tags">
          <SectionTitle><span id="in-tags">Suggested tags</span></SectionTitle>
          <div className="flex flex-wrap gap-1.5">{newTags.map((t) => <Button key={t} size="sm" onClick={() => setNoteTags(note.id, [...note.tags, t])}><Plus />{t}</Button>)}</div>
        </section>
      )}
    </div>
  );
}
