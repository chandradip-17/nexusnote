"use client";
import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import { Suggestion, type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { Code, FileText, Heading1, Heading2, Heading3, Image as ImageIcon, List, ListOrdered, ListTodo, MessageSquareWarning, Minus, Pilcrow, Plus, Quote, Table, WandSparkles, Waypoints, type LucideIcon } from "lucide-react";
import { useImperativeHandle, useState, type Ref } from "react";
import { createNote } from "@/stores/actions";
import { liveNotes } from "@/stores/selectors";
import { openPanel, setUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { useEditorStore } from "@/stores/editor";

interface Item {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
  icon: LucideIcon;
  run: (editor: Editor, range: Range) => void;
}
interface Handle {
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
}

function SuggestionList({ items, command, query, empty, ref }: SuggestionProps<Item, Item> & { empty: string; ref?: Ref<Handle> }) {
  const [state, setState] = useState({ query, index: 0 });
  // Typing changes the list, so the highlight goes back to the top.
  const active = state.query === query ? Math.min(state.index, Math.max(items.length - 1, 0)) : 0;
  const move = (step: number) => {
    const index = (active + step + items.length) % items.length;
    setState({ query, index });
    document.getElementById(`suggestion-${index}`)?.scrollIntoView({ block: "nearest" });
  };
  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (!items.length) return false;
      if (event.key === "ArrowDown") move(1);
      else if (event.key === "ArrowUp") move(-1);
      else if (event.key === "Enter" || event.key === "Tab") command(items[active]!);
      else return false;
      return true;
    },
  }));
  return (
    <div role="listbox" aria-label="Suggestions" className="menu w-72">
      {!items.length && <p className="px-2.5 py-2 text-sm text-muted">{empty}</p>}
      {items.map((item, i) => (
        <button key={item.id} id={`suggestion-${i}`} type="button" role="option" aria-selected={i === active} data-active={i === active} tabIndex={-1} className="menu-item" onMouseEnter={() => setState({ query, index: i })} onMouseDown={(e) => { e.preventDefault(); command(item); }}>
          <item.icon /><span className="min-w-0 flex-1 truncate">{item.label}</span>{item.hint && <span className="text-xs text-faint">{item.hint}</span>}
        </button>
      ))}
    </div>
  );
}

const renderMenu = (empty: string) => () => {
  let component: ReactRenderer<Handle> | null = null;
  let unmount: (() => void) | undefined;
  return {
    onStart: (props: SuggestionProps<Item, Item>) => {
      component = new ReactRenderer(SuggestionList, { props: { ...props, empty }, editor: props.editor });
      component.element.style.zIndex = "60";
      unmount = props.mount(component.element);
    },
    onUpdate: (props: SuggestionProps<Item, Item>) => component?.updateProps({ ...props, empty }),
    onKeyDown: (props: SuggestionKeyDownProps) => component?.ref?.onKeyDown(props) ?? false,
    onExit: () => {
      unmount?.();
      component?.destroy();
      component = null;
    },
  };
};

const chain = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range);

