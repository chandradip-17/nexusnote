"use client";
import { Baby, Briefcase, Copy, CornerDownLeft, FilePlus2, Languages, Layers, Lightbulb, ListTodo, ListTree, Maximize2, MessageCircleQuestion, Minimize2, RefreshCw, Replace, Text, Type, X, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Engine, Note } from "@/types";
import { transform } from "@/lib/ai/client";
import type { TransformAction } from "@/lib/ai/schemas";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { errorMessage, isAbort, truncate, wordCount } from "@/lib/utils";
import { createNote, resolveTitle } from "@/stores/actions";
import { useEditorStore } from "@/stores/editor";
import { useLiveAI } from "@/stores/ui";
import { RichText } from "../rich-text";
import { EngineLabel, Notice, Skeleton } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Select } from "../ui/menu";

const ACTIONS: { id: TransformAction; label: string; icon: LucideIcon }[] = [
  { id: "summarize", label: "Summarize", icon: Text },
  { id: "key_points", label: "Key points", icon: ListTree },
  { id: "professional", label: "Make professional", icon: Briefcase },
  { id: "simplify", label: "Simplify", icon: Type },
  { id: "expand", label: "Expand", icon: Maximize2 },
  { id: "shorten", label: "Shorten", icon: Minimize2 },
  { id: "beginner", label: "Explain simply", icon: Baby },
  { id: "action_items", label: "Action items", icon: ListTodo },
  { id: "flashcards", label: "Flashcards", icon: Layers },
  { id: "quiz", label: "Quiz", icon: MessageCircleQuestion },
  { id: "brainstorm", label: "Brainstorm", icon: Lightbulb },
  { id: "translate", label: "Translate", icon: Languages },
];
const LANGUAGES = ["Spanish", "French", "German", "Portuguese", "Hindi", "Arabic", "Chinese", "Japanese", "English"].map((l) => ({ value: l, label: l }));

interface Result {
  action: TransformAction;
  markdown: string;
  engine: Engine;
  /** What was transformed. A replacement only happens if this text is still in place. */
  target: { from: number; to: number; text: string } | null;
}

