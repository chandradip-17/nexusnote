import { asData, plainText } from "@/lib/ai/server/claude";
import { TRANSFORM_PROMPT, TRANSFORM_SYSTEM } from "@/lib/ai/server/prompts";
import { authorize, errorResponse, readJson } from "@/lib/validation/api";
import { TransformRequest } from "@/lib/validation/requests";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    await authorize(request, "ai");
    const { action, language, title, text } = await readJson(request, TransformRequest);
    const markdown = await plainText({
      system: TRANSFORM_SYSTEM,
      prompt: `${asData("text", { note_title: title, text })}\n\n${TRANSFORM_PROMPT[action](language)}`,
      signal: request.signal,
    });
    return Response.json({ markdown });
  } catch (error) {
    return errorResponse(error);
  }
}
