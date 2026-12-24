import { InputRule, mergeAttributes, Node, type Editor, type Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { resolveTitle } from "@/stores/actions";
import { safeHref, safeImageSrc } from "@/lib/utils";
import { CalloutView, NoteLinkView } from "./node-views";
import { NoteLinkMenu, SlashMenu } from "./suggestions";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: { toggleCallout: (tone?: string) => ReturnType };
  }
}

/** Reference to another note. The id is what counts; the label follows the note's title. */
const NoteLink = Node.create({
  name: "noteLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    noteId: { default: null, parseHTML: (el) => el.getAttribute("data-note-id"), renderHTML: (a) => ({ "data-note-id": a.noteId }) },
    label: { default: "", parseHTML: (el) => el.textContent, renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: "span[data-note-id]" }],
  renderHTML: ({ node, HTMLAttributes }) => ["span", mergeAttributes({ class: "note-link" }, HTMLAttributes), String(node.attrs.label)],
  renderText: ({ node }) => String(node.attrs.label),
  addNodeView: () => ReactNodeViewRenderer(NoteLinkView, { as: "span" }),
  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^[\]\n]{1,200})\]\]$/,
        handler: ({ range, match, chain }) => {
          const label = match[1]!.trim();
          const noteId = resolveTitle(label);
          if (noteId) chain().insertContentAt(range, { type: this.name, attrs: { noteId, label } }).run();
        },
      }),
    ];
  },
});

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes: () => ({ tone: { default: "note", parseHTML: (el) => el.getAttribute("data-tone") ?? "note", renderHTML: (a) => ({ "data-tone": a.tone }) } }),
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-callout": "", class: "callout" }, HTMLAttributes), ["div", { class: "callout-body" }, 0]],
  addNodeView: () => ReactNodeViewRenderer(CalloutView),
  addCommands() {
    return {
      toggleCallout: (tone = "note") => ({ commands, editor }) => (editor.isActive(this.name) ? commands.lift(this.name) : commands.wrapIn(this.name, { tone })),
    };
  },
  addKeyboardShortcuts() {
    return {
      // Enter on an empty last line leaves the callout.
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.content.size || $from.depth < 2 || $from.node(-1).type.name !== this.name || $from.index(-1) !== $from.node(-1).childCount - 1) return false;
        return editor.commands.lift(this.name);
      },
    };
  },
});

export const extensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https", isAllowedUri: (url) => safeHref(url) !== null || /^[\w-]+(\.[\w-]+)+/.test(url), HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
  Image.extend({ renderHTML: ({ HTMLAttributes }) => ["img", mergeAttributes(HTMLAttributes, { src: safeImageSrc(HTMLAttributes.src) ?? "" })] }),
  Placeholder.configure({ placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : "Write, or type / for commands and [[ to link a note") }),
  NoteLink,
  Callout,
  SlashMenu,
  NoteLinkMenu,
];

const MAX_WIDTH = 1600;

/** Images live inside the note, so they are scaled down before being embedded. */
export async function embedImage(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|gif|webp|avif)$/.test(file.type)) throw new Error("Use a PNG, JPEG, GIF, WebP or AVIF image.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Images can be up to 12 MB.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That image couldn't be read."); });
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

export async function insertImages(editor: Editor, files: File[], at?: number) {
  for (const file of files) {
    const src = await embedImage(file);
    if (editor.isDestroyed) return;
    editor.chain().focus().insertContentAt(at ?? editor.state.selection.to, { type: "image", attrs: { src, alt: file.name.replace(/\.\w+$/, "") } }).run();
  }
}
