import { createAuthClient, isAuthError } from "@neon/auth/next";
import { DATA_PATH, cloudEnabled, connect, reuseToken, type Db } from "./neon";

let auth: ReturnType<typeof createAuthClient> | null = null;
let db: Db | null = null;

/** Sign-in calls go to /api/auth on this site, which keeps the session in an HTTP-only cookie. */
export function browserAuth() {
  return (auth ??= createAuthClient());
}

async function requestToken(): Promise<string | null> {
  try {
    return (await browserAuth().token()).data?.token ?? null;
  } catch (error) {
    if (isAuthError(error) && error.status === 401) return null;
    throw error;
  }
}

/** The database as the signed-in user, or null when Neon is not configured. */
export function browserDb(): Db | null {
  if (!cloudEnabled) return null;
  return (db ??= connect(window.location.origin + DATA_PATH, reuseToken(requestToken)));
}

export async function isSignedIn(): Promise<boolean> {
  return cloudEnabled && Boolean((await browserAuth().getSession()).data?.user);
}
