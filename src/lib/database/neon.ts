import { NeonPostgrestClient, fetchWithToken } from "@neon/postgrest-js";

export type Db = NeonPostgrestClient;

/** Set in next.config.ts when this build has all three Neon settings. */
export const cloudEnabled = process.env.CLOUD_ENABLED === "true";

/** Where src/proxy.ts listens for the browser's database requests. */
export const DATA_PATH = "/api/data";

/** The Neon Data API as one user. Row-level security applies to every query. */
export function connect(dataApiUrl: string, getToken: () => Promise<string | null>): Db {
  return new NeonPostgrestClient({
    dataApiUrl,
    options: { global: { fetch: fetchWithToken(getToken) } },
  });
}

/** When a token stops working, in milliseconds. */
export function tokenExpiry(token: string): number {
  try {
    const body = token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(body)) as { exp: number }).exp * 1000 || 0;
  } catch {
    return 0;
  }
}

/** Shares one token between requests, and asks for a new one shortly before it expires. */
export function reuseToken(request: () => Promise<string | null>, now = Date.now): () => Promise<string | null> {
  let current: Promise<string | null> | null = null;
  let goodUntil = 0;
  return () => {
    if (current && now() < goodUntil) return current;
    goodUntil = Infinity; // Callers that arrive while the request runs share it.
    current = request().then(
      (token) => {
        goodUntil = token ? tokenExpiry(token) - 60_000 : 0;
        return token;
      },
      (error: unknown) => {
        goodUntil = 0;
        throw error;
      },
    );
    return current;
  };
}
