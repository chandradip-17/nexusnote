import { hasSessionCookie, neonAuth } from "@/lib/auth/server";
import { assertSameOrigin, errorResponse } from "@/lib/validation/api";

type Context = { params: Promise<{ path: string[] }> };

const off = () => Response.json({ message: "Accounts are turned off on this deployment." }, { status: 503 });

/** Passes sign-in requests to Neon Auth and keeps the session cookie on this site. */
export async function GET(request: Request, context: Context) {
  if ((await context.params).path.join("/") === "get-session" && !(await hasSessionCookie())) return Response.json(null);
  return neonAuth()?.handler().GET(request, context) ?? off();
}

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return errorResponse(error);
  }
  return neonAuth()?.handler().POST(request, context) ?? off();
}
