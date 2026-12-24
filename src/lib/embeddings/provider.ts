import "server-only";
import { z } from "zod";

/** Must match the vector(1024) column in supabase/migrations. */
export const EMBEDDING_DIMENSIONS = 1024;

const PROVIDERS = {
  voyage: { url: "https://ai.mongodb.com/v1/embeddings", model: "voyage-4", dimensionField: "output_dimension", usesInputType: true },
  openai: { url: "https://api.openai.com/v1/embeddings", model: "text-embedding-3-small", dimensionField: "dimensions", usesInputType: false },
} as const;

const ResponseSchema = z.object({ data: z.array(z.object({ index: z.number(), embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS) })) });

export function embeddingConfig() {
  const apiKey = process.env.EMBEDDING_API_KEY;
  if (!apiKey) return null;
  const name = process.env.EMBEDDING_PROVIDER === "openai" ? "openai" : "voyage";
  const provider = PROVIDERS[name];
  return { ...provider, apiKey, url: process.env.EMBEDDING_API_URL || provider.url, model: process.env.EMBEDDING_MODEL || provider.model };
}

/** Embeds texts in batches. Retries rate limits and server errors, up to three attempts. */
export async function embed(texts: string[], kind: "query" | "document"): Promise<{ vectors: number[][]; model: string }> {
  const settings = embeddingConfig();
  if (!settings) throw new Error("No embedding provider is configured.");
  const vectors: number[][] = [];
  for (let from = 0; from < texts.length; from += 64) {
    const input = texts.slice(from, from + 64);
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(settings.url, {
        method: "POST",
        headers: { authorization: `Bearer ${settings.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ input, model: settings.model, [settings.dimensionField]: EMBEDDING_DIMENSIONS, ...(settings.usesInputType && { input_type: kind }) }),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) {
        const { data } = ResponseSchema.parse(await response.json());
        if (data.length !== input.length) throw new Error("The embedding provider returned the wrong number of vectors.");
        vectors.push(...data.sort((a, b) => a.index - b.index).map((d) => d.embedding));
        break;
      }
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= 3) throw new Error(`Embedding request failed with status ${response.status}.`);
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  return { vectors, model: settings.model };
}
