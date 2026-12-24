import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { ApiError } from "@/lib/validation/api";
import { config } from "./config";

let client: Anthropic | null = null;

export function anthropic(): Anthropic {
  if (!config.anthropic) throw new ApiError(503, "not_configured", "Live AI isn't configured. Add ANTHROPIC_API_KEY to turn it on.");
  // The SDK retries rate limits, overloads and connection failures with backoff.
  client ??= new Anthropic({ maxRetries: 2, timeout: 90_000 });
  return client;
}

/** Shared by every request. If a safety classifier declines, the API retries on a fallback model. */
export const BASE = {
  model: config.model,
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
} satisfies Partial<Anthropic.Beta.MessageCreateParams>;

/** Maps SDK failures to messages a person can act on. Never leaks provider details. */
export function toApiError(error: unknown): unknown {
  if (error instanceof ApiError) return error;
  if (error instanceof Anthropic.APIUserAbortError) return new ApiError(499, "cancelled", "The request was cancelled.");
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new ApiError(504, "timeout", "The AI took too long to answer. Try again, or use a shorter note.");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
    return new ApiError(503, "bad_credentials", "The server's Anthropic API key was rejected. Check ANTHROPIC_API_KEY.");
  if (error instanceof Anthropic.RateLimitError) {
    const wait = Number(error.headers?.get("retry-after")) || 30;
    return new ApiError(429, "rate_limited", `The AI service is busy. Try again in ${wait} seconds.`, wait);
  }
  if (error instanceof Anthropic.BadRequestError) {
    console.error("[claude] bad request:", error.message);
    return new ApiError(502, "rejected", "The AI service rejected this request. The server log has the details.");
  }
  if (error instanceof Anthropic.APIConnectionError) return new ApiError(502, "unreachable", "The AI service couldn't be reached.");
  if (error instanceof Anthropic.APIError) return new ApiError(502, "upstream", "The AI service had a problem. Try again in a moment.");
  return error;
}

function assertComplete(stop: string | null) {
  if (stop === "refusal") throw new ApiError(422, "refused", "The AI declined to work with this content.");
  if (stop === "max_tokens" || stop === "model_context_window_exceeded") throw new ApiError(422, "too_long", "This is too long to process in one go. Try a shorter note or selection.");
}

const ATTEMPTS = 2;

const textOf = (blocks: Anthropic.Beta.BetaContentBlock[]) => blocks.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");

function parseJson<T extends z.ZodType>(schema: T, text: string): z.infer<T> | null {
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Structured output validated with Zod. Malformed output is retried once, then reported. */
export async function structured<T extends z.ZodType>(options: { schema: T; system: string; prompt: string; signal?: AbortSignal; maxTokens?: number }): Promise<z.infer<T>> {
  // The schema goes without the SDK's parser, which would throw on a refused or
  // cut-off reply before its stop reason could be read.
  const { type, schema } = betaZodOutputFormat(options.schema);
  try {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const message = await anthropic()
        .beta.messages.stream(
          {
            ...BASE,
            max_tokens: options.maxTokens ?? 16_000,
            system: options.system,
            messages: [{ role: "user", content: options.prompt }],
            output_config: { effort: "medium", format: { type, schema } },
          },
          { signal: options.signal },
        )
        .finalMessage();
      assertComplete(message.stop_reason);
      if (message.stop_reason !== "end_turn") continue;
      // After a mid-reply handover the fallback model may finish the text or start again.
      const own = message.content.slice(message.content.findLastIndex((b) => b.type === "fallback") + 1);
      const result = parseJson(options.schema, textOf(message.content)) ?? parseJson(options.schema, textOf(own));
      if (result !== null) return result;
    }
  } catch (error) {
    throw toApiError(error);
  }
  throw new ApiError(502, "invalid_output", "The AI returned a malformed result twice. Nothing was changed. Try again.");
}

export async function plainText(options: { system: string; prompt: string; signal?: AbortSignal }): Promise<string> {
  try {
    const message = await anthropic()
      .beta.messages.stream(
        { ...BASE, max_tokens: 32_000, system: options.system, output_config: { effort: "low" }, messages: [{ role: "user", content: options.prompt }] },
        { signal: options.signal },
      )
      .finalMessage();
    assertComplete(message.stop_reason);
    const text = textOf(message.content).trim();
    if (!text) throw new ApiError(502, "invalid_output", "The AI returned an empty result. Try again.");
    return text;
  } catch (error) {
    throw toApiError(error);
  }
}

/** Notes go into prompts as JSON, so their text cannot close a delimiter and pose as instructions. */
export const asData = (label: string, value: unknown) => `<${label}>\n${JSON.stringify(value).replace(/</g, "\\u003c")}\n</${label}>`;
export const today = () => new Date().toLocaleDateString("en-CA", { weekday: "long", year: "numeric", month: "2-digit", day: "2-digit" });
