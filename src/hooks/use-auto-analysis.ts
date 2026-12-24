"use client";
import { useEffect } from "react";
import { fuseNote, needsAnalysis } from "@/lib/ai/client";
import { wordCount } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";

const IDLE_MS = 12_000;
const MIN_WORDS = 40;

/** Re-analyses a note once editing has paused. Results arrive as suggestions only. */
export function useAutoAnalysis() {
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const tried = new Set<string>();
    const unsubscribe = useWorkspace.subscribe((state, previous) => {
      if (state.data.notes === previous.data.notes || state.meta.id !== previous.meta.id || previous.status !== "ready") return;
      if (!useUi.getState().autoAnalyze) return;
      for (const [id, note] of Object.entries(state.data.notes)) {
        const before = previous.data.notes[id];
        if (before === note || (before && before.text === note.text && before.title === note.title)) continue;
        clearTimeout(timers.get(id));
        timers.set(id, setTimeout(() => {
          timers.delete(id);
          const current = useWorkspace.getState().data.notes[id];
          const key = `${id}:${current?.updatedAt}`;
          // The Fusion dialog runs its own analysis, and one failure is not retried until the note changes.
          if (!current || current.deletedAt || wordCount(current.text) < MIN_WORDS || !needsAnalysis(current) || useUi.getState().fusion || tried.has(key)) return;
          tried.add(key);
          fuseNote(id).catch(() => undefined);
        }, IDLE_MS));
      }
    });
    return () => {
      unsubscribe();
      timers.forEach(clearTimeout);
    };
  }, []);
}
