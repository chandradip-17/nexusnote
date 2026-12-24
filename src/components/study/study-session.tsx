"use client";
import { Check, CircleCheck, CircleX, FileText, GraduationCap, Play, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Card } from "@/types";
import { describeInterval, type Grade } from "@/lib/study/spacing";
import { cn, plural } from "@/lib/utils";
import { reviewCard } from "@/stores/actions";
import { useData } from "@/stores/selectors";
import { revealSource } from "../rich-text";
import { Page } from "../shell/page";
import { Chip, Empty, EngineLabel } from "../ui/bits";
import { Button } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Kbd } from "../ui/tooltip";

const GRADES: { grade: Grade; label: string }[] = [{ grade: "again", label: "Missed it" }, { grade: "hard", label: "Hard" }, { grade: "good", label: "Got it" }, { grade: "easy", label: "Easy" }];

function Source({ card }: { card: Card }) {
  const note = useData().notes[card.sourceNoteId ?? ""];
  if (!note || note.deletedAt) return null;
  return (
    <div className="mt-4 border-l-2 border-cyan/50 pl-3 text-sm text-muted">
      {card.sourceQuote && <p>{card.sourceQuote}</p>}
      <Link href={`/notes/${note.id}`} onClick={() => card.sourceQuote && revealSource({ noteId: note.id, quote: card.sourceQuote })} className="mt-1 inline-flex items-center gap-1.5 rounded text-cyan-text hover:underline"><FileText className="size-3.5" aria-hidden />{note.title || "Untitled"}</Link>
    </div>
  );
}

