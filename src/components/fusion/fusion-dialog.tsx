"use client";
import { ListChecks, RefreshCw, Waypoints } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Engine } from "@/types";
import { fuseNote, fuseWorkspace, needsAnalysis } from "@/lib/ai/client";
import { errorMessage, isAbort, plural } from "@/lib/utils";
import { liveNotes, useData, useNoteConnections } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { ConnectionItem } from "../notes/connection-item";
import { SuggestedTask } from "../tasks/suggested-task";
import { Chip, EngineLabel, Notice, Skeleton } from "../ui/bits";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";

const close = () => setUi({ fusion: null });

function useRun<T>(task: (signal: AbortSignal, force: boolean) => Promise<T>) {
  const [state, setState] = useState<{ result: T | null; error: string | null; busy: boolean }>({ result: null, error: null, busy: true });
  const controller = useRef<AbortController | null>(null);
  const run = useCallback(async (force: boolean) => {
    controller.current?.abort();
    const own = (controller.current = new AbortController());
    setState({ result: null, error: null, busy: true });
    try {
      const result = await task(own.signal, force);
      if (!own.signal.aborted) setState({ result, error: null, busy: false });
    } catch (e) {
      if (!own.signal.aborted && !isAbort(e)) setState({ result: null, error: errorMessage(e), busy: false });
    }
  }, [task]);
  useEffect(() => {
    // Deferred one tick so React's development double-mount does not run it twice.
    const t = setTimeout(() => void run(false), 0);
    return () => {
      clearTimeout(t);
      controller.current?.abort();
    };
  }, [run]);
  return { ...state, run };
}

function NoteFusion({ noteId }: { noteId: string }) {
  const router = useRouter();
  const data = useData();
  const note = data.notes[noteId];
  const task = useCallback((signal: AbortSignal, force: boolean) => fuseNote(noteId, { signal, force }), [noteId]);
  const { result, error, busy, run } = useRun<{ runId: string; engine: Engine; cached: boolean }>(task);
  const connections = useNoteConnections(noteId);
  const analysis = data.analyses[noteId];
  const tasks = Object.values(data.tasks).filter((t) => t.sourceNoteId === noteId && t.status === "suggested");
  const insight = Object.values(data.insights).find((i) => i.noteIds[0] === noteId && !i.dismissed);
  const go = (path: string) => {
    close();
    router.push(path);
  };

  return (
    <Dialog open onOpenChange={(v) => !v && close()} className="max-w-2xl" title="Knowledge Fusion" description={note ? `Reading “${note.title || "Untitled"}” against the rest of your workspace.` : undefined}
      footer={result && <>
        <Button variant="ghost" size="sm" className="mr-auto" onClick={() => void run(true)}><RefreshCw />Run again</Button>
        {tasks.length > 0 && <Button onClick={() => go("/tasks")}><ListChecks />Open tasks</Button>}
        <Button variant="primary" onClick={() => go(`/graph?focus=${noteId}${result.runId ? `&run=${result.runId}` : ""}`)}><Waypoints />Show in graph</Button>
      </>}>
      {busy && (
        <div role="status" className="space-y-4 py-2">
          <p className="text-cyan-text animate-breathe">Finding the summary, concepts, tasks and connections…</p>
          <Skeleton className="h-14" /><div className="flex gap-2"><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-32" /><Skeleton className="h-6 w-20" /></div><Skeleton className="h-24" />
          <Button size="sm" variant="ghost" onClick={close}>Cancel</Button>
        </div>
      )}
      {error && <Notice tone="danger" className="flex items-center gap-3"><span className="flex-1">{error}</span><Button size="sm" onClick={() => void run(true)}><RefreshCw />Try again</Button></Notice>}
      {result && analysis && (
        <div className="space-y-6 animate-fade">
          <section aria-labelledby="fu-summary">
            <div className="mb-1 flex items-center gap-2"><h3 id="fu-summary" className="font-semibold">Summary</h3><EngineLabel engine={analysis.engine} />{result.cached && <span className="text-xs text-faint">Unchanged since the last run</span>}</div>
            <p className="text-lg text-muted">{analysis.summary}</p>
          </section>
          {analysis.concepts.length > 0 && <section aria-labelledby="fu-concepts"><h3 id="fu-concepts" className="mb-1.5 font-semibold">Concepts</h3><div className="flex flex-wrap gap-1.5">{analysis.concepts.map((c) => <Chip key={c.name} tone="cyan" className="px-2 py-1">{c.name}</Chip>)}</div></section>}
          <section aria-labelledby="fu-connections">
            <h3 id="fu-connections" className="font-semibold">{connections.length ? plural(connections.length, "connected note") : "Connected notes"}</h3>
            {connections.length ? connections.map((c, i) => <ConnectionItem key={c.id} connection={c} from={noteId} defaultOpen={i === 0} />) : <p className="mt-1 text-muted">Nothing else in this workspace shares enough with this note yet.</p>}
          </section>
          {insight && <section aria-labelledby="fu-insight" className="rounded-xl bg-cyan-soft px-4 py-3"><h3 id="fu-insight" className="font-semibold">Across your notes</h3><p className="mt-0.5">{insight.text}</p></section>}
          {tasks.length > 0 && <section aria-labelledby="fu-tasks"><h3 id="fu-tasks" className="font-semibold">Suggested tasks</h3><p className="text-sm text-muted">Accept the ones you want on your list.</p>{tasks.map((t) => <SuggestedTask key={t.id} task={t} />)}</section>}
          {analysis.openQuestions.length > 0 && <section aria-labelledby="fu-questions"><h3 id="fu-questions" className="font-semibold">Unanswered questions</h3><ul className="mt-1 space-y-1.5 text-muted">{analysis.openQuestions.map((q) => <li key={q}>{q}</li>)}</ul></section>}
        </div>
      )}
    </Dialog>
  );
}