export function WritePanel({ note }: { note: Note }) {
  const router = useRouter();
  const live = useLiveAI();
  const { editor, selection, noteId } = useEditorStore();
  const selected = noteId === note.id ? selection : null;
  const [scope, setScope] = useState<"selection" | "note">("selection");
  const [language, setLanguage] = useState("Spanish");
  const [busy, setBusy] = useState<TransformAction | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const useSelection = scope === "selection" && Boolean(selected);
  useEffect(() => () => controller.current?.abort(), []);

  const run = async (action: TransformAction) => {
    controller.current?.abort();
    const own = (controller.current = new AbortController());
    const target = useSelection ? selected : null;
    setBusy(action);
    setError(null);
    setResult(null);
    try {
      const { markdown, engine } = await transform(action, { title: note.title, text: target?.text ?? note.text }, language, own.signal);
      setResult({ action, markdown, engine, target });
    } catch (e) {
      if (!isAbort(e)) setError(errorMessage(e));
    } finally {
      if (controller.current === own) setBusy(null);
    }
  };

  const content = (markdown: string) => markdownToDoc(markdown, resolveTitle).content ?? [];
  const insert = () => {
    if (!editor || !result) return;
    const at = result.target ? Math.min(result.target.to, editor.state.doc.content.size) : editor.state.doc.content.size;
    // Land after the block that holds the selection, not in the middle of it.
    const pos = editor.state.doc.resolve(at);
    editor.chain().focus().insertContentAt(pos.depth ? pos.after(1) : at, content(result.markdown)).run();
    setResult(null);
    toast("Inserted into the note", { action: { label: "Undo", onClick: () => editor.commands.undo() } });
  };
  const replace = () => {
    if (!editor || !result) return;
    const nodes = content(result.markdown);
    if (result.target) {
      const { from, to, text } = result.target;
      if (to > editor.state.doc.content.size || editor.state.doc.textBetween(from, to, "\n") !== text) {
        setError("The selected text has changed since this was written, so nothing was replaced. Select it again, or insert the result instead.");
        return;
      }
      const inlineOnly = nodes.length === 1 && nodes[0]!.type === "paragraph";
      editor.chain().focus().insertContentAt({ from, to }, inlineOnly ? nodes[0]!.content ?? [] : nodes).run();
    } else editor.chain().focus().setContent({ type: "doc", content: nodes }, { emitUpdate: true }).run();
    setResult(null);
    toast(result.target ? "Selection replaced" : "Note text replaced", { action: { label: "Undo", onClick: () => editor.commands.undo() } });
  };
  const saveNew = () => {
    if (!result) return;
    const label = ACTIONS.find((a) => a.id === result.action)!.label;
    const created = createNote({ title: `${label}: ${note.title || "Untitled"}`, content: { type: "doc", content: content(result.markdown) }, tags: note.tags, collectionId: note.collectionId, source: "ai" });
    setResult(null);
    toast("Saved as a new note", { action: { label: "Open", onClick: () => router.push(`/notes/${created.id}`) } });
  };

  return (
    <div className="space-y-4 p-4">
      <div>
        <Segmented label="Text to work on" value={useSelection ? "selection" : "note"} onChange={setScope} items={[{ value: "selection", label: "Selection" }, { value: "note", label: "Whole note" }]} />
        <p className="mt-2 text-sm text-muted">{useSelection ? <>“{truncate(selected!.text.replace(/\n/g, " "), 90)}”</> : scope === "selection" ? "Select text in the note to work on part of it. Using the whole note for now." : `All ${wordCount(note.text)} words of this note.`}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {ACTIONS.map(({ id, label, icon: Icon }) => (
          <Button key={id} size="sm" className="justify-start" busy={busy === id} disabled={busy !== null || !note.text.trim() || (id === "translate" && !live)} aria-describedby={id === "translate" && !live ? "translate-hint" : undefined} onClick={() => void run(id)}>
            {busy !== id && <Icon className="text-muted" />}{label}
          </Button>
        ))}
      </div>
      {live ? <Select label="Translate into" value={language} onChange={setLanguage} options={LANGUAGES} icon={<Languages className="size-4 text-muted" />} className="w-full" /> : <p id="translate-hint" className="text-xs text-faint">Translation needs Claude. The other actions run on a simulated engine that rearranges your own words.</p>}
      {error && <Notice tone="danger">{error}</Notice>}
      {busy && <div role="status" aria-label="Writing" className="space-y-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-2/3" /><Button size="sm" variant="ghost" onClick={() => controller.current?.abort()}>Cancel</Button></div>}
      {result && (
        <section aria-label="Preview" className="rounded-xl border border-cyan/35 animate-fade">
          <header className="flex items-center gap-2 border-b border-line py-1.5 pr-1.5 pl-3"><h2 className="font-medium">Preview</h2><EngineLabel engine={result.engine} /><IconButton label="Write it again" className="ml-auto" onClick={() => void run(result.action)}><RefreshCw /></IconButton></header>
          <div className="max-h-80 overflow-y-auto p-3"><RichText markdown={result.markdown} /></div>
          <footer className="flex flex-wrap gap-1.5 border-t border-line p-2">
            <Button size="sm" variant="primary" onClick={insert}><CornerDownLeft />Insert</Button>
            <Button size="sm" onClick={replace}><Replace />{result.target ? "Replace selection" : "Replace note text"}</Button>
            <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(result.markdown).then(() => toast("Copied"), () => toast.error("Your browser blocked the copy"))}><Copy />Copy</Button>
            <Button size="sm" variant="ghost" onClick={saveNew}><FilePlus2 />Save as new note</Button>
            <Button size="sm" variant="ghost" onClick={() => setResult(null)}><X />Discard</Button>
          </footer>
        </section>
      )}
    </div>
  );
}
