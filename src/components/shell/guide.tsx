"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { GUIDE_NOTE } from "@/lib/demo/links";
import { createNote, findNoteByTitle, resolveTitle } from "@/stores/actions";
import { sendMessage } from "@/stores/chat";

import { setUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { Button, IconButton } from "../ui/button";

const QUESTION = "How does our technical architecture support the business strategy?";
const guideNoteId = () => findNoteByTitle(GUIDE_NOTE.title)?.id ?? createNote({ title: GUIDE_NOTE.title, content: markdownToDoc(GUIDE_NOTE.markdown, resolveTitle), tags: ["product", "ideas"] }).id;

interface Step {
  title: string;
  body: string;
  action: string;
  run: (go: (path: string) => void) => void;
}
const STEPS: Step[] = [
  { title: "Everything in one place", body: "This is Cairn, a fictional startup. Every number on the dashboard is counted from them.", action: "Open the dashboard", run: (go) => go("/dashboard") },
  { title: "Capture a messy idea", body: "Here's a brainstorm written in a hurry: half ideas, half to-dos. No tidying needed.", action: "Add the brainstorm", run: (go) => go(`/notes/${guideNoteId()}`) },
  { title: "Run Knowledge Fusion", body: "Fusion pulls out the summary, concepts, tasks and open questions, then finds which notes belong together and says why.", action: "Run Fusion on it", run: (go) => { const id = guideNoteId(); go(`/notes/${id}`); setUi({ fusion: id }); } },
  {
    title: "See it join the graph", body: "The new note now has its own threads. Select a line to read the reason for a connection.", action: "Show it in the graph",
    run: (go) => {
      const id = guideNoteId();
      const run = Object.values(useWorkspace.getState().data.connections).filter((c) => (c.sourceNoteId === id || c.targetNoteId === id) && c.runId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.runId;
      go(`/graph?focus=${id}${run ? `&run=${run}` : ""}`);
    },
  },
  { title: "Ask across every note", body: `“${QUESTION}” The answer draws on several notes, and each citation opens its passage.`, action: "Ask the question", run: (go) => go(`/assistant?chat=${sendMessage(QUESTION, { sessionId: null, noteId: null })}`) },
  { title: "Turn it into action", body: "Accept a suggested task and watch it land on the board. Nothing joins your list without your say.", action: "Open the board", run: (go) => go("/tasks?view=board") },
];

/** Docked under the page instead of floating, so it never covers what it describes. */
export function Guide({ step }: { step: number }) {
  const router = useRouter();
  const [done, setDone] = useState<number | null>(null);
  const current = STEPS[step] ?? STEPS[0]!;
  const last = step === STEPS.length - 1;
  const end = () => setUi({ guideStep: null, guideDismissed: true });
  const next = () => (last ? end() : setUi({ guideStep: step + 1 }));
  const acted = done === step;
  return (
    <section aria-label="Guided tour" className="no-print shrink-0 border-t border-violet/40 bg-raised px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-72" aria-live="polite">
          <h2 className="font-semibold">{current.title} <span className="ml-1 text-sm font-normal text-faint tabular-nums">{step + 1} of {STEPS.length}</span></h2>
          <p className="text-sm text-muted">{current.body}</p>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          {step > 0 && <Button size="sm" variant="ghost" onClick={() => setUi({ guideStep: step - 1 })}>Back</Button>}
          <Button size="sm" variant={acted ? "secondary" : "primary"} onClick={() => { current.run(router.push); setDone(step); }}>{current.action}</Button>
          <Button size="sm" variant={acted ? "primary" : "secondary"} onClick={next}>{last ? "Finish" : "Next"}</Button>
          <IconButton label="End the tour" className="max-sm:ml-auto" onClick={end}><X /></IconButton>
        </div>
      </div>
    </section>
  );
}
