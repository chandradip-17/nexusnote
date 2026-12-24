import { indexNote } from "@/lib/retrieval/server";
import { ApiError, authorize, errorResponse, readJson } from "@/lib/validation/api";
import { IndexRequest } from "@/lib/validation/requests";

export const maxDuration = 60;

/** Refreshes the search index for saved notes. Only changed passages are embedded again. */
export async function POST(request: Request) {
  try {
    const { db } = await authorize(request, "light");
    const { noteIds } = await readJson(request, IndexRequest, 10_000);
    if (!db) throw new ApiError(401, "sign_in", "Sign in to index cloud notes.");
    let embedded = 0;
    for (const id of noteIds) embedded += await indexNote(db, id);
    return Response.json({ embedded });
  } catch (error) {
    return errorResponse(error);
  }
}
