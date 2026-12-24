import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { config } from "@/lib/ai/server/config";
import { serverSupabase } from "@/lib/auth/server";
import { createRateLimiter } from "./rate-limit";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter?: number) {
    super(message);
  }
}

export interface Caller {
  userId: string | null;
  db: SupabaseClient | null;
}

const limiters = {
  ai: createRateLimiter({ limit: Number(process.env.AI_REQUESTS_PER_MINUTE) || 20, windowMs: 60_000 }),
  light: createRateLimiter({ limit: 60, windowMs: 60_000 }),
};

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status, headers: error.retryAfter ? { "retry-after": String(error.retryAfter) } : undefined },
    );
  }
  console.error("[api]", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
  return Response.json({ error: "Something went wrong on the server. Try again in a moment.", code: "internal" }, { status: 500 });
}

/** Rejects cross-site browser requests; cookies alone must not be enough to act. */
export function assertSameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw new ApiError(403, "forbidden", "Cross-site requests are not allowed.");
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    let from: string;
    try {
      from = new URL(origin).host;
    } catch {
      throw new ApiError(403, "forbidden", "Invalid origin.");
    }
    if (host !== from) throw new ApiError(403, "forbidden", "Cross-site requests are not allowed.");
  }
}

export async function authorize(request: Request, kind: keyof typeof limiters): Promise<Caller> {
  assertSameOrigin(request);
  const db = await serverSupabase();
  const userId = db ? ((await db.auth.getUser()).data.user?.id ?? null) : null;
  if (!userId && !config.anonymousAi) {
    throw new ApiError(401, "sign_in", config.supabase ? "Sign in to use live AI." : "Live AI is turned off for anonymous visitors on this deployment.");
  }
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const wait = limiters[kind].take(userId ?? `ip:${address}`);
  if (wait) throw new ApiError(429, "rate_limited", `Too many requests. Try again in ${wait} seconds.`, wait);
  return { userId, db: userId ? db : null };
}

/** Reads a JSON body with a hard size cap, then validates it. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T, maxBytes = 1_000_000): Promise<z.infer<T>> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new ApiError(413, "too_large", "That request is too large.");
  const raw = await request.text();
  if (raw.length > maxBytes) throw new ApiError(413, "too_large", "That request is too large.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "invalid_request", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "invalid_request", `Invalid request: ${issue?.path.join(".") || "body"} ${issue?.message ?? ""}`.trim());
  }
  return parsed.data;
}
