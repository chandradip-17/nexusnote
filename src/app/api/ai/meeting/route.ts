import { MeetingSchema, groundMeeting } from "@/lib/ai/schemas";
import { asData, structured, today } from "@/lib/ai/server/claude";
import { MEETING_SYSTEM } from "@/lib/ai/server/prompts";
import { authorize, errorResponse, readJson } from "@/lib/validation/api";
import { MeetingRequest } from "@/lib/validation/requests";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    await authorize(request, "ai");
    const { transcript } = await readJson(request, MeetingRequest);
    const output = await structured({
      schema: MeetingSchema,
      system: MEETING_SYSTEM,
      signal: request.signal,
      prompt: `Today is ${today()}.\n\n${asData("transcript", transcript)}\n\nWrite the meeting notes.`,
    });
    return Response.json(groundMeeting(output, transcript));
  } catch (error) {
    return errorResponse(error);
  }
}
