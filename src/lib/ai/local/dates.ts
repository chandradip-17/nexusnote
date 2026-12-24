import { addDays, toDateKey } from "@/lib/utils";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

function monthDate(month: string, day: number, year: number | undefined, now: Date): string | null {
  const m = MONTHS.findIndex((name) => name.startsWith(month.toLowerCase().slice(0, 3)));
  if (m < 0 || day < 1 || day > 31) return null;
  let date = new Date(year ?? now.getFullYear(), m, day);
  if (date.getMonth() !== m) return null;
  // Without a year, a date more than two months gone means next year's.
  if (!year && date < addDays(now, -60)) date = new Date(now.getFullYear() + 1, m, day);
  return toDateKey(date);
}

/** Reads a deadline that is written in the text. Returns null when none is stated. */
export function parseDueDate(text: string, now = new Date()): string | null {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return date.getMonth() === Number(iso[2]) - 1 ? toDateKey(date) : null;
  }
  const monthFirst = new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d{2}))?`, "i").exec(text);
  if (monthFirst) return monthDate(monthFirst[1]!, Number(monthFirst[2]), monthFirst[3] ? Number(monthFirst[3]) : undefined, now);
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(20\\d{2}))?`, "i").exec(text);
  if (dayFirst) return monthDate(dayFirst[2]!, Number(dayFirst[1]), dayFirst[3] ? Number(dayFirst[3]) : undefined, now);

  if (/\b(today|tonight|end of day|eod)\b/i.test(text)) return toDateKey(now);
  if (/\btomorrow\b/i.test(text)) return toDateKey(addDays(now, 1));
  const inDays = /\b(?:in|within)\s+(\d{1,2}|a|one|two|three)\s+(day|week)s?\b/i.exec(text);
  if (inDays) {
    const count = { a: 1, one: 1, two: 2, three: 3 }[inDays[1]!.toLowerCase()] ?? Number(inDays[1]);
    return toDateKey(addDays(now, count * (inDays[2]!.toLowerCase() === "week" ? 7 : 1)));
  }
  const weekday = /\b(?:by|on|before|until|due|this|next)\s+(?:(this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(text);
  if (weekday) {
    const ahead = (DAYS.indexOf(weekday[2]!.toLowerCase()) - now.getDay() + 7) % 7 || 7;
    return toDateKey(addDays(now, ahead));
  }
  if (/\b(end of (the )?week|eow)\b/i.test(text)) return toDateKey(addDays(now, (5 - now.getDay() + 7) % 7));
  if (/\b(by|before) (the )?end of (the )?month\b/i.test(text)) return toDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  return null;
}
