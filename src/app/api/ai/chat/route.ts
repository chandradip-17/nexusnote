import type Anthropic from "@anthropic-ai/sdk";
import type { SourceRef } from "@/types";
import { BASE, anthropic, asData, toApiError, today } from "@/lib/ai/server/claude";
import { CHAT_SYSTEM } from "@/lib/ai/server/prompts";
import { searchPassages, type Passage } from "@/lib/retrieval/server";
import { ApiError, authorize, errorResponse, readJson } from "@/lib/validation/api";
import { ChatRequest } from "@/lib/validation/requests";

export const maxDuration = 120;

const describe = (p: Passage) => [p.heading && `Section: ${p.heading}`, p.page && `Page ${p.page}`].filter(Boolean).join(". ");

/**
 * Streams newline-delimited JSON. Each passage is sent as a document with citations
 * enabled, so sources come from the API's own pointers and not from parsing prose.
 */
export async function POST(request: Request) {
  try {
    const { db } = await authorize(request, "ai");
    const body = await readJson(request, ChatRequest);
    let passages: Passage[] = body.chunks;
    if (body.workspaceId) {
      if (!db) throw new ApiError(401, "sign_in", "Sign in to ask about cloud notes.");
      passages = await searchPassages(db, body.workspaceId, body.question, { noteId: body.noteId, limit: 12 });
    }
    const api = anthropic();

    const content: Anthropic.Beta.BetaContentBlockParam[] = passages.map((p) => ({
      type: "document",
      title: (p.noteTitle || "Untitled").slice(0, 200),
      ...(describe(p) && { context: describe(p) }),
      source: { type: "text", media_type: "text/plain", data: p.text || p.noteTitle || "(empty)" },
      citations: { enabled: true },
    }));
    content.push({
      type: "text",
      text: [
        `Today is ${today()}.`,
        body.tasks.length ? asData("task_list", body.tasks) : "",
        passages.length ? "" : "No passages in the notes matched this question.",
        `Scope: ${body.noteId ? "one note" : "the whole workspace"}.`,
        `Question: ${body.question}`,
      ].filter(Boolean).join("\n\n"),
    });

    const stream = api.beta.messages.stream(
      {
        ...BASE,
        max_tokens: 16_000,
        system: CHAT_SYSTEM,
        output_config: { effort: "low" },
        messages: [...body.history.map((m) => ({ role: m.role, content: m.text })), { role: "user", content }],
      },
      { signal: request.signal },
    );

    const encoder = new TextEncoder();
    const sources: SourceRef[] = [];
    const cite = (index: number, quote: string): number | null => {
      const p = passages[index];
      if (!p) return null;
      const trimmed = quote.trim();
      const hit = sources.find((s) => s.noteId === p.noteId && s.quote === trimmed);
      if (hit) return hit.n;
      const n = sources.length + 1;
      sources.push({ n, noteId: p.noteId, noteTitle: p.noteTitle, heading: p.heading, page: p.page, quote: trimmed });
      return n;
    };

    return new Response(
      new ReadableStream({
        async start(controller) {
          const send = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          try {
            let pending: number[] = [];
            for await (const event of stream) {
              if (event.type === "content_block_delta" && event.delta.type === "text_delta") send({ type: "delta", text: event.delta.text });
              else if (event.type === "content_block_delta" && event.delta.type === "citations_delta") {
                const citation = event.delta.citation;
                const n = "document_index" in citation ? cite(citation.document_index, citation.cited_text) : null;
                if (n && !pending.includes(n)) pending.push(n);
              } else if (event.type === "content_block_stop" && pending.length) {
                send({ type: "sources", sources, engine: "claude" });
                send({ type: "delta", text: ` ${pending.map((n) => `[${n}]`).join("")}` });
                pending = [];
              }
            }
            const final = await stream.finalMessage();
            if (final.stop_reason === "refusal") throw new ApiError(422, "refused", "The AI declined to answer this question.");
            if (final.stop_reason === "max_tokens") send({ type: "delta", text: "\n\n*The answer was cut off because it got too long.*" });
            send({ type: "sources", sources, engine: "claude" });
          } catch (error) {
            const mapped = toApiError(error);
            if (!(mapped instanceof ApiError)) console.error("[chat]", mapped instanceof Error ? mapped.message : "unknown error");
            if (!request.signal.aborted) {
              send(mapped instanceof ApiError ? { type: "error", error: mapped.message, code: mapped.code } : { type: "error", error: "The answer stopped unexpectedly. Try again.", code: "internal" });
            }
          } finally {
            controller.close();
          }
        },
        cancel: () => stream.abort(),
      }),
      { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } },
    );
  } catch (error) {
    return errorResponse(toApiError(error));
  }
}
