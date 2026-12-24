import type { Priority } from "@/types";
import { sentences } from "@/lib/retrieval/text";
import { parseDueDate } from "./dates";

export interface FoundTask {
  title: string;
  priority: Priority;
  due_date: string | null;
  assignee: string | null;
  evidence: string;
}

const VERBS =
  "add|analy[sz]e|arrange|ask|book|build|call|check|clean up|cluster|collect|compare|complete|confirm|contact|create|decide|define|deliver|deploy|design|document|draft|email|evaluate|finali[sz]e|find|finish|fix|follow up|get|hire|implement|improve|instrument|interview|investigate|invite|launch|measure|meet|migrate|organi[sz]e|plan|prepare|present|prototype|publish|read|record|recruit|refactor|research|review|run|schedule|send|set up|share|ship|sign|submit|summari[sz]e|sync|talk to|test|track|update|validate|verify|write";
const NAME = "(?:[A-Z][\\p{L}'’-]+)(?: [A-Z][\\p{L}'’-]+)?";
// Capitalised words that open a sentence without being a person.
const NOT_NAMES = new Set(
  "We I You It This That They The These Those There Everyone Someone Nobody Team Users Customers What Which Who If When Our Also Then Next Need Someone Support Engineering Design Marketing Sales Product Legal Finance Action Todo Today Tomorrow Friday Monday Tuesday Wednesday Thursday Saturday Sunday".split(" "),
);

const PATTERNS: { re: RegExp; owner?: boolean }[] = [
  { re: /^(?:action(?: item)?|to-?do|next step|follow[- ]up)\s*[:\-–]\s*(.+)$/iu },
  { re: new RegExp(`^@?(${NAME})\\s*(?::|–|—| - )\\s*((?:${VERBS})\\b.+)$`, "u"), owner: true },
  { re: new RegExp(`\\b(${NAME})\\s+(?:will|to|should|needs? to|is going to|has to|agreed to|volunteered to|owns)\\s+((?:${VERBS})\\b.+)$`, "u"), owner: true },
  { re: new RegExp(`\\b(?:we|i|you|someone|the team|team)(?:'ll| will)?\\s*(?:need|needs|have|has|must|should|ought|got)?\\s*(?:to )?\\s*((?:${VERBS})\\b.+)$`, "iu") },
  { re: new RegExp(`\\b(?:need to|needs to|have to|must|should|let's|let’s|remember to|don't forget to|make sure to|gotta)\\s+((?:${VERBS})\\b.+)$`, "iu") },
];
const OBLIGATION = /\b(need|needs|have to|has to|must|should|will|'ll|let's|let’s|remember|forget|gotta|ought|make sure|got to)\b/i;
const IMPERATIVE = new RegExp(`^(?:please\\s+)?(${VERBS})\\b\\s+\\S+`, "i");
const NEGATED = /\b(should not|shouldn't|must not|mustn't|do not need|don't need|no need to|not going to|won't)\b/i;

const HIGH = /\b(urgent|urgently|asap|immediately|critical|blocker|blocking|top priority|high priority|today|p0|before launch)\b/i;
const LOW = /\b(eventually|nice to have|someday|low priority|when (?:we|i) have time|later on|optional)\b/i;

const priorityOf = (text: string): Priority => (HIGH.test(text) ? "high" : LOW.test(text) ? "low" : "medium");

function clean(title: string): string {
  const text = title
    .replace(/\((?:owner|due|assignee)[^)]*\)/gi, "")
    .replace(/^(?:please|also|then)\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/[\s.;,:!]+$/, "")
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const WHEN = String.raw`(?:\s+(?:by|before|on|due))?\s+(?:(?:this|next)\s+)?(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of (?:the )?(?:day|week|month)|eod|eow|20\d{2}-\d{2}-\d{2})`;
/** Once the deadline has its own field, "by Friday" in the title would only go stale. */
const stripWhen = (title: string) => title.replace(new RegExp(`${WHEN}\\s*$`, "i"), "").trim();

const validName = (name: string | undefined) => (name && !NOT_NAMES.has(name.split(" ")[0]!) ? name : null);

/**
 * Rule-based task extraction. A task is only reported when the text commits to an
 * action, and owners and dates are only filled in when they are written down.
 */
export function extractTasks(text: string, options: { now?: Date; openTodos?: string[] } = {}): FoundTask[] {
  const now = options.now ?? new Date();
  const found = new Map<string, FoundTask>();
  const add = (raw: string, evidence: string, assignee: string | null) => {
    const due_date = parseDueDate(evidence, now);
    const cleaned = clean(raw);
    const title = due_date ? stripWhen(cleaned) : cleaned;
    if (title.length < 6 || title.length > 160 || title.endsWith("?")) return;
    const key = title.toLowerCase();
    if (!found.has(key)) found.set(key, { title, evidence, assignee, priority: priorityOf(evidence), due_date });
  };

  const tagged = (s: string) => /\((?:owner|assignee)\s*:\s*([^,)]+)/i.exec(s)?.[1]?.trim() ?? /(?:^|\s)@([\p{L}][\p{L}'-]+)/u.exec(s)?.[1] ?? null;

  for (const todo of options.openTodos ?? []) {
    const owned = new RegExp(`^(${NAME})(?: will| to|:)\\s+(.+)$`, "u").exec(todo);
    const owner = validName(owned?.[1]);
    add(owner ? owned![2]! : todo, todo, tagged(todo) ?? owner);
  }

  for (const line of text.split("\n")) {
    if (options.openTodos?.includes(line.trim())) continue;
    for (const raw of sentences(line)) {
      const sentence = raw.replace(/^[-*•\d.)\s]+/, "").replace(/^\[[ x]\]\s*/i, "");
      if (sentence.endsWith("?") || NEGATED.test(sentence)) continue;
      let matched = false;
      for (const { re, owner } of PATTERNS) {
        const m = re.exec(sentence);
        if (!m) continue;
        if (owner) {
          const name = validName(m[1]);
          if (!name) continue;
          add(m[2]!, raw, name);
        } else {
          if (re !== PATTERNS[0]!.re && !OBLIGATION.test(sentence)) continue;
          add(m[1]!, raw, tagged(sentence));
        }
        matched = true;
        break;
      }
      // Bare imperatives only count when short, as in a list of next steps.
      if (!matched && IMPERATIVE.test(sentence) && !/^\w+ (them|it|this|that)\b/i.test(sentence) && sentence.length < 110 && /^[A-Z]/.test(sentence)) add(sentence, raw, tagged(sentence));
    }
  }
  return [...found.values()].slice(0, 10);
}

export function extractQuestions(text: string): string[] {
  const out = sentences(text)
    .filter((s) => s.endsWith("?") || /\b(unclear|unknown|not sure|tbd|open question|undecided)\b/i.test(s))
    .map((s) => s.replace(/^[-*•\s]+/, "").trim())
    .filter((s) => s.length > 12 && s.length < 240);
  return [...new Set(out)].slice(0, 5);
}

export function extractDecisions(text: string): string[] {
  const out = sentences(text)
    .filter((s) => /\b(decided|agreed|decision|we(?:'re| are) going with|we(?:'ll| will) go with|settled on|approved|signed off)\b/i.test(s) && !s.endsWith("?"))
    .map((s) => s.replace(/^[-*•\s]*(?:decision\s*[:\-–]\s*)?/i, "").trim())
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  return [...new Set(out)].slice(0, 6);
}
