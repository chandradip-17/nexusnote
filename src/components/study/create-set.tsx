"use client";
import { GraduationCap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { generateStudySet } from "@/lib/ai/client";
import { errorMessage, isAbort, plural } from "@/lib/utils";
import { saveStudySet } from "@/stores/actions";
import { useLiveNotes } from "@/stores/selectors";
import { useLiveAI } from "@/stores/ui";
import { EngineLabel, Notice } from "../ui/bits";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/controls";
import { Dialog } from "../ui/dialog";
import { Select } from "../ui/menu";

const MAX_NOTES = 8;
const counts = [4, 8, 12, 16].map((n) => ({ value: String(n), label: String(n) }));

export function CreateSet({ initial, onClose }: { initial: string | null; onClose: () => void }) {
  const router = useRouter();
  const notes = useLiveNotes();
  const live = useLiveAI();
  const [chosen, setChosen] = useState<string[]>(initial ? [initial] : []);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState("8");
  const [quiz, setQuiz] = useState("4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const visible = notes.filter((n) => n.title.toLowerCase().includes(query.trim().toLowerCase()));

  const create = async () => {
    controller.current = new AbortController();
    setBusy(true);
    setError("");
    try {
      const source = notes.filter((n) => chosen.includes(n.id));
      const { output, engine } = await generateStudySet(source, { flashcards: Number(cards), quiz: Number(quiz) }, controller.current.signal);
      if (!output.cards.length) throw new Error("These notes don't have enough facts to make cards from. Add some detail, or choose more notes.");
      router.push(`/study/${saveStudySet(output, source.map((n) => n.id), engine).id}`);
    } catch (e) {
      if (!isAbort(e)) setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title="New study set" description="Cards are written only from the notes you choose, and each one links back to its source."
      footer={<><span className="mr-auto"><EngineLabel engine={live ? "claude" : "simulated"} /></span><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!chosen.length} onClick={() => void create()}><GraduationCap />Create set</Button></>}>
      <label htmlFor="set-search" className="text-sm font-medium">Notes to study</label>
      <input id="set-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a note" className="field mt-1.5" />
      <ul className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-line p-1">
        {visible.map((n) => {
          const on = chosen.includes(n.id);
          return <li key={n.id}><label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-hover"><Checkbox label={n.title || "Untitled"} checked={on} onChange={(v) => setChosen(v ? [...chosen, n.id].slice(0, MAX_NOTES) : chosen.filter((x) => x !== n.id))} /><span className="truncate">{n.title || "Untitled"}</span></label></li>;
        })}
        {!visible.length && <li className="px-2 py-4 text-sm text-muted">{notes.length ? "No notes match." : "Write a note first, then make cards from it."}</li>}
      </ul>
      <p className="mt-1.5 text-xs text-faint">{plural(chosen.length, "note")} chosen, up to {MAX_NOTES}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div><label htmlFor="n-cards" className="text-sm font-medium">Flashcards, up to</label><Select id="n-cards" label="Flashcards, up to" value={cards} onChange={setCards} options={counts} className="mt-1.5 h-9 w-full" /></div>
        <div><label htmlFor="n-quiz" className="text-sm font-medium">Quiz questions, up to</label><Select id="n-quiz" label="Quiz questions, up to" value={quiz} onChange={setQuiz} options={[{ value: "0", label: "None" }, ...counts]} className="mt-1.5 h-9 w-full" /></div>
      </div>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
    </Dialog>
  );
}
