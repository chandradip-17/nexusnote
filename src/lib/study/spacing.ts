import type { Card } from "@/types";

export type Grade = "again" | "hard" | "good" | "easy";
const QUALITY: Record<Grade, number> = { again: 1, hard: 3, good: 4, easy: 5 };

/** SM-2, simplified: a miss resets the interval, a hit multiplies it by the card's ease. */
export function schedule(card: Pick<Card, "ease" | "intervalDays" | "repetitions">, grade: Grade, now = new Date()) {
  const q = QUALITY[grade];
  const ease = Math.max(1.3, card.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (grade === "again") {
    return { ease, repetitions: 0, intervalDays: 0, dueAt: new Date(now.getTime() + 10 * 60_000).toISOString() };
  }
  const repetitions = card.repetitions + 1;
  const base = repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.max(card.intervalDays + 1, card.intervalDays * ease);
  const intervalDays = Math.min(365, Math.round(base * (grade === "hard" ? 0.8 : grade === "easy" ? 1.3 : 1)) || 1);
  return { ease, repetitions, intervalDays, dueAt: new Date(now.getTime() + intervalDays * 86_400_000).toISOString() };
}

export const describeInterval = (card: Card, grade: Grade): string => {
  const { intervalDays } = schedule(card, grade);
  return intervalDays === 0 ? "10 min" : intervalDays === 1 ? "1 day" : intervalDays < 60 ? `${intervalDays} days` : `${Math.round(intervalDays / 30)} months`;
};
