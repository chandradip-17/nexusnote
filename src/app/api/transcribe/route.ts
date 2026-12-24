import { z } from "zod";
import { config } from "@/lib/ai/server/config";
import { ApiError, authorize, errorResponse } from "@/lib/validation/api";

export const maxDuration = 120;

const MAX_BYTES = 20 * 1024 * 1024;

/** Forwards audio to any endpoint that follows the common /audio/transcriptions shape. */
export async function POST(request: Request) {
  try {
    await authorize(request, "ai");
    if (!config.transcription) throw new ApiError(503, "not_configured", "Transcription isn't configured. Add TRANSCRIPTION_API_KEY to turn it on.");
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) throw new ApiError(413, "too_large", "Recordings can be up to 20 MB.");
    const audio = (await request.formData().catch(() => null))?.get("audio");
    if (!(audio instanceof File) || !audio.size) throw new ApiError(400, "invalid_request", "No recording was received.");
    if (audio.size > MAX_BYTES) throw new ApiError(413, "too_large", "Recordings can be up to 20 MB.");
    if (!/^(audio|video)\/(webm|mp4|mpeg|ogg|wav|x-m4a|aac)/.test(audio.type)) throw new ApiError(415, "unsupported", "That audio format isn't supported.");

    const form = new FormData();
    form.append("file", audio, audio.name || "recording.webm");
    form.append("model", process.env.TRANSCRIPTION_MODEL || "whisper-1");
    const response = await fetch(process.env.TRANSCRIPTION_API_URL || "https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.TRANSCRIPTION_API_KEY}` },
      body: form,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]),
    }).catch(() => null);
    if (!response?.ok) {
      console.error("[transcribe] upstream status", response?.status ?? "unreachable");
      throw new ApiError(502, "upstream", "The transcription service couldn't process this recording. Your audio is still here, so you can try again.");
    }
    const parsed = z.object({ text: z.string() }).safeParse(await response.json().catch(() => null));
    if (!parsed.success || !parsed.data.text.trim()) throw new ApiError(422, "empty", "No speech was found in this recording.");
    return Response.json({ text: parsed.data.text.trim() });
  } catch (error) {
    return errorResponse(error);
  }
}
