import { describe, expect, it } from "vitest";
import { docText, linkedNoteIds } from "@/lib/content/doc";
import { markdownToDoc, textToDoc } from "@/lib/content/from-markdown";
import { docToMarkdown } from "@/lib/content/to-markdown";
import { pdfMarkdown, unwrapLines } from "@/lib/pdf";
import { chunkNote } from "@/lib/retrieval/chunk";
import { safeHref, safeImageSrc } from "@/lib/utils";

const SAMPLE = `## Plan

Some **bold**, *italic* and \`code\` with a [link](https://example.com).

- one
- two

1. first
2. second

- [ ] open
- [x] done

> quoted

\`\`\`ts
const a = 1;
\`\`\`

| A | B |
| --- | --- |
| 1 | 2 |`;

describe("markdown", () => {
  it("survives a round trip", () => {
    const once = docToMarkdown(markdownToDoc(SAMPLE));
    expect(docToMarkdown(markdownToDoc(once))).toBe(once);
    for (const part of ["## Plan", "**bold**", "[link](https://example.com)", "- [x] done", "> quoted", "const a = 1;", "| 1 | 2 |"]) expect(once).toContain(part);
  });

  it("turns [[titles]] into links to existing notes only", () => {
    const doc = markdownToDoc("See [[Pricing]] and [[Nowhere]].", (t) => (t === "Pricing" ? "n1" : null));
    expect(linkedNoteIds(doc)).toEqual(["n1"]);
    expect(docText(doc)).toContain("Nowhere");
  });

  it("drops scripts, event handlers and unsafe addresses", () => {
    const doc = JSON.stringify(markdownToDoc('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n![y](javascript:alert(1))'));
    expect(doc).not.toMatch(/"(href|src)":"javascript:/i);
    expect(doc).not.toContain('"type":"script"');
    for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,<script>", "vbscript:x"]) expect(safeHref(bad)).toBeNull();
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeImageSrc("data:image/svg+xml,<svg onload=alert(1)>")).toBeNull();
  });

  it("keeps plain text plain", () => {
    expect(docText(textToDoc("# not a heading\nsecond line"))).toContain("# not a heading");
  });
});

describe("chunks and pages", () => {
  it("records the PDF page each passage came from", () => {
    const md = pdfMarkdown(["Alpha discusses pricing in detail.", "", "Gamma covers latency."]);
    const chunks = chunkNote({ id: "p", title: "Paper", content: markdownToDoc(md) });
    expect(chunks.find((c) => c.text.includes("Alpha"))?.page).toBe(1);
    expect(chunks.find((c) => c.text.includes("Gamma"))?.page).toBe(3);
  });

  it("rejoins printed lines and hyphenated words", () => {
    const text = unwrapLines("Retrieval augmented generation gives a model the docu-\nments it needs before it answers.\n• first point\n• second point");
    expect(text).toBe("Retrieval augmented generation gives a model the documents it needs before it answers.\n- first point\n- second point");
  });
});
