"use client";
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Info, Lightbulb, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/stores/workspace";

export function NoteLinkView({ node }: NodeViewProps) {
  const router = useRouter();
  const id = String(node.attrs.noteId);
  const title = useWorkspace((s) => (s.data.notes[id] && !s.data.notes[id].deletedAt ? s.data.notes[id].title || "Untitled" : null));
  const open = () => title !== null && router.push(`/notes/${id}`);
  return (
    <NodeViewWrapper as="span">
      <span role="link" tabIndex={0} className="note-link" data-missing={title === null || undefined} title={title === null ? "This note was deleted" : `Open ${title}`} onClick={open} onKeyDown={(e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); open(); } }}>
        {title ?? String(node.attrs.label)}
      </span>
    </NodeViewWrapper>
  );
}

const TONES = [
  { tone: "note", label: "Note", Icon: Info },
  { tone: "insight", label: "Insight", Icon: Lightbulb },
  { tone: "warning", label: "Warning", Icon: TriangleAlert },
];

export function CalloutView({ node, updateAttributes, editor }: NodeViewProps) {
  const index = Math.max(0, TONES.findIndex((t) => t.tone === node.attrs.tone));
  const { label, Icon } = TONES[index]!;
  const next = TONES[(index + 1) % TONES.length]!;
  return (
    <NodeViewWrapper className="callout" data-tone={node.attrs.tone}>
      <button type="button" contentEditable={false} disabled={!editor.isEditable} className="callout-tone h-fit rounded" aria-label={`${label} callout. Change to ${next.label.toLowerCase()}`} title={`Change to ${next.label.toLowerCase()}`} onClick={() => updateAttributes({ tone: next.tone })}><Icon className="size-[1.1em]" /></button>
      <NodeViewContent className="callout-body" />
    </NodeViewWrapper>
  );
}
