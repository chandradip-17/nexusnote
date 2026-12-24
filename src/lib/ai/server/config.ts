import "server-only";

const flag = (value: string | undefined) => value === "true" || value === "1";

export const config = {
  get anthropic() {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  },
  model: process.env.ANTHROPIC_MODEL || "claude-opus-5-6",
  /** Accounts and cloud workspaces need all three Neon settings. */
  get cloud() {
    return Boolean(process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_COOKIE_SECRET && process.env.NEON_DATA_API_URL);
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
