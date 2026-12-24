import type { MeetingOutput } from "@/lib/ai/schemas";
import { suggestTags } from "./analyze";
import { extractConcepts } from "./concepts";
import { keyPoints, summarize } from "./summarize";
import { extractDecisions, extractTasks } from "./tasks";

const SPEAKER = /^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?([A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+)?)\s*(?:\(\d{1,2}:\d{2}\))?:\s+(.+)$/u;

/** "Maya: I'll send the draft" means Maya owns the draft: resolve first-person commitments to the speaker. */
function speakerTasks(transcript: string, now?: Date): MeetingOutput["action_items"] {
  return transcript.split("\n").flatMap((line) => {
    const m = SPEAKER.exec(line);
    if (!m) return extractTasks(line, { now });
    const [, speaker, said] = m;
    return extractTasks(said!, { now }).map((t) => ({
      ...t,
      assignee: t.assignee ?? (/\bI(?:'ll|’ll| will| can| need to| should)\b/.test(t.evidence) ? speaker! : null),
    }));
  });
}

export function structureMeeting(transcript: string, options: { existingTags?: string[]; now?: Date } = {}): MeetingOutput {
  const spoken = transcript.split("\n").map((l) => SPEAKER.exec(l)?.[2] ?? l).join("\n");
  const first = transcript.split("\n").find((l) => l.trim())?.trim() ?? "";
  const titled = first.length > 4 && first.length < 70 && !SPEAKER.test(first) && !/[.!?]$/.test(first);
  const concepts = extractConcepts({ title: titled ? first : "", text: spoken });
  const seen = new Set<string>();
  return {
    title: titled ? first.replace(/^#+\s*/, "") : concepts[0] ? `Meeting: ${concepts[0].name}` : "Meeting notes",
    summary: summarize(titled ? spoken.slice(first.length) : spoken, 3),
    key_points: keyPoints(spoken, 5),
    decisions: extractDecisions(spoken),
    action_items: speakerTasks(transcript, options.now).filter((t) => !seen.has(t.title.toLowerCase()) && seen.add(t.title.toLowerCase())),
    suggested_tags: ["meeting", ...suggestTags(concepts, options.existingTags ?? [])].slice(0, 4),
  };
}

export function meetingMarkdown(m: MeetingOutput): string {
  const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");
  const actions = m.action_items.map((t) => {
    const detail = [t.assignee && `owner: ${t.assignee}`, t.due_date && `due: ${t.due_date}`].filter(Boolean).join(", ");
    return `- [ ] ${t.title}${detail ? ` (${detail})` : ""}`;
  });
  return [
    `## Summary\n${m.summary}`,
    m.key_points.length ? `## Key points\n${list(m.key_points)}` : "",
    m.decisions.length ? `## Decisions\n${list(m.decisions)}` : "",
    actions.length ? `## Action items\n${actions.join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

/** Falls back to the first meaningful line when text arrives without a title. */
export function suggestTitle(text: string): string {
  const heading = /^#{1,3}\s+(.+)$/m.exec(text)?.[1];
  const first = (heading ?? text.split("\n").find((l) => l.trim()) ?? "Untitled").replace(/^[#>*\-\s]+/, "").replace(/\*\*/g, "").trim();
  const clause = first.split(/(?<=[.!?])\s/)[0]!.replace(/[.:]$/, "");
  const words = clause.split(/\s+/);
  return words.length > 9 ? `${words.slice(0, 8).join(" ").replace(/[,;:]$/, "")}…` : clause || "Untitled";
}
