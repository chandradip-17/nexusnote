"use client";
import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, ChevronDown, Code, Heading1, Heading2, Heading3, Image as ImageIcon, Italic, Link as LinkIcon, List, ListOrdered, ListTodo, MessageSquareWarning, Pilcrow, Quote, Redo2, Strikethrough, Table, Trash2, Underline, Undo2, Unlink, WandSparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage, safeHref, safeImageSrc } from "@/lib/utils";
import { openPanel } from "@/stores/ui";
import { Button, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Menu, MenuItem, MenuSeparator } from "../ui/menu";
import { insertImages } from "./extensions";

const Divider = () => <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line" />;

function UrlDialog({ kind, onClose, onSubmit, initial }: { kind: "link" | "image"; onClose: () => void; onSubmit: (url: string, alt: string) => void; initial: string }) {
  const [url, setUrl] = useState(initial);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const typed = url.trim();
    const full = /^(https?:|mailto:|\/)/i.test(typed) ? typed : `https://${typed}`;
    if (!typed || !(kind === "image" ? safeImageSrc(full) : safeHref(full))) return setError(kind === "image" ? "Use a full https:// image address." : "Use a web or email address.");
    onSubmit(full, alt);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title={kind === "link" ? "Add a link" : "Add an image from the web"} className="max-w-md">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-3">
        <div><label htmlFor="url" className="text-sm font-medium">Address</label><input id="url" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-invalid={Boolean(error)} aria-describedby={error ? "url-error" : undefined} className="field mt-1.5" />{error && <p id="url-error" role="alert" className="mt-1 text-sm text-danger">{error}</p>}</div>
        {kind === "image" && <div><label htmlFor="alt" className="text-sm font-medium">Description for screen readers</label><input id="alt" value={alt} onChange={(e) => setAlt(e.target.value)} className="field mt-1.5" /></div>}
        <div className="flex justify-end"><Button type="submit" variant="primary">{kind === "link" ? "Add link" : "Add image"}</Button></div>
      </form>
    </Dialog>
  );
}

