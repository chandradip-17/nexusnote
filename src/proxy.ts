import { NextResponse, type NextRequest } from "next/server";
import { DATA_PATH } from "@/lib/database/neon";

/**
 * Sends the browser's database requests to the Neon Data API through this site, because
 * some networks can't look up Neon's hosts. The request carries the user's token, which
 * Neon checks. The session cookie stays here.
 */
export function proxy(request: NextRequest) {
  const base = process.env.NEON_DATA_API_URL;
  if (!base) return Response.json({ message: "Accounts are turned off on this deployment." }, { status: 503 });
  const target = new URL(base);
  target.pathname += request.nextUrl.pathname.slice(DATA_PATH.length);
  target.search = request.nextUrl.search;
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = { matcher: "/api/data/:path*" };
