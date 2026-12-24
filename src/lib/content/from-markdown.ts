import { marked, type Token, type Tokens } from "marked";
import type { DocNode } from "@/types";
import { safeHref, safeImageSrc } from "@/lib/utils";

export type LinkResolver = (title: string) => string | null;
type Mark = NonNullable<DocNode["marks"]>[number];

const CALLOUT = /^\[!(NOTE|INSIGHT|WARNING|TIP|IMPORTANT|CAUTION)\]\s*/i;
const CALLOUT_TONE: Record<string, string> = {
  note: "note", tip: "insight", insight: "insight", important: "insight", warning: "warning", caution: "warning",
};

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function textNodes(raw: string, marks: Mark[], resolve?: LinkResolver): DocNode[] {
  const out: DocNode[] = [];
  const push = (text: string) => {
    if (text) out.push({ type: "text", text, ...(marks.length && { marks }) });
  };
  let last = 0;
  for (const match of raw.matchAll(/\[\[([^[\]\n]{1,200})\]\]/g)) {
    const label = match[1]!.trim();
    const noteId = resolve?.(label);
    if (!noteId) continue; // An unknown title stays as literal [[text]].
    push(raw.slice(last, match.index));
    out.push({ type: "noteLink", attrs: { noteId, label } });
    last = match.index + match[0].length;
  }
  push(raw.slice(last));
  return out;
}

function inline(tokens: Token[] | undefined, marks: Mark[], resolve?: LinkResolver): DocNode[] {
  const out: DocNode[] = [];
  let underline = false;
  for (const token of tokens ?? []) {
    const active = underline ? [...marks, { type: "underline" }] : marks;
    switch (token.type) {
      case "strong":
        out.push(...inline(token.tokens, [...active, { type: "bold" }], resolve));
        break;
      case "em":
        out.push(...inline(token.tokens, [...active, { type: "italic" }], resolve));
        break;
      case "del":
        out.push(...inline(token.tokens, [...active, { type: "strike" }], resolve));
        break;
      case "codespan":
        out.push({ type: "text", text: decode(token.text), marks: [{ type: "code" }] });
        break;
      case "link": {
        const href = safeHref(token.href);
        out.push(...inline(token.tokens, href ? [...active, { type: "link", attrs: { href } }] : active, resolve));
        break;
      }
      case "image": {
        const src = safeImageSrc(token.href);
        if (src) out.push({ type: "image", attrs: { src, alt: token.text } });
        break;
      }
      case "br":
        out.push({ type: "hardBreak" });
        break;
      case "html":
        if (/^<u>$/i.test(token.raw)) underline = true;
        else if (/^<\/u>$/i.test(token.raw)) underline = false;
        else if (/^<br\s*\/?>$/i.test(token.raw)) out.push({ type: "hardBreak" });
        else out.push(...textNodes(token.raw, active, resolve)); // Unknown HTML is kept as text, never parsed.
        break;
      case "checkbox":
        break;
      default: {
        const nested = (token as Tokens.Text).tokens;
        if (nested?.length) out.push(...inline(nested, active, resolve));
        else out.push(...textNodes(decode("text" in token ? String(token.text) : token.raw), active, resolve));
      }
    }
  }
  return out;
}

/** Images are block nodes in the editor schema, so they are lifted out of paragraphs. */
function paragraph(nodes: DocNode[]): DocNode[] {
  const out: DocNode[] = [];
  let run: DocNode[] = [];
  const flush = () => {
    if (run.some((n) => n.type !== "text" || n.text?.trim())) out.push({ type: "paragraph", content: run });
    run = [];
  };
  for (const node of nodes) {
    if (node.type === "image") {
      flush();
      out.push(node);
    } else run.push(node);
  }
  flush();
  return out;
}

const orEmpty = (nodes: DocNode[]) => (nodes.length ? nodes : [{ type: "paragraph" }]);

function blocks(tokens: Token[], resolve?: LinkResolver): DocNode[] {
  const out: DocNode[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "heading":
        out.push({
          type: "heading",
          attrs: { level: Math.min(token.depth, 3) },
          content: inline(token.tokens, [], resolve).filter((n) => n.type !== "image"),
        });
        break;
      case "paragraph":
      case "text":
        out.push(...paragraph(inline(token.tokens ?? [token], [], resolve)));
        break;
      case "code":
        out.push({
          type: "codeBlock",
          attrs: { language: token.lang || null },
          ...(token.text && { content: [{ type: "text", text: token.text }] }),
        });
        break;
      case "hr":
        out.push({ type: "horizontalRule" });
        break;
      case "blockquote": {
        const quote = token as Tokens.Blockquote;
        const callout = CALLOUT.exec(quote.text);
        if (callout) {
          const body = quote.text.slice(callout[0].length);
          out.push({
            type: "callout",
            attrs: { tone: CALLOUT_TONE[callout[1]!.toLowerCase()] ?? "note" },
            content: orEmpty(blocks(marked.lexer(body), resolve)),
          });
        } else out.push({ type: "blockquote", content: orEmpty(blocks(quote.tokens, resolve)) });
        break;
      }
      case "list": {
        const list = token as Tokens.List;
        const isTask = list.items.length > 0 && list.items.every((i) => i.task);
        const items = list.items.map((item) => {
          let content = blocks(item.tokens.filter((t) => t.type !== "checkbox"), resolve);
          if (content[0]?.type !== "paragraph") content = [{ type: "paragraph" }, ...content];
          return isTask
            ? { type: "taskItem", attrs: { checked: Boolean(item.checked) }, content }
            : { type: "listItem", content };
        });
        if (isTask) out.push({ type: "taskList", content: items });
        else if (list.ordered) out.push({ type: "orderedList", attrs: { start: Number(list.start) || 1 }, content: items });
        else out.push({ type: "bulletList", content: items });
        break;
      }
      case "table": {
        const table = token as Tokens.Table;
        const cell = (type: string) => (c: Tokens.TableCell) => ({
          type,
          content: orEmpty(paragraph(inline(c.tokens, [], resolve).filter((n) => n.type !== "image"))),
        });
        out.push({
          type: "table",
          content: [
            { type: "tableRow", content: table.header.map(cell("tableHeader")) },
            ...table.rows.map((row) => ({ type: "tableRow", content: row.map(cell("tableCell")) })),
          ],
        });
        break;
      }
      case "html":
        if (token.raw.trim()) out.push({ type: "paragraph", content: textNodes(token.raw.trim(), [], resolve) });
        break;
      default:
        break;
    }
  }
  return out;
}

export function markdownToDoc(markdown: string, resolve?: LinkResolver): DocNode {
  return { type: "doc", content: orEmpty(blocks(marked.lexer(markdown.replace(/\r\n?/g, "\n"), { gfm: true }), resolve)) };
}

/** Plain text (no markdown interpretation): blank lines separate paragraphs. */
export function textToDoc(text: string): DocNode {
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return {
    type: "doc",
    content: orEmpty(
      paragraphs.map((p) => ({
        type: "paragraph",
        content: p.split("\n").flatMap((line, i): DocNode[] =>
          i === 0 ? [{ type: "text", text: line }] : line ? [{ type: "hardBreak" }, { type: "text", text: line }] : [],
        ),
      })),
    ),
  };
}

export const looksLikeMarkdown = (text: string) =>
  /^(#{1,3} |[-*] |\d+\. |> |```|\|.+\||- \[[ x]\] )/m.test(text) || /\*\*[^*\n]+\*\*/.test(text);
