import { config } from "@/lib/ai/server/config";
import { serverSupabase } from "@/lib/auth/server";
import type { ServerStatus } from "@/types";

export const dynamic = "force-dynamic";

/** Tells the client what this deployment can do. Reports booleans only, never key material. */
export async function GET() {
  const db = await serverSupabase();
  const user = db ? (await db.auth.getUser().catch(() => null))?.data.user : null;
  const allowed = Boolean(user) || config.anonymousAi;
  const status: ServerStatus = {
    ai: config.anthropic && allowed,
    model: config.anthropic && allowed ? config.model : null,
    transcription: config.transcription && allowed,
    embeddings: config.embeddings,
    supabase: config.supabase,
    signedIn: Boolean(user),
    email: user?.email ?? null,
  };
  return Response.json(status, { headers: { "cache-control": "no-store" } });
}
