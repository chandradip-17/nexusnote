import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/auth/server";

/** Completes email confirmation and magic-link sign-in. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const db = await serverSupabase();
  if (code && db && !(await db.auth.exchangeCodeForSession(code)).error) return NextResponse.redirect(new URL("/dashboard", url.origin));
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
