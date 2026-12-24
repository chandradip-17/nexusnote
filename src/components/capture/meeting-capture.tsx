"use client";
import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Engine } from "@/types";
import { processMeeting } from "@/lib/ai/client";
import { meetingMarkdown } from "@/lib/ai/local/meeting";
import type { MeetingOutput } from "@/lib/ai/schemas";
import { markdownToDoc, textToDoc } from "@/lib/content/from-markdown";
import { SAMPLE_TRANSCRIPT } from "@/lib/demo/links";
import { errorMessage, isAbort } from "@/lib/utils";
import { createNote, suggestTasks } from "@/stores/actions";
import { RichText } from "../rich-text";
import { EngineLabel, Notice } from "../ui/bits";
import { Button } from "../ui/button";
import type { CaptureProps } from "./capture-dialog";
import { CreateButtons } from "./shared";

export function MeetingCapture({ onCreated }: CaptureProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ output: MeetingOutput; engine: Engine } | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    controller.current = new AbortController();
    setBusy(true);
    setError("");
    try {
      setResult(await processMeeting(text, controller.current.signal));
    } catch (e) {
      if (!isAbort(e)) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const create = (fuse: boolean) => {
    if (!result) return;
    const { output } = result;
    const notes = markdownToDoc(meetingMarkdown(output));
    const content = { type: "doc", content: [...(notes.content ?? []), { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Transcript" }] }, ...(textToDoc(text).content ?? [])] };
    const note = createNote({ title: output.title, content, tags: output.suggested_tags, source: "meeting" });
    if (output.action_items.length) suggestTasks(note.id, output.action_items);
    onCreated(note.id, fuse);
  };

  if (result) {
    return (
      <div>
        <div className="mb-2 flex items-center gap-2"><h3 className="text-lg font-semibold">{result.output.title}</h3><EngineLabel engine={result.engine} /></div>
        <div className="max-h-[48vh] overflow-y-auto rounded-xl border border-line p-4"><RichText markdown={meetingMarkdown(result.output)} /></div>
        <p className="mt-2 text-sm text-muted">Owners and dates appear only where someone said them. Action items are saved as suggestions, and the transcript is kept below the notes.</p>
        <CreateButtons onCreate={create}><Button variant="ghost" onClick={() => setResult(null)}>Back to transcript</Button></CreateButtons>
      </div>
    );
  }
  return (
    <div>
      <label htmlFor="m-text" className="text-sm font-medium">Transcript</label>
      <textarea id="m-text" autoFocus rows={11} maxLength={120_000} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Maya: Let's decide what goes into the beta.\nDevon: I'll add the date to citations by Thursday."} className="field mt-1.5 max-h-[45vh] resize-y" />
      <p className="mt-1 text-xs text-faint">Lines that start with a name let the notes say who took on what.</p>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button className="mr-auto" onClick={() => setText(SAMPLE_TRANSCRIPT)}>Use a sample transcript</Button>
        <Button variant="primary" busy={busy} disabled={!text.trim()} onClick={() => void run()}><Sparkles />Create meeting notes</Button>
      </div>
    </div>
  );
}