export function Toolbar({ editor }: { editor: Editor }) {
  const [dialog, setDialog] = useState<"link" | "image" | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive("heading", { level: 1 }) ? "Heading 1" : e.isActive("heading", { level: 2 }) ? "Heading 2" : e.isActive("heading", { level: 3 }) ? "Heading 3" : "Text",
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"), link: e.isActive("link"),
      bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), task: e.isActive("taskList"), quote: e.isActive("blockquote"), code: e.isActive("codeBlock"),
      callout: e.isActive("callout"), table: e.isActive("table"), undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const openLink = () => (s.link ? run().unsetLink().run() : setDialog("link"));

  useEffect(() => {
    const open = () => file.current?.click();
    window.addEventListener("nexusnote:image", open);
    return () => window.removeEventListener("nexusnote:image", open);
  }, []);

  const setLink = (href: string) => (editor.state.selection.empty && !s.link ? run().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run() : run().extendMarkRange("link").setLink({ href }).run());

  return (
    <>
      <div role="toolbar" aria-label="Formatting" className="no-print flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line px-3 py-1.5">
        <Menu align="start" trigger={<Button variant="ghost" size="sm" className="w-26 justify-between">{s.block}<ChevronDown /></Button>}>
          <MenuItem onSelect={() => run().setParagraph().run()}><Pilcrow />Text</MenuItem>
          <MenuItem hint="#" onSelect={() => run().setHeading({ level: 1 }).run()}><Heading1 />Heading 1</MenuItem>
          <MenuItem hint="##" onSelect={() => run().setHeading({ level: 2 }).run()}><Heading2 />Heading 2</MenuItem>
          <MenuItem hint="###" onSelect={() => run().setHeading({ level: 3 }).run()}><Heading3 />Heading 3</MenuItem>
        </Menu>
        <Divider />
        <IconButton label="Bold" pressed={s.bold} onClick={() => run().toggleBold().run()}><Bold /></IconButton>
        <IconButton label="Italic" pressed={s.italic} onClick={() => run().toggleItalic().run()}><Italic /></IconButton>
        <IconButton label="Underline" pressed={s.underline} onClick={() => run().toggleUnderline().run()}><Underline /></IconButton>
        <IconButton label="Strikethrough" pressed={s.strike} onClick={() => run().toggleStrike().run()}><Strikethrough /></IconButton>
        <IconButton label={s.link ? "Remove link" : "Add link"} pressed={s.link} onClick={openLink}>{s.link ? <Unlink /> : <LinkIcon />}</IconButton>
        <Divider />
        <IconButton label="Bulleted list" pressed={s.bullet} onClick={() => run().toggleBulletList().run()}><List /></IconButton>
        <IconButton label="Numbered list" pressed={s.ordered} onClick={() => run().toggleOrderedList().run()}><ListOrdered /></IconButton>
        <IconButton label="Checklist" pressed={s.task} onClick={() => run().toggleTaskList().run()}><ListTodo /></IconButton>
        <Divider />
        <IconButton label="Quote" pressed={s.quote} onClick={() => run().toggleBlockquote().run()}><Quote /></IconButton>
        <IconButton label="Code block" pressed={s.code} onClick={() => run().toggleCodeBlock().run()}><Code /></IconButton>
        <IconButton label="Callout" pressed={s.callout} onClick={() => run().toggleCallout("insight").run()}><MessageSquareWarning /></IconButton>
        {s.table ? (
          <Menu align="start" trigger={<Button variant="ghost" size="sm" className="bg-violet-soft text-violet-text"><Table />Table<ChevronDown /></Button>}>
            <MenuItem onSelect={() => run().addRowAfter().run()}>Add row below</MenuItem>
            <MenuItem onSelect={() => run().addColumnAfter().run()}>Add column right</MenuItem>
            <MenuItem onSelect={() => run().toggleHeaderRow().run()}>Toggle header row</MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={() => run().deleteRow().run()}>Delete row</MenuItem>
            <MenuItem onSelect={() => run().deleteColumn().run()}>Delete column</MenuItem>
            <MenuItem danger onSelect={() => run().deleteTable().run()}><Trash2 />Delete table</MenuItem>
          </Menu>
        ) : <IconButton label="Table" onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table /></IconButton>}
        <Menu align="start" trigger={<Button variant="ghost" size="icon" aria-label="Image"><ImageIcon /></Button>}>
          <MenuItem onSelect={() => file.current?.click()}>Upload from this device</MenuItem>
          <MenuItem onSelect={() => setDialog("image")}>From a web address</MenuItem>
        </Menu>
        <Divider />
        <IconButton label="Undo" disabled={!s.undo} onClick={() => run().undo().run()}><Undo2 /></IconButton>
        <IconButton label="Redo" disabled={!s.redo} onClick={() => run().redo().run()}><Redo2 /></IconButton>
        <Button variant="ghost" size="sm" className="ml-auto text-cyan-text hover:text-cyan-text" onClick={() => openPanel("write")}><WandSparkles />Write with AI</Button>
      </div>
      <BubbleMenu editor={editor} options={{ placement: "top", offset: 8 }} shouldShow={({ editor: e, from, to }) => from !== to && !e.isActive("image") && !e.isActive("codeBlock") && e.isEditable} className="no-print z-30 flex items-center gap-0.5 rounded-xl border border-line-strong bg-raised p-1 shadow-pop">
        <IconButton label="Bold" side="top" pressed={s.bold} onClick={() => run().toggleBold().run()}><Bold /></IconButton>
        <IconButton label="Italic" side="top" pressed={s.italic} onClick={() => run().toggleItalic().run()}><Italic /></IconButton>
        <IconButton label="Underline" side="top" pressed={s.underline} onClick={() => run().toggleUnderline().run()}><Underline /></IconButton>
        <IconButton label={s.link ? "Remove link" : "Add link"} side="top" pressed={s.link} onClick={openLink}>{s.link ? <Unlink /> : <LinkIcon />}</IconButton>
        <Divider />
        <Button variant="ghost" size="sm" className="text-cyan-text hover:text-cyan-text" onClick={() => openPanel("write")}><WandSparkles />Rewrite with AI</Button>
      </BubbleMenu>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" multiple hidden onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        insertImages(editor, files).catch((error) => toast.error("The image wasn't added", { description: errorMessage(error) }));
      }} />
      {dialog && <UrlDialog kind={dialog} initial={dialog === "link" ? String(editor.getAttributes("link").href ?? "") : ""} onClose={() => setDialog(null)} onSubmit={(url, alt) => (dialog === "link" ? setLink(url) : run().setImage({ src: url, alt }).run())} />}
    </>
  );
}
