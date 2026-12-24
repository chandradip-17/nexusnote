"use client";
import Link from "next/link";
import { Fragment, useMemo, type ReactNode } from "react";
import type { DocNode, SourceRef } from "@/types";
import { markdownToDoc } from "@/lib/content/from-markdown";
import { safeHref, safeImageSrc } from "@/lib/utils";
import { setUi } from "@/stores/ui";
import { Popover } from "./ui/menu";

export const revealSource = (s: Pick<SourceRef, "noteId" | "quote">) => setUi({ reveal: { noteId: s.noteId, quote: s.quote }, panelDrawer: false });

export function Citation({ source }: { source: SourceRef }) {
  return (
    <Popover className="w-80 max-w-[calc(100vw-2rem)]" align="center" trigger={
      <button type="button" aria-label={`Source ${source.n}: ${source.noteTitle}`} className="relative mx-0.5 inline-grid h-[1.35em] min-w-[1.35em] place-items-center rounded bg-cyan-soft px-1 align-baseline text-[0.78em] font-semibold text-cyan-text tabular-nums transition-colors after:absolute after:-inset-1.5 hover:bg-cyan/25">{source.n}</button>
    }>
      <p className="font-semibold">{source.noteTitle}</p>
      {(source.page || source.heading) && <p className="text-xs text-faint">{source.page ? `Page ${source.page}` : source.heading}</p>}
      <blockquote className="mt-2 border-l-2 border-cyan/50 pl-2.5 text-sm text-muted">{source.quote}</blockquote>
      <Link href={`/notes/${source.noteId}`} onClick={() => revealSource(source)} className="mt-3 inline-block text-sm font-medium text-violet-text hover:underline">Open in note</Link>
    </Popover>
  );
}

function render(node: DocNode, key: number, sources: Map<number, SourceRef>): ReactNode {
  const kids = () => node.content?.map((c, i) => render(c, i, sources));
  switch (node.type) {
    case "text": {
      let out: ReactNode = node.text;
      const marks = new Map(node.marks?.map((m) => [m.type, m]));
      if (sources.size && !marks.has("code")) {
        out = (node.text ?? "").split(/(\[\d{1,2}\])/).map((part, i) => {
          const source = /^\[\d+\]$/.test(part) ? sources.get(Number(part.slice(1, -1))) : undefined;
          return source ? <Citation key={i} source={source} /> : <Fragment key={i}>{part}</Fragment>;
        });
      }
      if (marks.has("code")) out = <code>{out}</code>;
      if (marks.has("bold")) out = <strong>{out}</strong>;
      if (marks.has("italic")) out = <em>{out}</em>;
      if (marks.has("strike")) out = <s>{out}</s>;
      if (marks.has("underline")) out = <u>{out}</u>;
      const href = safeHref(marks.get("link")?.attrs?.href);
      if (href) out = <a href={href} target="_blank" rel="noopener noreferrer nofollow">{out}</a>;
      return <Fragment key={key}>{out}</Fragment>;
    }
    case "hardBreak": return <br key={key} />;
    case "noteLink": return <Link key={key} className="note-link" href={`/notes/${String(node.attrs?.noteId)}`}>{String(node.attrs?.label)}</Link>;
    case "paragraph": return <p key={key}>{kids()}</p>;
    case "heading": return <h3 key={key}>{kids()}</h3>;
    case "bulletList": return <ul key={key}>{kids()}</ul>;
    case "orderedList": return <ol key={key} start={Number(node.attrs?.start ?? 1)}>{kids()}</ol>;
    case "taskList": return <ul key={key} data-type="taskList">{kids()}</ul>;
    case "taskItem": return <li key={key} data-checked={Boolean(node.attrs?.checked)}><label><input type="checkbox" checked={Boolean(node.attrs?.checked)} disabled readOnly aria-label="Task" /></label><div>{kids()}</div></li>;
    case "listItem": return <li key={key}>{node.content?.length === 1 && node.content[0]!.type === "paragraph" ? node.content[0]!.content?.map((c, i) => render(c, i, sources)) : kids()}</li>;
    case "blockquote": return <blockquote key={key}>{kids()}</blockquote>;
    case "callout": return <div key={key} className="callout" data-tone={String(node.attrs?.tone)}><div className="callout-body">{kids()}</div></div>;
    case "codeBlock": return <pre key={key}><code>{kids()}</code></pre>;
    case "horizontalRule": return <hr key={key} />;
    case "table": return <div key={key} className="tableWrapper"><table><tbody>{kids()}</tbody></table></div>;
    case "tableRow": return <tr key={key}>{kids()}</tr>;
    case "tableHeader": return <th key={key}>{kids()}</th>;
    case "tableCell": return <td key={key}>{kids()}</td>;
    case "image": {
      const src = safeImageSrc(node.attrs?.src);
      return src ? <img key={key} src={src} alt={String(node.attrs?.alt ?? "")} /> : null;
    }
    default: return <Fragment key={key}>{kids()}</Fragment>;
  }
}

const NONE: SourceRef[] = [];

/** Renders Markdown as React elements. Nothing is ever parsed as HTML. */
export function RichText({ markdown, sources = NONE, className = "prose prose-sm" }: { markdown: string; sources?: SourceRef[]; className?: string }) {
  const doc = useMemo(() => markdownToDoc(markdown), [markdown]);
  const byNumber = useMemo(() => new Map(sources.map((s) => [s.n, s])), [sources]);
  return <div className={className}>{doc.content?.map((n, i) => render(n, i, byNumber))}</div>;
}
