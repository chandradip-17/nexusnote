"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { buildGraph } from "@/lib/graph/build";
import { layoutGraph } from "@/lib/graph/layout";
import { cn, truncate } from "@/lib/utils";
import { useData } from "@/stores/selectors";
import { KIND_COLOR, nodeSize, strokeOf } from "./graph-parts";

const NONE: ReadonlySet<string> = new Set();

/** The real graph, drawn small. Each note opens in the full view. */
export function MiniGraph({ className }: { className?: string }) {
  const router = useRouter();
  const { notes, connections, analyses, collections } = useData();
  const [hover, setHover] = useState<string | null>(null);
  const { graph, points, box } = useMemo(() => {
    const g = buildGraph({ notes, connections, analyses, collections }, { kinds: { concept: false, tag: false, collection: false }, collectionId: "", tag: "", limit: 16, expanded: NONE });
    const p = layoutGraph(g, undefined, 1.5);
    const xs = [...p.values()].map((v) => v.x);
    const ys = [...p.values()].map((v) => v.y);
    const pad = 60;
    const [x, y] = [Math.min(...xs, 0) - pad, Math.min(...ys, 0) - pad];
    return { graph: g, points: p, box: `${x} ${y} ${Math.max(...xs, 0) + pad - x} ${Math.max(...ys, 0) + pad - y}` };
  }, [notes, connections, analyses, collections]);
  const near = useMemo(() => new Set(hover ? graph.edges.filter((e) => e.source === hover || e.target === hover).flatMap((e) => [e.source, e.target]) : []), [graph.edges, hover]);
  const label = hover ? graph.nodes.find((n) => n.id === hover) : undefined;
  const at = hover ? points.get(hover) : undefined;

  return (
    <svg viewBox={box} className={cn("graph-canvas w-full", className)} role="group" aria-label={`Graph preview with ${graph.nodes.length} notes`}>
      {graph.edges.map((e) => {
        const [a, b] = [points.get(e.source)!, points.get(e.target)!];
        const s = strokeOf(e.kind);
        const on = hover !== null && (e.source === hover || e.target === hover);
        return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={s.color} strokeWidth={on ? 3 : 1.8} strokeDasharray={s.dash} opacity={hover ? (on ? 1 : 0.12) : 0.45} />;
      })}
      {graph.nodes.map((n) => {
        const p = points.get(n.id)!;
        const open = () => router.push(`/graph?focus=${n.ref}`);
        return (
          <g key={n.id} role="link" tabIndex={0} aria-label={`Show ${n.label} in the graph`} className="cursor-pointer outline-none [&:focus-visible>circle:last-child]:stroke-text" opacity={hover && hover !== n.id && !near.has(n.id) ? 0.25 : 1}
            onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}>
            <circle cx={p.x} cy={p.y} r={34} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={nodeSize(n) * 0.62} fill={KIND_COLOR.note} strokeWidth={4} />
          </g>
        );
      })}
      {label && at && <text x={at.x} y={at.y - 32} textAnchor="middle" className="pointer-events-none fill-text font-semibold" style={{ fontSize: 24, paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 8 }}>{truncate(label.label, 28)}</text>}
    </svg>
  );
}