const COMMANDS: Item[] = [
  { id: "ai", label: "Write with AI", hint: "/ai", keywords: "ai summarize rewrite expand", icon: WandSparkles, run: (e, r) => { chain(e, r).run(); openPanel("write"); } },
  { id: "fusion", label: "Run Knowledge Fusion", hint: "/fusion", keywords: "connect analyze", icon: Waypoints, run: (e, r) => { chain(e, r).run(); setUi({ fusion: useEditorStore.getState().noteId }); } },
  { id: "h1", label: "Heading 1", hint: "/heading", keywords: "title h1", icon: Heading1, run: (e, r) => chain(e, r).setHeading({ level: 1 }).run() },
  { id: "h2", label: "Heading 2", keywords: "heading h2 subtitle", icon: Heading2, run: (e, r) => chain(e, r).setHeading({ level: 2 }).run() },
  { id: "h3", label: "Heading 3", keywords: "heading h3", icon: Heading3, run: (e, r) => chain(e, r).setHeading({ level: 3 }).run() },
  { id: "text", label: "Plain text", keywords: "paragraph", icon: Pilcrow, run: (e, r) => chain(e, r).setParagraph().run() },
  { id: "todo", label: "Checklist", hint: "/todo", keywords: "todo task checkbox", icon: ListTodo, run: (e, r) => chain(e, r).toggleTaskList().run() },
  { id: "bullet", label: "Bulleted list", keywords: "unordered", icon: List, run: (e, r) => chain(e, r).toggleBulletList().run() },
  { id: "number", label: "Numbered list", keywords: "ordered", icon: ListOrdered, run: (e, r) => chain(e, r).toggleOrderedList().run() },
  { id: "table", label: "Table", hint: "/table", icon: Table, run: (e, r) => chain(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: "quote", label: "Quote", hint: "/quote", keywords: "blockquote", icon: Quote, run: (e, r) => chain(e, r).toggleBlockquote().run() },
  { id: "code", label: "Code block", hint: "/code", icon: Code, run: (e, r) => chain(e, r).toggleCodeBlock().run() },
  { id: "callout", label: "Callout", hint: "/callout", keywords: "note insight warning info", icon: MessageSquareWarning, run: (e, r) => chain(e, r).toggleCallout("insight").run() },
  { id: "image", label: "Image", hint: "/image", keywords: "picture photo", icon: ImageIcon, run: (e, r) => { chain(e, r).run(); window.dispatchEvent(new Event("nexusnote:image")); } },
  { id: "link", label: "Link to a note", hint: "[[", keywords: "note reference", icon: FileText, run: (e, r) => chain(e, r).insertContent("[[").run() },
  { id: "divider", label: "Divider", keywords: "rule line", icon: Minus, run: (e, r) => chain(e, r).setHorizontalRule().run() },
];

export const SlashMenu = Extension.create({
  name: "slashMenu",
  addProseMirrorPlugins() {
    return [
      Suggestion<Item, Item>({
        editor: this.editor,
        pluginKey: new PluginKey("slashMenu"),
        char: "/",
        allow: ({ editor }) => !editor.isActive("codeBlock"),
        items: ({ query }) => {
          const q = query.toLowerCase();
          return COMMANDS.filter((c) => `${c.id} ${c.label} ${c.keywords ?? ""}`.toLowerCase().split(" ").some((w) => w.startsWith(q)));
        },
        command: ({ editor, range, props }) => props.run(editor, range),
        render: renderMenu("No command with that name."),
      }),
    ];
  },
});

export const NoteLinkMenu = Extension.create({
  name: "noteLinkMenu",
  addProseMirrorPlugins() {
    return [
      Suggestion<Item, Item>({
        editor: this.editor,
        pluginKey: new PluginKey("noteLinkMenu"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        allow: ({ editor }) => !editor.isActive("codeBlock"),
        items: ({ query }) => {
          if (query.includes("]")) return [];
          const q = query.trim().toLowerCase();
          const current = useEditorStore.getState().noteId;
          const notes = liveNotes(useWorkspace.getState().data.notes).filter((n) => n.id !== current && n.title);
          const link = (noteId: string, label: string) => (e: Editor, r: Range) => chain(e, r).insertContent([{ type: "noteLink", attrs: { noteId, label } }, { type: "text", text: " " }]).run();
          const found: Item[] = notes.filter((n) => n.title.toLowerCase().includes(q)).slice(0, 7).map((n) => ({ id: n.id, label: n.title, icon: FileText, run: link(n.id, n.title) }));
          if (q && !notes.some((n) => n.title.toLowerCase() === q)) {
            const title = query.trim();
            found.push({ id: "create", label: `Create “${title}”`, icon: Plus, run: (e, r) => link(createNote({ title }).id, title)(e, r) });
          }
          return found;
        },
        command: ({ editor, range, props }) => props.run(editor, range),
        render: renderMenu("No other notes yet. Type a title to create one."),
      }),
    ];
  },
});
