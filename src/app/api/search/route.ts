import { searchPassages } from "@/lib/retrieval/server";
import { ApiError, authorize, errorResponse, readJson } from "@/lib/validation/api";
import { SearchRequest } from "@/lib/validation/requests";

export async function POST(request: Request) {
  try {
    const { db } = await authorize(request, "light");
    const { workspaceId, query } = await readJson(request, SearchRequest, 10_000);
    if (!db) throw new ApiError(401, "sign_in", "Sign in to search cloud notes.");
    const passages = await searchPassages(db, workspaceId, query, { limit: 20 });
    return Response.json({ noteIds: [...new Set(passages.map((p) => p.noteId))] });
  } catch (error) {
    return errorResponse(error);
  }
}
