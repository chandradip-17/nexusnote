import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { cookies } from "next/headers";
import { config } from "@/lib/ai/server/config";
import { connect, reuseToken, type Db } from "@/lib/database/neon";

let instance: ReturnType<typeof createNeonAuth> | null = null;

/** Neon Auth, or null when it is not configured. */
export function neonAuth() {
  if (!config.cloud) return null;
  return (instance ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
  }));
}

/** False for visitors who never signed in, so they cost no request to Neon and don't depend on it. */
export async function hasSessionCookie(): Promise<boolean> {
  return (await cookies()).getAll().some((c) => c.name.endsWith("neon-auth.session_token"));
}

export interface SignedIn {
  userId: string;
  email: string;
  db: Db;
}

/** The caller and a database client that acts as them, or null when nobody is signed in. */
export async function currentUser(): Promise<SignedIn | null> {
  const auth = neonAuth();
  if (!auth || !(await hasSessionCookie())) return null;
  const user = (await auth.getSession()).data?.user;
  if (!user) return null;
  const db = connect(process.env.NEON_DATA_API_URL!, reuseToken(async () => (await auth.token()).data?.token ?? null));
  return { userId: user.id, email: user.email, db };
}
