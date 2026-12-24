"use client";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { DocNode, Note } from "@/types";
import { looksLikeMarkdown, markdownToDoc } from "@/lib/content/from-markdown";
import { stemLine } from "@/lib/retrieval/text";
import { errorMessage } from "@/lib/utils";
import { resolveTitle, setNoteContent } from "@/stores/actions";
import { useEditorStore } from "@/stores/editor";
import { markPending } from "@/stores/workspace";
import { setUi, useUi } from "@/stores/ui";
import { extensions, insertImages } from "./extensions";
import { Toolbar } from "./toolbar";

const SAVE_DELAY = 300;

export function NoteEditor({ note, header, footer, readOnly }: { note: Note; header: React.ReactNode; footer: React.ReactNode; readOnly: boolean }) {
  /** The document this editor last wrote, to tell its own saves from outside changes. */
  const written = useRef<DocNode>(note.content);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteId = note.id;

  const editor = useEditor({
    extensions,
    content: note.content as JSONContent,
    immediatelyRender: false,
    editable: !readOnly,
    editorProps: {
      attributes: { class: "prose print-flow", role: "textbox", "aria-multiline": "true", "aria-label": "Note body" },
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (files.length) {
          const e = useEditorStore.getState().editor;
          if (e) insertImages(e, files).catch((error) => toast.error("The image wasn't added", { description: errorMessage(error) }));
          return true;
        }
        const text = event.clipboardData?.getData("text/plain") ?? "";
        if (event.clipboardData?.getData("text/html") || !looksLikeMarkdown(text) || view.state.selection.$from.parent.type.name === "codeBlock") return false;
        useEditorStore.getState().editor?.commands.insertContent((markdownToDoc(text, resolveTitle).content ?? []) as JSONContent[]);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (moved || !files.length) return false;
        const e = useEditorStore.getState().editor;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        if (e) insertImages(e, files, at).catch((error) => toast.error("The image wasn't added", { description: errorMessage(error) }));
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      markPending();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        written.current = e.getJSON() as DocNode;
        setNoteContent(noteId, written.current);
      }, SAVE_DELAY);
    },
    onSelectionUpdate: ({ editor: e }) => {
      const { from, to } = e.state.selection;
      const text = e.state.doc.textBetween(from, to, "\n");
      // Clicking elsewhere clears it; focus moving to the panel does not, because the editor keeps its selection.
      useEditorStore.setState({ selection: text.trim() ? { from, to, text } : null });
    },
  });

  useEffect(() => {
    if (!editor) return;
    useEditorStore.setState({ editor, noteId, selection: null });
    const save = () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      written.current = editor.getJSON() as DocNode;
      setNoteContent(noteId, written.current);
    };
    // Capture runs before the store's own handlers for the same events, which write to storage.
    const hidden = () => document.visibilityState === "hidden" && save();
    window.addEventListener("pagehide", save, { capture: true });
    document.addEventListener("visibilitychange", hidden, { capture: true });
    return () => {
      window.removeEventListener("pagehide", save, { capture: true });
      document.removeEventListener("visibilitychange", hidden, { capture: true });
      save();
      if (useEditorStore.getState().editor === editor) useEditorStore.setState({ editor: null, noteId: null, selection: null });
    };
  }, [editor, noteId]);

  // Another tab changed this note: take its version unless something is being typed here.
  useEffect(() => {
    if (!editor || note.content === written.current || timer.current) return;
    written.current = note.content;
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(note.content)) editor.commands.setContent(note.content as JSONContent, { emitUpdate: false });
  }, [editor, note.content]);

  useEffect(() => void editor?.setEditable(!readOnly, false), [editor, readOnly]);

  // Scroll to a cited passage and select it.
  const reveal = useUi((s) => (s.reveal?.noteId === noteId ? s.reveal : null));
  useEffect(() => {
    if (!editor || !reveal) return;
    const frame = requestAnimationFrame(() => {
      setUi({ reveal: null });
      const wanted = stemLine(reveal.quote).trim();
      let hit: { from: number; to: number } | null = null;
      editor.state.doc.descendants((node, pos) => {
        if (hit || !node.isTextblock) return !hit;
        const text = node.textBetween(0, node.content.size, "\n", (leaf) => String(leaf.attrs.label ?? ""));
        const line = stemLine(text).trim();
        if (line && (line.includes(wanted) || (line.length > 24 && wanted.includes(line)))) {
          const start = text.indexOf(reveal.quote);
          const plain = node.childCount === 1 && start >= 0;
          hit = plain ? { from: pos + 1 + start, to: pos + 1 + start + reveal.quote.length } : { from: pos + 1, to: pos + node.nodeSize - 1 };
        }
        return false;
      });
      if (!hit) return void toast("That passage has changed since it was cited");
      editor.chain().setTextSelection(hit).focus(undefined, { scrollIntoView: false }).run();
      const at = editor.view.domAtPos((hit as { from: number }).from).node;
      (at instanceof HTMLElement ? at : at.parentElement)?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, reveal]);

  return (
    <>
      {editor && !readOnly && <Toolbar editor={editor} />}
      <div className="print-flow min-h-0 flex-1 overflow-y-auto">
        <div className="print-flow mx-auto w-full max-w-[46rem] px-5 pt-8 pb-24 sm:px-8">
          {header}
          <EditorContent editor={editor} className="print-flow mt-6" />
        </div>
      </div>
      {footer}
    </>
  );
}
