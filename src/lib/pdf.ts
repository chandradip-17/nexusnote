export const PDF_LIMITS = { bytes: 15 * 1024 * 1024, pages: 200 };

export class PdfError extends Error {}

export interface PdfContent {
  pages: string[];
  title: string | null;
}

/** Rejoins the hard line breaks of a printed page into paragraphs. */
export function unwrapLines(text: string): string {
  const out: string[] = [];
  let open = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) {
      open = false;
      continue;
    }
    const startsItem = /^([•\-–*▪]|\d+[.)])\s/.test(line);
    if (open && !startsItem) {
      const last = out[out.length - 1]!;
      out[out.length - 1] = /[a-z]-$/.test(last) && /^[a-z]/.test(line) ? last.slice(0, -1) + line : `${last} ${line}`;
    } else out.push(line.replace(/^[•▪–]\s/, "- "));
    // A short line or one that ends a sentence closes its paragraph.
    open = line.length > 45 && !/[.!?:]$/.test(line);
  }
  return out.join("\n");
}

/** Reads the text of a PDF in the browser. The file itself is never uploaded. */
export async function readPdf(file: File, onProgress: (page: number, total: number) => void, signal: AbortSignal): Promise<PdfContent> {
  if (file.size > PDF_LIMITS.bytes) throw new PdfError("PDFs can be up to 15 MB. Try splitting this one.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) throw new PdfError("This file isn't a PDF, even if its name says so.");

  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes).catch((error: unknown) => {
    throw new PdfError(error instanceof Error && /password/i.test(`${error.name} ${error.message}`) ? "This PDF is password protected. Save an unlocked copy and try again." : "This PDF is damaged or uses a format that can't be read.");
  });
  if (pdf.numPages > PDF_LIMITS.pages) throw new PdfError(`PDFs can have up to ${PDF_LIMITS.pages} pages. This one has ${pdf.numPages}.`);

  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    signal.throwIfAborted();
    onProgress(i, pdf.numPages);
    const content = await (await pdf.getPage(i)).getTextContent();
    let text = "";
    let bottom: number | null = null;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Number(item.transform[5]);
      const height = item.height || 10;
      // A gap taller than the line spacing is a paragraph break.
      if (bottom !== null && item.str.trim() && bottom - y > height * 1.9) text += "\n";
      text += item.str + (item.hasEOL ? "\n" : "");
      if (item.str.trim()) bottom = y;
    }
    pages.push(unwrapLines(text));
  }
  if (pages.join("").replace(/\s/g, "").length < 20) throw new PdfError("No text was found. This looks like a scan, and scanned pages need text recognition first.");
  const info = (await pdf.getMetadata().catch(() => null))?.info as { Title?: unknown } | undefined;
  const title = typeof info?.Title === "string" && info.Title.trim().length > 2 && !/^(untitled|microsoft word)/i.test(info.Title) ? info.Title.trim() : null;
  return { pages, title };
}

/** Headings named "Page N" let citations point at the page a passage came from. */
export const pdfMarkdown = (pages: string[]): string =>
  pages.map((p, i) => (p.trim() ? `## Page ${i + 1}\n\n${p.split("\n").map((l) => l.replace(/^([#>])/, "\\$1")).join("\n\n")}` : "")).filter(Boolean).join("\n\n");
