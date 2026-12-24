"use client";
import { GraduationCap, Play, Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { StudySet } from "@/types";
import { plural, timeAgo } from "@/lib/utils";
import { deleteStudySet } from "@/stores/actions";
import { useData } from "@/stores/selectors";
import { Page } from "../shell/page";
import { Chip, Empty, EngineLabel, Skeleton } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Confirm } from "../ui/dialog";
import { CreateSet } from "./create-set";

const ProgressChart = dynamic(() => import("./progress-chart").then((m) => m.ProgressChart), { ssr: false, loading: () => <Skeleton className="h-52" /> });

export function StudyView() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useData();
  const from = params.get("note");
  const [creating, setCreating] = useState(from !== null);
  const [removing, setRemoving] = useState<StudySet | null>(null);
  const [now] = useState(() => new Date());
  const sets = Object.values(data.studySets).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cards = Object.values(data.cards);
  const reviews = Object.values(data.reviews);
  const due = cards.filter((c) => c.dueAt <= now.toISOString());
  const correct = reviews.filter((r) => r.correct).length;

  return (
    <Page crumbs={[{ label: "Study" }]} actions={<Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />New set</Button>}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Study</h1>
          <p className="mt-0.5 text-muted">{!cards.length ? "Turn notes into cards and learn them over time." : due.length ? `${plural(due.length, "card")} due now.` : "Nothing is due. Cards come back just before you'd forget them."}{reviews.length > 0 && ` ${Math.round((correct / reviews.length) * 100)}% correct over ${plural(reviews.length, "answer")}.`}</p>
        </div>
        {due.length > 0 && <Button asChild variant="primary"><Link href="/study/due"><Play />Study due cards</Link></Button>}
      </div>
      {sets.length ? (
        <>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {sets.map((s) => {
              const own = cards.filter((c) => c.setId === s.id);
              const waiting = own.filter((c) => c.dueAt <= now.toISOString()).length;
              const quiz = own.filter((c) => c.kind === "quiz").length;
              return (
                <li key={s.id} className="group relative flex items-center gap-3 rounded-lg px-2 py-3.5 transition-colors hover:bg-hover">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold"><Link href={`/study/${s.id}`} className="after:absolute after:inset-0">{s.title}</Link></h2>
                    <p className="text-sm text-muted">{plural(own.length - quiz, "flashcard")}, {plural(quiz, "quiz question")}. Made {timeAgo(s.createdAt)}.</p>
                  </div>
                  <EngineLabel engine={s.engine} className="max-sm:hidden" />
                  {waiting > 0 ? <Chip tone="violet">{waiting} due</Chip> : <Chip>Up to date</Chip>}
                  <IconButton label={`Delete ${s.title}`} className="relative z-10" onClick={() => setRemoving(s)}><Trash2 /></IconButton>
                </li>
              );
            })}
          </ul>
          <section className="mt-9" aria-label="Progress">{reviews.length ? <ProgressChart reviews={reviews} now={now} /> : <p className="text-sm text-muted">Your progress shows up here after the first session.</p>}</section>
        </>
      ) : <Empty icon={GraduationCap} title="No study sets yet" body="Choose some notes. You get flashcards and quiz questions with a link to where each answer came from."><Button variant="primary" onClick={() => setCreating(true)}><Plus />New set</Button></Empty>}
      {creating && <CreateSet initial={from && data.notes[from] ? from : null} onClose={() => { setCreating(false); if (from) router.replace("/study"); }} />}
      <Confirm open={removing !== null} onOpenChange={(v) => !v && setRemoving(null)} title={`Delete “${removing?.title}”?`} body="Its cards and your answers go too. This can't be undone." action="Delete set" onConfirm={() => removing && deleteStudySet(removing.id)} />
    </Page>
  );
}
