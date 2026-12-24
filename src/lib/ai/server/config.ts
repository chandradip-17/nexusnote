import "server-only";

const flag = (value: string | undefined) => value === "true" || value === "1";

export const config = {
  get anthropic() {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  },
  model: process.env.ANTHROPIC_MODEL || "claude-opus-5-6",
  get supabase() {
    return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  },
  get transcription() {
    return Boolean(process.env.TRANSCRIPTION_API_KEY);
  },
  get embeddings() {
    return Boolean(process.env.EMBEDDING_API_KEY);
  },
  /**
   * A public deployment without accounts would let anyone spend the API key, so
   * live AI needs either a signed-in user, local development, or an explicit opt-in.
   */
  get anonymousAi() {
    return process.env.NODE_ENV !== "production" || flag(process.env.ALLOW_ANONYMOUS_AI);
  },
};