function WorkspaceFusion() {
  const router = useRouter();
  const data = useData();
  const [progress, setProgress] = useState<{ done: number; total: number; title: string } | null>(null);
  const task = useCallback((signal: AbortSignal) => fuseWorkspace({ signal, onProgress: (done, total, title) => setProgress({ done, total, title }) }), []);
  const { result, error, busy, run } = useRun<{ analyzed: number; insights: number }>(task);
  const pending = useNoteConnections().filter((c) => c.status === "suggested");
  const insights = Object.values(data.insights).filter((i) => !i.dismissed).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const left = liveNotes(data.notes).filter(needsAnalysis).length;
  const go = (path: string) => {
    close();
    router.push(path);
  };
  return (
    <Dialog open onOpenChange={(v) => !v && close()} className="max-w-2xl" title="Knowledge Fusion" description="Checks every note that changed, then looks for ideas they share."
      footer={result && <Button variant="primary" onClick={() => go("/graph")}><Waypoints />Open the graph</Button>}>
      {busy && (
        <div role="status" className="space-y-3 py-2">
          <p className="text-cyan-text">{progress?.total ? `Reading “${progress.title}” (${progress.done + 1} of ${progress.total})` : "Checking which notes changed…"}</p>
          {progress && progress.total > 0 && <div className="h-1 overflow-hidden rounded-full bg-hover"><div className="h-full origin-left bg-cyan transition-transform" style={{ transform: `scaleX(${progress.done / progress.total})` }} /></div>}
          <Button size="sm" variant="ghost" onClick={close}>Cancel</Button>
        </div>
      )}
      {error && <Notice tone="danger" className="flex items-center gap-3"><span className="flex-1">{error}{left ? ` ${plural(left, "note")} still to check.` : ""}</span><Button size="sm" onClick={() => void run(false)}><RefreshCw />Continue</Button></Notice>}
      {result && (
        <div className="space-y-6 animate-fade">
          <p className="text-lg text-muted">{result.analyzed ? `Analyzed ${plural(result.analyzed, "changed note")}.` : "Every note was already up to date."} {result.insights ? `Found ${plural(result.insights, "new idea")} shared across notes.` : "No new shared ideas this time."}</p>
          {insights.length > 0 && <section aria-labelledby="fw-insights"><div className="mb-1 flex items-center gap-2"><h3 id="fw-insights" className="font-semibold">Across your notes</h3><EngineLabel engine={insights[0]!.engine} /></div><ul className="space-y-2.5">{insights.map((i) => <li key={i.id}>{i.text}<span className="block text-xs text-faint">{i.noteIds.flatMap((id) => data.notes[id]?.title ?? []).join(", ")}</span></li>)}</ul></section>}
          {pending.length > 0 && <section aria-labelledby="fw-links"><h3 id="fw-links" className="font-semibold">{plural(pending.length, "connection")} to review</h3>{pending.slice(0, 8).map((c) => <ConnectionItem key={c.id} connection={c} />)}</section>}
        </div>
      )}
    </Dialog>
  );
}

export const FusionDialog = ({ target }: { target: string }) => (target === "workspace" ? <WorkspaceFusion /> : <NoteFusion key={target} noteId={target} />);
