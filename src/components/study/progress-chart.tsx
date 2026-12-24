"use client";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Review } from "@/types";
import { addDays, fromDateKey, toDateKey } from "@/lib/utils";

const DAYS = 14;
const label = (key: string) => fromDateKey(key).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const Key = ({ color, children }: { color: string; children: string }) => <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: color }} />{children}</span>;

/** Answers per day, from stored reviews. */
export function ProgressChart({ reviews, now }: { reviews: Review[]; now: Date }) {
  const days = useMemo(() => {
    const rows = Array.from({ length: DAYS }, (_, i) => ({ day: toDateKey(addDays(now, i - DAYS + 1)), Correct: 0, Missed: 0 }));
    const byDay = new Map(rows.map((r) => [r.day, r]));
    for (const r of reviews) {
      const row = byDay.get(toDateKey(new Date(r.createdAt)));
      if (row) row[r.correct ? "Correct" : "Missed"]++;
    }
    return rows;
  }, [reviews, now]);
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted"><span className="mr-auto font-semibold text-text">Answers in the last {DAYS} days</span><Key color="var(--ok)">Correct</Key><Key color="var(--warn)">Missed</Key></figcaption>
      <div className="mt-3 h-44" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: -28 }} barCategoryGap="35%">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="day" tickFormatter={label} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: "var(--faint)", fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} />
            <Tooltip cursor={{ fill: "var(--hover)" }} labelFormatter={(v) => label(String(v))} contentStyle={{ background: "var(--raised)", border: "1px solid var(--line-strong)", borderRadius: 8, fontSize: 13 }} labelStyle={{ color: "var(--text)", fontWeight: 600 }} itemStyle={{ color: "var(--muted)", padding: 0 }} />
            <Bar dataKey="Correct" stackId="a" fill="var(--ok)" stroke="var(--bg)" strokeWidth={1} maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="Missed" stackId="a" fill="var(--warn)" stroke="var(--bg)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm text-muted">
        <summary className="w-fit cursor-pointer rounded hover:text-text">Show as a table</summary>
        <table className="mt-2 w-full max-w-sm text-left"><thead><tr><th className="font-medium">Day</th><th className="font-medium">Correct</th><th className="font-medium">Missed</th></tr></thead>
          <tbody>{days.filter((d) => d.Correct + d.Missed).map((d) => <tr key={d.day} className="border-t border-line tabular-nums"><td className="py-1">{label(d.day)}</td><td>{d.Correct}</td><td>{d.Missed}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
