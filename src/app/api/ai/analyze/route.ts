import { AnalysisSchema, groundAnalysis } from "@/lib/ai/schemas";
import { asData, structured, today } from "@/lib/ai/server/claude";
import { ANALYZE_SYSTEM } from "@/lib/ai/server/prompts";
import { readNotes, searchPassages } from "@/lib/retrieval/server";
import { ApiError, authorize, errorResponse, readJson } from "@/lib/validation/api";
import { AnalyzeRequest } from "@/lib/validation/requests";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { db } = await authorize(request, "ai");
    const body = await readJson(request, AnalyzeRequest, 4_000_000);
    let { note, candidates } = body;

    if (body.workspaceId) {
      if (!db) throw new ApiError(401, "sign_in", "Sign in to analyze cloud notes.");
      // Ids from the browser are only hints. Content comes from the database, as this user.
      const [own] = await readNotes(db, body.workspaceId, [note.id]);
      if (!own) throw new ApiError(404, "not_found", "That note doesn't exist or isn't yours.");
      note = own;
      const similar = await searchPassages(db, body.workspaceId, `${note.title}\n${note.text}`.slice(0, 4000), { limit: 24 }).catch(() => []);
      const ids = [...new Set([...similar.map((p) => p.noteId), ...candidates.map((c) => c.id)])].filter((id) => id !== note.id).slice(0, 14);
      candidates = ids.length ? await readNotes(db, body.workspaceId, ids) : [];
    }

    const analysis = await structured({
      schema: AnalysisSchema,
      system: ANALYZE_SYSTEM,
      signal: request.signal,
      prompt: [
        `Today is ${today()}.`,
        asData("existing_tags", body.existingTags),
        asData("candidate_notes", candidates.map((c) => ({ ...c, text: c.text.slice(0, 12_000) }))),
        asData("note", note),
        "Analyse the note.",
      ].join("\n\n"),
    });
    return Response.json(groundAnalysis(analysis, note, candidates));
  } catch (error) {
    return errorResponse(error);
  }
}
