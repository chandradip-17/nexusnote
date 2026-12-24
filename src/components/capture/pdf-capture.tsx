"use client";
import { FileText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { keyPoints, summarize } from "@/lib/ai/local/summarize";
import { transform } from "@/lib/ai/client";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { PdfError, pdfMarkdown, readPdf } from "@/lib/pdf";
import type { Engine } from "@/types";
import { errorMessage, isAbort, nowIso, plural, uid, wordCount } from "@/lib/utils";
import { createNote } from "@/stores/actions";
import { useLiveAI } from "@/stores/ui";
import { put } from "@/stores/workspace";
import { RichText } from "../rich-text";
import { EngineLabel, Notice } from "../ui/bits";
import { Button } from "../ui/button";
import type { CaptureProps } from "./capture-dialog";
import { CreateButtons, DropZone, tagsFor, TitleField } from "./shared";

interface Loaded {
  file: File;
  pages: string[];
}

export function PdfCapture({ onCreated }: CaptureProps) {
  const live = useLiveAI();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [aiSummary, setAiSummary] = useState<{ markdown: string; engine: Engine } | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const text = useMemo(() => loaded?.pages.join("\n") ?? "", [loaded]);
  const summary = aiSummary ?? (text && !live ? { markdown: [summarize(text, 3), ...keyPoints(text, 4).map((p) => `- ${p}`)].join("\n\n").replace(/\n\n- /g, "\n- ").replace(/\n- /, "\n\n- "), engine: "simulated" as const } : null);

  const load = async (file: File) => {
    controller.current?.abort();
    const own = (controller.current = new AbortController());
    setError("");
    setLoaded(null);
    setAiSummary(null);
    setProgress("Opening the file…");
    try {
      const { pages, title: found } = await readPdf(file, (n, total) => setProgress(`Reading page ${n} of ${total}…`), own.signal);
      const name = found ?? file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ");
      setTitle(name);
      setTags(tagsFor(name, pages.join("\n")));
      setPage(Math.max(0, pages.findIndex((p) => p.trim())));
      setLoaded({ file, pages });
    } catch (e) {
      if (!isAbort(e)) setError(e instanceof PdfError ? e.message : "This PDF couldn't be read. Try another copy of the file.");
    } finally {
      if (controller.current === own) setProgress(null);
    }
  };
  const summarizeLive = async () => {
    setSummarizing(true);
    setError("");
    try {
      setAiSummary(await transform("summarize", { title, text: text.slice(0, 60_000) }, "English", controller.current?.signal));
    } catch (e) {
      if (!isAbort(e)) setError(errorMessage(e));
    } finally {
      setSummarizing(false);
    }
  };
  const create = (fuse: boolean) => {
    if (!loaded) return;
    const intro = summary ? `> [!INSIGHT]\n${summary.markdown.split("\n").map((l) => `> ${l}`).join("\n")}\n\n` : "";
    const note = createNote({ title: title.trim() || loaded.file.name, content: markdownToDoc(intro + pdfMarkdown(loaded.pages)), tags, source: "pdf" });
    const now = nowIso();
    put("attachments", { id: uid(), noteId: note.id, name: loaded.file.name, mimeType: "application/pdf", sizeBytes: loaded.file.size, pageCount: loaded.pages.length, createdAt: now, updatedAt: now });
    onCreated(note.id, fuse);
  };

  if (!loaded) {
    return (
      <div className="space-y-3">
        {progress ? <div role="status" className="rounded-xl border border-dashed border-line-strong px-6 py-14 text-center text-muted animate-breathe">{progress}</div> : <DropZone accept="application/pdf,.pdf" onFile={(f) => void load(f)} title="Drop a PDF here" hint="Up to 15 MB and 200 pages. It's read in your browser." />}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3"><FileText className="size-5 text-faint" aria-hidden /><p className="min-w-0 flex-1 truncate">{loaded.file.name}<span className="ml-2 text-sm text-faint">{plural(loaded.pages.length, "page")}, {plural(wordCount(text), "word")}</span></p><Button size="sm" variant="ghost" onClick={() => setLoaded(null)}>Choose another</Button></div>
      <TitleField id="pdf-title" value={title} onChange={setTitle} tags={tags} onTags={setTags} />
      <section aria-label="Summary" className="rounded-xl bg-cyan-soft px-4 py-3">
        <div className="mb-1 flex items-center gap-2"><h3 className="font-semibold">Summary</h3>{summary && <EngineLabel engine={summary.engine} />}</div>
        {summary ? <RichText markdown={summary.markdown} /> : <Button size="sm" variant="ai" busy={summarizing} onClick={() => void summarizeLive()}>Summarize with Claude</Button>}
      </section>
      <section aria-label="Extracted text">
        <div className="mb-1.5 flex items-center gap-2"><h3 className="font-semibold">Extracted text</h3><span className="ml-auto text-sm text-muted tabular-nums">Page {page + 1} of {loaded.pages.length}</span><Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" disabled={page === loaded.pages.length - 1} onClick={() => setPage(page + 1)}>Next</Button></div>
        <div className="max-h-44 overflow-y-auto rounded-lg border border-line p-3 text-sm whitespace-pre-line text-muted">{loaded.pages[page] || "This page has no text."}</div>
      </section>
      {error && <Notice tone="danger">{error}</Notice>}
      <CreateButtons onCreate={create} />
    </div>
  );
}
