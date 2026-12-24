import { config } from "@/lib/ai/server/config";
import { currentUser } from "@/lib/auth/server";
import type { ServerStatus } from "@/types";

export const dynamic = "force-dynamic";

/** Tells the client what this deployment can do. Reports booleans only, never key material. */
export async function GET() {
  const user = await currentUser().catch((error: unknown) => {
    console.error("[auth]", error instanceof Error ? error.message : "unknown error");
    return null;
  });
  const allowed = Boolean(user) || config.anonymousAi;
  const status: ServerStatus = {
    ai: config.anthropic && allowed,
    model: config.anthropic && allowed ? config.model : null,
    transcription: config.transcription && allowed,
    embeddings: config.embeddings,
    cloud: config.cloud,
    signedIn: Boolean(user),
    email: user?.email ?? null,
  };
  return Response.json(status, { headers: { "cache-control": "no-store" } });
}
