import type { DocNode } from "@/types";

export const emptyDoc = (): DocNode => ({ type: "doc", content: [{ type: "paragraph" }] });

export interface Block {
  kind: "heading" | "paragraph" | "bullet" | "todo" | "code" | "quote" | "callout" | "row";
  text: string;
  level?: number;
  checked?: boolean;
}

export function inlineText(node: DocNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (node.type === "noteLink") return String(node.attrs?.label ?? "");
  return (node.content ?? []).map(inlineText).join("");
}

/** Flattens a document into ordered text blocks, the unit used for indexing and extraction. */
export function docBlocks(doc: DocNode): Block[] {
  const out: Block[] = [];
  const push = (block: Block) => {
    const text = block.text.replace(/[ \t]+/g, " ").trim();
    if (text) out.push({ ...block, text });
  };
  const walk = (node: DocNode, kind: Block["kind"], checked?: boolean) => {
    switch (node.type) {
      case "heading":
        push({ kind: "heading", text: inlineText(node), level: Number(node.attrs?.level ?? 1) });
        return;
      case "paragraph":
        push({ kind, text: inlineText(node), checked });
        return;
      case "codeBlock":
        push({ kind: "code", text: inlineText(node) });
        return;
      case "tableRow":
        push({ kind: "row", text: (node.content ?? []).map((cell) => (cell.content ?? []).map(inlineText).join(" ").trim()).join(" | ") });
        return;
      case "taskItem":
        node.content?.forEach((child) => walk(child, "todo", Boolean(node.attrs?.checked)));
        return;
      case "listItem":
        node.content?.forEach((child) => walk(child, "bullet"));
        return;
      case "blockquote":
        node.content?.forEach((child) => walk(child, "quote"));
        return;
      case "callout":
        node.content?.forEach((child) => walk(child, "callout"));
        return;
      default:
        node.content?.forEach((child) => walk(child, kind, checked));
    }
  };
  walk(doc, "paragraph");
  return out;
}

export const docText = (doc: DocNode): string => docBlocks(doc).map((b) => b.text).join("\n");

/** Ids of notes referenced with [[Note Title]] links. */
export function linkedNoteIds(doc: DocNode): string[] {
  const ids = new Set<string>();
  const walk = (node: DocNode) => {
    if (node.type === "noteLink" && typeof node.attrs?.noteId === "string") ids.add(node.attrs.noteId);
    node.content?.forEach(walk);
  };
  walk(doc);
  return [...ids];
}
