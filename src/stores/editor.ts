import type { Editor } from "@tiptap/react";
import { create } from "zustand";

/** The open editor, shared so the writing toolkit in the right panel can act on it. */
interface EditorState {
  editor: Editor | null;
  noteId: string | null;
  /** The last non-empty selection. It outlives focus moving to the panel. */
  selection: { from: number; to: number; text: string } | null;
}
export const useEditorStore = create<EditorState>(() => ({ editor: null, noteId: null, selection: null }));
