import type { DocNode } from "@/types";
import { inlineText } from "./doc";

const CALLOUT_LABEL: Record<string, string> = { note: "NOTE", insight: "TIP", warning: "WARNING" };

function inline(nodes: DocNode[] = []): string {
  return nodes
    .map((node) => {
      if (node.type === "hardBreak") return "  \n";
      if (node.type === "noteLink") return `[[${String(node.attrs?.label ?? "")}]]`;
      if (node.type !== "text") return inline(node.content);
      const raw = node.text ?? "";
      const marks = new Map(node.marks?.map((m) => [m.type, m]));
      if (marks.has("code")) return `\`${raw}\``;
      // Emphasis markers must touch non-space characters, so padding moves outside.
      const [, lead = "", core = "", tail = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw) ?? [];
      if (!core) return raw;
      let text = core.replace(/([\\*_`[\]])/g, "\\$1");
      if (marks.has("bold")) text = `**${text}**`;
      if (marks.has("italic")) text = `*${text}*`;
      if (marks.has("strike")) text = `~~${text}~~`;
      if (marks.has("underline")) text = `<u>${text}</u>`;
      const href = marks.get("link")?.attrs?.href;
      if (href) text = `[${text}](${String(href)})`;
      return lead + text + tail;
    })
    .join("");
}

const indent = (text: string, pad: string) => text.split("\n").map((l, i) => (i && l ? pad + l : l)).join("\n");

function block(node: DocNode): string {
  switch (node.type) {
    case "heading":
      return `${"#".repeat(Number(node.attrs?.level ?? 1))} ${inline(node.content)}`;
    case "paragraph":
      return inline(node.content);
    case "codeBlock":
      return `\`\`\`${String(node.attrs?.language ?? "")}\n${inlineText(node)}\n\`\`\``;
    case "horizontalRule":
      return "---";
    case "image":
      return `![${String(node.attrs?.alt ?? "")}](${String(node.attrs?.src ?? "")})`;
    case "blockquote":
      return body(node).split("\n").map((l) => `> ${l}`.trimEnd()).join("\n");
    case "callout":
      return [`[!${CALLOUT_LABEL[String(node.attrs?.tone)] ?? "NOTE"}]`, ...body(node).split("\n")].map((l) => `> ${l}`.trimEnd()).join("\n");
    case "bulletList":
      return (node.content ?? []).map((item) => `- ${indent(items(item), "  ")}`).join("\n");
    case "orderedList":
      return (node.content ?? [])
        .map((item, i) => `${Number(node.attrs?.start ?? 1) + i}. ${indent(items(item), "   ")}`)
        .join("\n");
    case "taskList":
      return (node.content ?? []).map((item) => `- [${item.attrs?.checked ? "x" : " "}] ${indent(items(item), "  ")}`).join("\n");
    case "table": {
      const rows = (node.content ?? []).map((row) =>
        (row.content ?? []).map((cell) => (cell.content ?? []).map((c) => inline(c.content)).join(" ").replace(/\|/g, "\\|").replace(/\s*\n/g, " ")),
      );
      const [head = [], ...rest] = rows;
      const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
      return [line(head), line(head.map(() => "---")), ...rest.map(line)].join("\n");
    }
    default:
      return body(node);
  }
}

const items = (item: DocNode) => (item.content ?? []).map(block).join("\n");
const body = (node: DocNode) => (node.content ?? []).map(block).join("\n\n");

export function docToMarkdown(doc: DocNode, title?: string): string {
  const text = body(doc).replace(/\n{3,}/g, "\n\n").trim();
  return `${title ? `# ${title}\n\n` : ""}${text}\n`;
}
