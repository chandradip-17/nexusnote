"use client";
import { CircleStop, Mic, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { markdownToDoc, textToDoc } from "@/lib/content/from-markdown";
import { keyPoints, summarize } from "@/lib/ai/local/summarize";
import { suggestTitle } from "@/lib/ai/local/meeting";
import { extractTasks } from "@/lib/ai/local/tasks";
import { transcribe } from "@/lib/ai/client";
import { SAMPLE_TRANSCRIPT } from "@/lib/demo/links";
import { useRecorder } from "@/hooks/use-recorder";
import { errorMessage, isAbort, wordCount } from "@/lib/utils";
import { createNote } from "@/stores/actions";
import { useUi } from "@/stores/ui";
import { Notice } from "../ui/bits";
import { Button } from "../ui/button";
import type { CaptureProps } from "./capture-dialog";
import { CreateButtons, tagsFor } from "./shared";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** A spoken note, tidied into sections. The full transcript stays underneath. */
function structure(text: string) {
  if (wordCount(text) < 60) return textToDoc(text);
  const tasks = extractTasks(text).map((t) => `- [ ] ${t.title}`);
  return markdownToDoc([`## Summary\n${summarize(text, 2)}`, `## Key points\n${keyPoints(text, 5).map((p) => `- ${p}`).join("\n")}`, tasks.length ? `## Action items\n${tasks.join("\n")}` : "", `## Transcript\n${text}`].filter(Boolean).join("\n\n"));
}

export function VoiceCapture({ onCreated }: CaptureProps) {
  const rec = useRecorder();
  const canTranscribe = useUi((s) => s.server.transcription);
  const [text, setText] = useState("");
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const { audio } = rec;
  const active = rec.status === "recording" || rec.status === "paused";

  const run = async () => {
    if (!audio) return;
    controller.current = new AbortController();
    setBusy(true);
    setError("");
    try {
      setText(await transcribe(audio.blob, controller.current.signal));
      setSample(false);
    } catch (e) {
      if (!isAbort(e)) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const create = (fuse: boolean) => {
    const title = sample ? "Private beta planning (sample transcript)" : suggestTitle(text);
    onCreated(createNote({ title, content: structure(text), tags: tagsFor(title, text), source: "voice" }).id, fuse);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center rounded-xl border border-line bg-bg px-6 py-7 text-center">
        <div className="relative grid size-20 place-items-center">
          <span aria-hidden className="absolute inset-0 rounded-full bg-violet-soft transition-transform duration-100" style={{ transform: `scale(${1 + rec.level * 0.5})` }} />
          {rec.status === "idle" || rec.status === "asking" || rec.status === "done"
            ? <button type="button" aria-label={audio ? "Record again" : "Start recording"} disabled={rec.status === "asking"} onClick={() => { setText(""); void rec.start(); }} className="relative grid size-14 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover disabled:opacity-60">{audio ? <RotateCcw className="size-5" /> : <Mic className="size-6" />}</button>
            : <button type="button" aria-label="Stop recording" onClick={rec.stop} className="relative grid size-14 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover"><CircleStop className="size-6" /></button>}
        </div>
        <p className="mt-3 text-2xl font-semibold tabular-nums" role="timer">{clock(rec.seconds)}</p>
        <p role="status" className="text-sm text-muted">{{ idle: "Press the microphone to start", asking: "Allow microphone access in your browser", recording: "Recording", paused: "Paused", done: "Recording finished" }[rec.status]}</p>
        {active && <Button size="sm" className="mt-3" onClick={rec.status === "paused" ? rec.resume : rec.pause}>{rec.status === "paused" ? <><Play />Resume</> : <><Pause />Pause</>}</Button>}
        {audio && <audio controls src={audio.url} className="mt-4 w-full max-w-sm" aria-label="Your recording" />}
      </div>
      {(rec.error || error) && <Notice tone="danger">{rec.error || error}</Notice>}
      {!active && (
        <>
          {audio && canTranscribe && !text && <Button variant="ai" className="w-full" busy={busy} onClick={() => void run()}>Transcribe recording</Button>}
          {!canTranscribe && !text && <Notice>Transcription isn&apos;t configured here. {audio ? "Play the recording back and type it up below, or" : "You can still record, play back and type it up, or"} <button type="button" className="rounded font-medium text-violet-text hover:underline" onClick={() => { setText(SAMPLE_TRANSCRIPT); setSample(true); }}>use a sample transcript</button> to see the rest of the flow.</Notice>}
          {(audio || text) && (
            <div>
              <label htmlFor="v-text" className="text-sm font-medium">Transcript</label>
              <textarea id="v-text" rows={7} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) setSample(false); }} className="field mt-1.5 max-h-[35vh] resize-y" placeholder="What was said" />
              {sample && <p className="mt-1 text-xs text-warn">This is a fictional sample, not a transcript of your recording.</p>}
              <CreateButtons disabled={!text.trim()} onCreate={create} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
