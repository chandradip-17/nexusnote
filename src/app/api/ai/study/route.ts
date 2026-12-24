import { StudySchema, groundStudy } from "@/lib/ai/schemas";
import { asData, structured } from "@/lib/ai/server/claude";
import { STUDY_SYSTEM } from "@/lib/ai/server/prompts";
import { readNotes } from "@/lib/retrieval/server";
import { ApiError, authorize, errorResponse, readJson } from "@/lib/validation/api";
import { StudyRequest } from "@/lib/validation/requests";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { db } = await authorize(request, "ai");
    const body = await readJson(request, StudyRequest, 3_000_000);
    let notes = body.notes;
    if (body.workspaceId) {
      if (!db) throw new ApiError(401, "sign_in", "Sign in to study cloud notes.");
      notes = await readNotes(db, body.workspaceId, notes.map((n) => n.id));
    }
    if (!notes.length) throw new ApiError(404, "not_found", "Those notes don't exist or aren't yours.");
    const output = groundStudy(
      await structured({
        schema: StudySchema,
        system: STUDY_SYSTEM,
        signal: request.signal,
        maxTokens: 32_000,
        prompt: `${asData("notes", notes)}\n\nWrite ${body.flashcards} flashcards and ${body.quiz} quiz questions, and a short title for the set.`,
      }),
      notes,
    );
    if (!output.cards.length) throw new ApiError(422, "no_cards", "These notes don't have enough detail to write grounded questions.");
    return Response.json(output);
  } catch (error) {
    return errorResponse(error);
  }
}
