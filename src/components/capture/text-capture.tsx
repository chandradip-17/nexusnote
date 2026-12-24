"use client";
import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { suggestTitle } from "@/lib/ai/local/meeting";
import { docText } from "@/lib/content/doc";
import { looksLikeMarkdown, markdownToDoc, textToDoc } from "@/lib/content/from-markdown";
import { plural, wordCount } from "@/lib/utils";
import { createNote, resolveTitle } from "@/stores/actions";
import { Notice } from "../ui/bits";
import { Button } from "../ui/button";
import type { CaptureProps } from "./capture-dialog";
import { CreateButtons, tagsFor, TitleField } from "./shared";

const MAX = 1_000_000;

export function TextCapture({ onCreated }: CaptureProps) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const suggested = text.trim() ? suggestTitle(text) : "";
  const tags = text.trim() ? tagsFor(title ?? suggested, text).filter((t) => !skipped.includes(t)) : [];

  const load = async (f: File) => {
    setError("");
    if (!/\.(md|markdown|txt)$/i.test(f.name)) return setError("Choose a .md, .markdown or .txt file.");
    if (f.size > MAX) return setError("Text files can be up to 1 MB.");
    const body = await f.text();
    setText(body);
    setTitle(/^#\s+(.+)$/m.exec(body.slice(0, 500))?.[1]?.trim() ?? f.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " "));
  };
  const create = (fuse: boolean) => {
    const name = (title ?? suggested).trim() || "Untitled";
    const markdown = looksLikeMarkdown(text);
    // The first heading became the title, so it is not repeated in the body.
    const body = markdown ? text.replace(/^\s*#\s+(.+)\n?/, (line, h: string) => (h.trim() === name ? "" : line)) : text;
    const content = markdown ? markdownToDoc(body, resolveTitle) : textToDoc(body);
    if (!docText(content).trim()) return setError("There is no text to save.");
    onCreated(createNote({ title: name, content, tags, source: "text" }).id, fuse);
  };

  return (
    <div className="space-y-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); void load(f); } }}>
      <div>
        <label htmlFor="cap-text" className="sr-only">Text</label>
        <textarea id="cap-text" autoFocus rows={9} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text or Markdown here, or drop a file" className="field max-h-[45vh] resize-y" />
        <p className="mt-1 text-xs text-faint">{text ? `${plural(wordCount(text), "word")}${looksLikeMarkdown(text) ? ", Markdown formatting will be kept" : ""}` : "Headings, lists, tables and [[note links]] are kept."}</p>
      </div>
      {text.trim() && <TitleField id="cap-title" value={title ?? suggested} onChange={setTitle} tags={tags} onTags={(kept) => setSkipped([...skipped, ...tags.filter((t) => !kept.includes(t))])} />}
      {error && <Notice tone="danger">{error}</Notice>}
      <CreateButtons disabled={!text.trim()} onCreate={create}><Button onClick={() => file.current?.click()}><Upload />Import a file</Button></CreateButtons>
      <input ref={file} type="file" hidden accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} />
    </div>
  );
}