function Question({ card, onDone }: { card: Card; onDone: (correct: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const quiz = card.kind === "quiz" && card.options !== null && card.answerIndex !== null;
  const right = picked === card.answerIndex;

  const grade = (g: Grade) => {
    reviewCard(card, g);
    onDone(g !== "again");
  };
  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    reviewCard(card, i === card.answerIndex ? "good" : "again");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || /^(TEXTAREA|INPUT)$/.test(target.tagName) || document.querySelector('[role="dialog"][data-state="open"]')) return;
      const n = Number(e.key);
      if (quiz) {
        if (n >= 1 && n <= card.options!.length) pick(n - 1);
        else if (e.key === "Enter" && picked !== null && target.tagName !== "BUTTON" && target.tagName !== "A") onDone(right);
      } else if (!open && e.key === " " && target.tagName !== "BUTTON") {
        e.preventDefault();
        setOpen(true);
      } else if (open && n >= 1 && n <= 4) grade(GRADES[n - 1]!.grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="panel p-5 sm:p-7 animate-fade">
      <p className="text-sm text-faint">{quiz ? "Quiz" : "Flashcard"}</p>
      <h2 className="mt-1 text-xl font-semibold text-balance">{card.front}</h2>
      {quiz ? (
        <>
          <ol className="mt-5 space-y-2">
            {card.options!.map((option, i) => {
              const state = picked === null ? null : i === card.answerIndex ? "right" : i === picked ? "wrong" : "rest";
              return (
                <li key={i}>
                  <button type="button" disabled={picked !== null} onClick={() => pick(i)} className={cn("flex w-full items-center gap-3 rounded-lg border border-line px-3.5 py-2.5 text-left transition-colors enabled:hover:border-violet enabled:hover:bg-hover", state === "right" && "border-ok bg-ok-soft", state === "wrong" && "border-danger bg-danger-soft", state === "rest" && "text-faint")}>
                    <span aria-hidden className="w-4 text-sm text-faint tabular-nums">{i + 1}</span><span className="min-w-0 flex-1">{option}</span>
                    {state === "right" && <span className="flex items-center gap-1 text-sm text-ok"><Check className="size-4" aria-hidden />Correct answer</span>}
                    {state === "wrong" && <span className="flex items-center gap-1 text-sm text-danger"><X className="size-4" aria-hidden />Your answer</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          {picked !== null && (
            <div className="mt-4" role="status">
              <p className={cn("flex items-center gap-1.5 font-semibold", right ? "text-ok" : "text-danger")}>{right ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}{right ? "Correct" : "Not quite"}</p>
              {card.explanation && <p className="mt-1 text-muted">{card.explanation}</p>}
              <Source card={card} />
              <Button variant="primary" className="mt-5" autoFocus onClick={() => onDone(right)}>Continue</Button>
            </div>
          )}
        </>
      ) : !open ? (
        <>
          <label htmlFor={`recall-${card.id}`} className="mt-5 block text-sm text-muted">Answer from memory first. Writing it down helps, and isn&apos;t saved.</label>
          <textarea id={`recall-${card.id}`} rows={3} className="field mt-1.5" />
          <Button variant="primary" className="mt-4" onClick={() => setOpen(true)}>Show answer <Kbd>Space</Kbd></Button>
        </>
      ) : (
        <div className="animate-fade">
          <p className="mt-4 border-t border-line pt-4 text-lg" role="status">{card.back}</p>
          {card.explanation && <p className="mt-2 text-muted">{card.explanation}</p>}
          <Source card={card} />
          <p className="mt-6 mb-2 text-sm text-muted">How well did you know it?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {GRADES.map(({ grade: g, label }) => <Button key={g} className="h-auto flex-col gap-0 py-2" onClick={() => grade(g)}>{label}<span className="text-xs font-normal text-faint">again in {describeInterval(card, g)}</span></Button>)}
          </div>
        </div>
      )}
    </div>
  );
}

function Runner({ queue, onExit }: { queue: string[]; onExit: () => void }) {
  const { cards } = useData();
  const [ids, setIds] = useState(queue);
  const [at, setAt] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [correct, setCorrect] = useState(0);
  const card = cards[ids[at] ?? ""];
  const restart = (next: string[]) => {
    setIds(next);
    setAt(0);
    setMissed([]);
    setCorrect(0);
  };
  if (!card) {
    const total = correct + missed.length;
    return (
      <div className="panel p-7 text-center animate-fade">
        <CircleCheck className="mx-auto size-8 text-ok" strokeWidth={1.5} aria-hidden />
        <h2 className="mt-3 text-xl font-semibold">{missed.length ? `${correct} of ${total} correct` : `All ${total} correct`}</h2>
        <p className="mt-1 text-muted">{missed.length ? "The ones you missed come back in 10 minutes, or you can go over them now." : "Each card returns after a longer gap."}</p>
        <div className="mt-5 flex justify-center gap-2">{missed.length > 0 && <Button variant="primary" onClick={() => restart(missed)}><RotateCcw />Go over {plural(missed.length, "missed card")}</Button>}<Button onClick={onExit}>Finish</Button></div>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-3 flex items-center gap-3 text-sm text-muted">
        <span className="tabular-nums">{at + 1} of {ids.length}</span>
        <div role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={ids.length} aria-valuenow={at} className="h-1 flex-1 overflow-hidden rounded-full bg-hover"><div className="h-full origin-left bg-violet transition-transform duration-200" style={{ transform: `scaleX(${at / ids.length})` }} /></div>
        <Button size="sm" variant="ghost" onClick={onExit}>End session</Button>
      </div>
      <Question key={`${card.id}-${at}`} card={card} onDone={(ok) => { if (ok) setCorrect(correct + 1); else setMissed([...missed, card.id]); setAt(at + 1); }} />
    </div>
  );
}

/** One saved set, or every due card when the id is "due". */
export function StudySession({ id }: { id: string }) {
  const data = useData();
  const all = id === "due";
  const set = data.studySets[id];
  const [now] = useState(() => new Date().toISOString());
  const cards = useMemo(() => Object.values(data.cards).filter((c) => all || c.setId === id).sort((a, b) => a.dueAt.localeCompare(b.dueAt)), [data.cards, id, all]);
  const [queue, setQueue] = useState<string[] | null>(() => (all ? cards.filter((c) => c.dueAt <= now).map((c) => c.id) : null));
  const [filter, setFilter] = useState<"all" | "flashcard" | "quiz">("all");
  const crumbs = [{ label: "Study", href: "/study" }, { label: all ? "Due cards" : set?.title ?? "Study set" }];

  if (queue?.length) return <Page crumbs={crumbs} className="max-w-2xl"><Runner queue={queue} onExit={() => setQueue(all ? [] : null)} /></Page>;
  if (all || !set) {
    return <Page crumbs={crumbs}><Empty icon={GraduationCap} title={all ? "You're caught up" : "This study set doesn't exist"} body={all ? "Cards come back just before you'd forget them." : "It may have been deleted, or it belongs to another workspace."}><Button asChild variant="primary"><Link href="/study">Back to study</Link></Button></Empty></Page>;
  }
  const due = cards.filter((c) => c.dueAt <= now);
  const quiz = cards.filter((c) => c.kind === "quiz");
  const shown = cards.filter((c) => filter === "all" || c.kind === filter);
  const reviews = Object.values(data.reviews).filter((r) => r.setId === id);
  const start = (list: Card[]) => setQueue(list.map((c) => c.id));
  return (
    <Page crumbs={crumbs} className="max-w-3xl">
      <div className="flex items-center gap-2"><h1 className="text-2xl font-semibold">{set.title}</h1><EngineLabel engine={set.engine} /></div>
      <p className="mt-1 text-muted">From {set.noteIds.filter((n) => data.notes[n]).map((n, i) => <span key={n}>{i > 0 && ", "}<Link href={`/notes/${n}`} className="text-cyan-text hover:underline">{data.notes[n]!.title || "Untitled"}</Link></span>)}.{reviews.length > 0 && ` You've answered ${plural(reviews.length, "time")}, ${reviews.filter((r) => r.correct).length} correctly.`}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => start(due.length ? due : cards)}><Play />{due.length ? `Study ${plural(due.length, "due card")}` : "Study all again"}</Button>
        {quiz.length > 0 && <Button onClick={() => start(quiz)}>Take the quiz</Button>}
      </div>
      <div className="mt-8 mb-2 flex items-center justify-between gap-3"><h2 className="font-semibold">Cards</h2>{quiz.length > 0 && quiz.length < cards.length && <Segmented label="Which cards" value={filter} onChange={setFilter} items={[{ value: "all", label: "All" }, { value: "flashcard", label: "Flashcards" }, { value: "quiz", label: "Quiz" }]} />}</div>
      <ul className="divide-y divide-line border-y border-line">
        {shown.map((c) => (
          <li key={c.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-hover"><span className="min-w-0 flex-1 font-medium">{c.front}</span>{c.dueAt <= now ? <Chip tone="violet">Due</Chip> : <Chip>{plural(c.intervalDays, "day")}</Chip>}</summary>
              <div className="px-2 pb-4"><p>{c.back}</p>{c.explanation && <p className="mt-1 text-sm text-muted">{c.explanation}</p>}<Source card={c} /></div>
            </details>
          </li>
        ))}
      </ul>
    </Page>
  );
}
