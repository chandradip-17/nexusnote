"use client";
import { ClipboardPaste, FileUp, Mic, Plus, Star, Waypoints, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import type { Note } from "@/types";
import { suggestTitle } from "@/lib/ai/local/meeting";
import { needsAnalysis } from "@/lib/ai/client";
import { looksLikeMarkdown, markdownToDoc, textToDoc } from "@/lib/content/from-markdown";
import { cn, dayDiff, formatDue, plural, timeAgo } from "@/lib/utils";
import { blankNoteId, createNote, dismissInsight, resolveTitle, toggleFavorite, updateTask } from "@/stores/actions";
import { explicitLinks, useData, useLiveNotes, useNoteConnections, useOpenTasks } from "@/stores/selectors";
import { openPanel, setUi, useUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { MiniGraph } from "../graph/mini-graph";
import { Page } from "../shell/page";
import { Chip, Empty, EngineLabel, SectionTitle } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Checkbox } from "../ui/controls";

function QuickCapture() {
  const router = useRouter();
  const [text, setText] = useState("");
  const save = () => {
    if (!text.trim()) return;
    const content = looksLikeMarkdown(text) ? markdownToDoc(text, resolveTitle) : textToDoc(text);
    const note = createNote({ title: suggestTitle(text), content });
    setText("");
    router.push(`/notes/${note.id}`);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="panel mt-6 p-2 transition-colors focus-within:border-violet">
      <label htmlFor="quick" className="sr-only">Quick capture</label>
      <textarea id="quick" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }} rows={2} placeholder="What's on your mind? Write it down, tidy it later." className="field-sizing-content max-h-72 min-h-14 w-full resize-none bg-transparent px-2 py-1.5 text-lg outline-none" />
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => setUi({ capture: "voice" })}><Mic />Record</Button>
        <Button size="sm" variant="ghost" onClick={() => setUi({ capture: "pdf" })}><FileUp />Upload PDF</Button>
        <Button size="sm" variant="ghost" onClick={() => setUi({ capture: "text" })}><ClipboardPaste />Paste or import</Button>
        <Button type="submit" size="sm" variant="primary" className="ml-auto" disabled={!text.trim()}>Save note</Button>
      </div>
    </form>
  );
}

