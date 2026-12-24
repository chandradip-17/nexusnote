import type { Note, NoteAnalysis } from "@/types";
import type { TransformAction } from "@/lib/ai/schemas";
import { sentences, stemLine } from "@/lib/retrieval/text";
import { textToDoc } from "@/lib/content/from-markdown";
import { formatDue } from "@/lib/utils";
import { inline } from "./analyze";
import { conceptPhrases, extractConcepts, mentions } from "./concepts";
import { buildStudySet } from "./study";
import { keyPoints, rankSentences, summarize } from "./summarize";
import { extractTasks } from "./tasks";

export class NeedsLiveAI extends Error {}

const SIMPLE: [RegExp, string][] = [
  [/\butili[sz]e(s|d)?\b/gi, "use$1"], [/\bfacilitate(s|d)?\b/gi, "help$1"], [/\bin order to\b/gi, "to"], [/\bprior to\b/gi, "before"],
  [/\bsubsequently\b/gi, "then"], [/\bapproximately\b/gi, "about"], [/\bdemonstrate(s|d)?\b/gi, "show$1"], [/\bnumerous\b/gi, "many"],
  [/\bsufficient\b/gi, "enough"], [/\bcommence\b/gi, "start"], [/\bdue to the fact that\b/gi, "because"], [/\bat this point in time\b/gi, "now"],
  [/\bleverage\b/gi, "use"], [/\bobtain\b/gi, "get"], [/\bassist\b/gi, "help"], [/\brequire(s?)\b/gi, "need$1"],
];
const FORMAL: [RegExp, string][] = [
  [/\bcan't\b/gi, "cannot"], [/\bwon't\b/gi, "will not"], [/\bdon't\b/gi, "do not"], [/\bdoesn't\b/gi, "does not"], [/\bdidn't\b/gi, "did not"],
  [/\bisn't\b/gi, "is not"], [/\baren't\b/gi, "are not"], [/\bwe're\b/gi, "we are"], [/\bthey're\b/gi, "they are"], [/\bit's\b/gi, "it is"],
  [/\bwe'll\b/gi, "we will"], [/\bI'll\b/g, "I will"], [/\bI'm\b/g, "I am"], [/\bwe've\b/gi, "we have"], [/\blet's\b/gi, "we should"],
  [/\bgonna\b/gi, "going to"], [/\bwanna\b/gi, "want to"], [/\bgotta\b/gi, "need to"], [/\bkinda\b/gi, "somewhat"], [/\ba lot of\b/gi, "many"],
  [/\bstuff\b/gi, "material"], [/\bthings\b/gi, "items"], [/\bget\b/gi, "obtain"], [/\bhuge\b/gi, "significant"], [/\bASAP\b/g, "as soon as possible"], [/!+/g, "."],
];

const swap = (text: string, rules: [RegExp, string][]) =>
  rules
    .reduce((t, [re, to]) => t.replace(re, (m, g1?: string) => {
      const next = to.replace("$1", typeof g1 === "string" ? g1 : "");
      return /^[A-Z]/.test(m) ? next.charAt(0).toUpperCase() + next.slice(1) : next;
    }), text)
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

const bullets = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/** Deterministic stand-ins for the writing toolkit. Returns Markdown. */
export function transformLocally(action: TransformAction, input: { title: string; text: string }, context: { analyses?: Record<string, NoteAnalysis> } = {}): string {
  const { title, text } = input;
  const concepts = extractConcepts({ title, text }, [], 6);
  switch (action) {
    case "summarize":
      return summarize(text, 3);
    case "key_points":
      return bullets(keyPoints(text, 6)) || summarize(text);
    case "shorten": {
      const all = rankSentences(text);
      return summarize(text, Math.max(1, Math.ceil(all.length * 0.4)));
    }
    case "professional":
      return swap(text, FORMAL);
    case "simplify":
      return swap(text, SIMPLE).split("\n").map((l) => l.replace(/;\s+(\p{L})/gu, (_, c: string) => `. ${c.toUpperCase()}`)).join("\n\n");
    case "action_items": {
      const tasks = extractTasks(text);
      if (!tasks.length) return "No action items are written in this text.";
      return tasks.map((t) => `- [ ] ${t.title}${t.assignee ? ` (owner: ${t.assignee})` : ""}${t.due_date ? `, due ${formatDue(t.due_date).toLowerCase()}` : ""}`).join("\n");
    }
    case "beginner":
      return [
        `**In short:** ${swap(summarize(text, 1), SIMPLE)}`,
        concepts.length ? `**Words worth knowing**\n${bullets(concepts.slice(0, 5).map((c) => `**${c.name}:** ${c.description}`))}` : "",
      ].filter(Boolean).join("\n\n");
    case "expand": {
      const lines = sentences(text);
      const added = concepts.slice(0, 3).map((c) => `**${c.name}.** ${c.description} ${lines.find((s) => mentions(stemLine(s), conceptPhrases(c.name))) ?? ""}`.trim());
      return [text, added.length ? `### Background\n${added.join("\n\n")}` : "", "### Worth adding\n- An example that shows this in practice\n- What would change your mind\n- The next decision this leads to"].filter(Boolean).join("\n\n");
    }
    case "brainstorm": {
      const [a, b, c] = concepts.map((x) => inline(x.name));
      if (!a) return "- What problem does this solve, and for whom?\n- What is the smallest version worth testing?\n- What would prove this wrong?";
      return bullets([
        `What would the smallest useful test of ${a} look like?`,
        ...(b ? [`Where do ${a} and ${b} pull in different directions?`, `Who feels the absence of ${b} most, and how do they cope today?`] : []),
        ...(c ? [`If ${c} were solved, what would become possible?`] : []),
        `What evidence would make you change your mind about ${a}?`,
        `Which existing note argues against this one?`,
      ]);
    }
    case "flashcards":
    case "quiz": {
      const now = new Date().toISOString();
      const note: Note = { id: "input", title: title || "this text", text, content: textToDoc(text), collectionId: null, tags: [], favorite: false, source: "manual", archivedAt: null, deletedAt: null, lastOpenedAt: null, createdAt: now, updatedAt: now };
      const { cards } = buildStudySet([note], context.analyses ?? {}, action === "quiz" ? { flashcards: 0, quiz: 5 } : { flashcards: 6, quiz: 0 });
      if (!cards.length) return "There isn't enough detail here to write grounded questions. Try selecting a longer passage.";
      if (action === "flashcards") return cards.map((c) => `**Q: ${c.front}**\n\n${c.back}`).join("\n\n");
      return cards.map((c, i) => `**${i + 1}. ${c.front}**\n\n${c.options!.map((o, j) => `- ${"ABCD"[j]}. ${o}`).join("\n")}\n\n*Answer: ${"ABCD"[c.answer_index!]}*`).join("\n\n");
    }
    case "translate":
      throw new NeedsLiveAI("Translation needs live AI. The on-device engine can't translate, and it won't pretend to.");
  }
}