function NoteCard({ note }: { note: Note }) {
  return (
    <article className="panel group relative p-4 transition-colors hover:border-line-strong">
      <h3 className="pr-8 font-semibold"><Link href={`/notes/${note.id}`} className="after:absolute after:inset-0 after:rounded-xl">{note.title || "Untitled"}</Link></h3>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{note.text || "Empty note"}</p>
      <div className="mt-3 flex items-center gap-1.5">
        {note.tags.slice(0, 2).map((t) => <Chip key={t}>{t}</Chip>)}
        <span className="ml-auto text-xs text-faint">{timeAgo(note.updatedAt)}</span>
      </div>
      <IconButton label={note.favorite ? `Remove ${note.title} from favorites` : `Add ${note.title} to favorites`} aria-pressed={note.favorite} className={cn("absolute top-2.5 right-2.5", !note.favorite && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100")} onClick={() => toggleFavorite(note.id)}><Star className={cn(note.favorite && "fill-current text-warn")} /></IconButton>
    </article>
  );
}

const Figure = ({ value, label, href }: { value: number; label: string; href: string }) => (
  <Link href={href} className="group flex-1 px-4 py-3 transition-colors first:rounded-l-xl last:rounded-r-xl hover:bg-hover">
    <span className="block text-2xl font-semibold tabular-nums">{value}</span>
    <span className="block text-sm text-muted group-hover:text-text">{label}</span>
  </Link>
);

const Quiet = ({ children }: { children: ReactNode }) => <p className="py-2 text-sm text-muted">{children}</p>;

export function DashboardView() {
  const router = useRouter();
  const data = useData();
  const notes = useLiveNotes();
  const openTasks = useOpenTasks();
  const connections = useNoteConnections();
  const { userName, guideDismissed, guideStep } = useUi();
  const demo = useWorkspace((s) => s.meta.kind === "demo");
  const [now] = useState(() => new Date());
  const hour = now.getHours();

  const { concepts, recentLinks, insights, upcoming, suggestedTasks, dueCards, changed, linkCount } = useMemo(() => {
    const byConcept = new Map<string, number>();
    for (const n of notes) for (const c of data.analyses[n.id]?.concepts ?? []) byConcept.set(c.name.toLowerCase(), (byConcept.get(c.name.toLowerCase()) ?? 0) + 1);
    return {
      concepts: [...byConcept.values()].filter((n) => n > 1).length,
      recentLinks: [...connections].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      insights: Object.values(data.insights).filter((i) => !i.dismissed && i.noteIds.some((id) => data.notes[id])).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      upcoming: [...openTasks].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
      suggestedTasks: Object.values(data.tasks).filter((t) => t.status === "suggested").length,
      dueCards: Object.values(data.cards).filter((c) => c.dueAt <= now.toISOString()).length,
      changed: notes.filter(needsAnalysis).length,
      linkCount: connections.length + explicitLinks(data.notes).length,
    };
  }, [notes, data, connections, openTasks, now]);

  const dueSoon = upcoming.filter((t) => t.dueDate && dayDiff(t.dueDate, now) <= 7).length;
  const toReview = connections.filter((c) => c.status === "suggested").length;
  const overview = [dueSoon && `${plural(dueSoon, "task")} due within a week`, toReview && `${plural(toReview, "suggested connection")} to review`, dueCards && `${plural(dueCards, "study card")} due`].filter(Boolean) as string[];
  const actions = [
    changed > 0 && { text: `Analyze ${plural(changed, "note")} that changed`, run: () => setUi({ fusion: "workspace" }) },
    toReview > 0 && { text: `Review ${plural(toReview, "suggested connection")}`, run: () => openPanel("insights") },
    suggestedTasks > 0 && { text: `Decide on ${plural(suggestedTasks, "suggested task")}`, run: () => router.push("/tasks") },
    dueCards > 0 && { text: `Study ${plural(dueCards, "due card")}`, run: () => router.push("/study") },
  ].filter((a) => a !== false);

  return (
    <Page crumbs={[{ label: "Dashboard" }]} actions={<Button size="sm" variant="ai" onClick={() => setUi({ fusion: "workspace" })}><Waypoints /><span className="max-sm:sr-only">Run Fusion</span></Button>}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-faint">{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="mt-0.5 text-3xl font-semibold">{hour < 5 ? "Up late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}{userName && `, ${userName}`}</h1>
          <p className="mt-1 text-muted">{!notes.length ? "This workspace is empty. Capture your first note below." : overview.length ? `${new Intl.ListFormat("en").format(overview)}.` : "You're all caught up."}</p>
        </div>
        <Button variant="primary" onClick={() => router.push(`/notes/${blankNoteId()}`)}><Plus />New note</Button>
      </header>

      {demo && !guideDismissed && guideStep === null && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-violet-soft px-4 py-2.5">
          <p className="min-w-0 flex-1">You&apos;re in a demo workspace for Cairn, a fictional startup. A three-minute tour shows how its notes connect.</p>
          <Button size="sm" variant="primary" onClick={() => setUi({ guideStep: 0 })}>Start the tour</Button>
          <IconButton label="Hide this message" onClick={() => setUi({ guideDismissed: true })}><X /></IconButton>
        </div>
      )}

      <QuickCapture />

      {!notes.length ? (
        <Empty icon={Waypoints} title="Connections appear as you write" body="Add two or three notes on related topics, then run Knowledge Fusion to see what they share.">
          <Button onClick={() => setUi({ capture: "text" })}><ClipboardPaste />Import a Markdown file</Button>
        </Empty>
      ) : (
        <>
          <section aria-label="Knowledge overview" className="panel mt-5 flex divide-x divide-line max-sm:grid max-sm:grid-cols-2 max-sm:divide-x-0">
            <Figure value={notes.length} label={notes.length === 1 ? "Note" : "Notes"} href="/notes" />
            <Figure value={concepts} label="Shared concepts" href="/graph" />
            <Figure value={linkCount} label="Connections" href="/graph" />
            <Figure value={openTasks.length} label="Open tasks" href="/tasks" />
          </section>

          <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <section aria-labelledby="ideas">
              <SectionTitle action={insights[0] && <EngineLabel engine={insights[0].engine} />}><span id="ideas">Ideas across your notes</span></SectionTitle>
              {insights.length ? (
                <ul className="divide-y divide-line">
                  {insights.slice(0, 3).map((i) => (
                    <li key={i.id} className="flex gap-2 py-3 first:pt-0">
                      <div className="min-w-0 flex-1">
                        <p>{i.text}</p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs">{i.noteIds.filter((id) => data.notes[id]).slice(0, 3).map((id) => <Link key={id} href={`/notes/${id}`} className="text-cyan-text hover:underline">{data.notes[id]!.title || "Untitled"}</Link>)}</p>
                      </div>
                      <IconButton label="Dismiss idea" onClick={() => dismissInsight(i.id)}><X /></IconButton>
                    </li>
                  ))}
                </ul>
              ) : <Quiet>Run Knowledge Fusion to look for ideas that several notes share.</Quiet>}
            </section>
            <section aria-labelledby="map">
              <SectionTitle action={<Link href="/graph" className="text-sm text-violet-text hover:underline">Open graph</Link>}><span id="map">How it connects</span></SectionTitle>
              <div className="panel overflow-hidden"><MiniGraph className="h-56" /></div>
              {recentLinks[0] && <p className="mt-2 text-sm text-muted">Newest: {data.notes[recentLinks[0].sourceNoteId]!.title} and {data.notes[recentLinks[0].targetNoteId]!.title}{recentLinks[0].sharedConcepts[0] && <> share <span className="text-cyan-text">{recentLinks[0].sharedConcepts[0].toLowerCase()}</span></>}.</p>}
            </section>
            <section aria-labelledby="upcoming">
              <SectionTitle action={<Link href="/tasks" className="text-sm text-violet-text hover:underline">All tasks</Link>}><span id="upcoming">Coming up</span></SectionTitle>
              {upcoming.length ? (
                <ul>
                  {upcoming.slice(0, 5).map((t) => (
                    <li key={t.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                      <Checkbox label={`Complete ${t.title}`} checked={false} onChange={() => updateTask(t.id, { status: "done" })} />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      {t.dueDate && <span className={cn("shrink-0 text-xs", dayDiff(t.dueDate, now) < 0 ? "text-danger" : dayDiff(t.dueDate, now) === 0 ? "text-warn" : "text-faint")}>{formatDue(t.dueDate, now)}</span>}
                    </li>
                  ))}
                </ul>
              ) : <Quiet>No open tasks. Fusion suggests some when your notes mention them.</Quiet>}
            </section>
            <section aria-labelledby="next">
              <SectionTitle><span id="next">Good next steps</span></SectionTitle>
              {actions.length ? <ul className="space-y-1.5">{actions.slice(0, 4).map((a) => <li key={a.text}><Button className="w-full justify-start font-normal" onClick={a.run}>{a.text}</Button></li>)}</ul> : <Quiet>Nothing is waiting on you.</Quiet>}
            </section>
          </div>

          <section aria-labelledby="recent" className="mt-9">
            <SectionTitle action={<Link href="/notes" className="text-sm text-violet-text hover:underline">All notes</Link>}><span id="recent">Recent notes</span></SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{notes.slice(0, 6).map((n) => <NoteCard key={n.id} note={n} />)}</div>
          </section>
        </>
      )}
    </Page>
  );
}
