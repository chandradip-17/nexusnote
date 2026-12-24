"use client";
import { BaseEdge, getStraightPath, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import { cn } from "@/lib/utils";
import type { EdgeKind, GraphEdge, GraphNode, NodeKind } from "@/lib/graph/build";

export type FlowNode = Node<{ node: GraphNode; dim: boolean; active: boolean; fresh: boolean }, "item">;
export type FlowEdge = Edge<{ edge: GraphEdge; dim: boolean; active: boolean; fresh: boolean }, "thread">;

export const KIND_LABEL: Record<NodeKind, string> = { note: "Notes", concept: "Concepts", tag: "Tags", collection: "Collections" };
export const KIND_COLOR: Record<NodeKind, string> = { note: "var(--node-note)", concept: "var(--node-concept)", tag: "var(--node-tag)", collection: "var(--node-collection)" };
export const EDGE_LABEL: Record<EdgeKind, string> = { similarity: "Similar meaning", shared: "Shared concept", link: "Linked in the text", manual: "Connected by you", member: "Belongs to" };

export const nodeSize = (n: Pick<GraphNode, "kind" | "degree">) => (n.kind === "note" ? 20 + Math.min(n.degree, 10) * 1.6 : 14 + Math.min(n.degree, 8));

/** Shape repeats what colour says: circle, diamond, triangle, square. */
export function Mark({ kind, size, glow }: { kind: NodeKind; size: number; glow?: boolean }) {
  const color = KIND_COLOR[kind];
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="overflow-visible" style={glow ? { filter: `drop-shadow(0 0 ${Math.round(size / 3)}px ${color})` } : undefined}>
      {kind === "note" && <circle cx={c} cy={c} r={c} fill={color} />}
      {kind === "concept" && <path d={`M${c} 0L${size} ${c}L${c} ${size}L0 ${c}Z`} fill={color} />}
      {kind === "tag" && <path d={`M${c} ${size * 0.06}L${size} ${size * 0.94}H0Z`} fill={color} />}
      {kind === "collection" && <rect x={size * 0.07} y={size * 0.07} width={size * 0.86} height={size * 0.86} rx={size * 0.2} fill={color} />}
    </svg>
  );
}

export const ItemNode = memo(function ItemNode({ data, selected }: NodeProps<FlowNode>) {
  const { node, dim, active, fresh } = data;
  const size = nodeSize(node);
  return (
    <div className={cn("group relative grid cursor-pointer place-items-center transition-opacity duration-150", dim && "opacity-20")} style={{ width: size, height: size }}>
      <Handle type="target" position={Position.Top} style={{ left: "50%", top: "50%" }} isConnectable={false} />
      <Handle type="source" position={Position.Top} style={{ left: "50%", top: "50%" }} isConnectable={false} />
      {(selected || fresh) && <span aria-hidden className={cn("absolute rounded-full border-2", fresh ? "border-cyan" : "border-text")} style={{ inset: -7 }} />}
      <Mark kind={node.kind} size={size} glow={active || selected || node.kind === "note"} />
      <span className={cn("pointer-events-none absolute top-full mt-1.5 line-clamp-2 w-32 text-center leading-tight", node.kind === "note" ? "text-xs font-medium text-text" : "text-xs text-muted")} style={{ textShadow: "0 0 5px var(--bg), 0 0 5px var(--bg)" }}>{node.label}</span>
      {node.hidden > 0 && (active || selected) && <span className="absolute -top-2 left-full rounded bg-raised px-1 text-xs text-faint">+{node.hidden}</span>}
    </div>
  );
});

const STROKE: Record<EdgeKind, { color: string; width: number; dash?: string }> = {
  similarity: { color: "var(--cyan)", width: 1.4, dash: "2 5" },
  shared: { color: "var(--cyan)", width: 1.5 },
  link: { color: "var(--faint)", width: 1.3 },
  manual: { color: "var(--violet)", width: 2 },
  member: { color: "var(--line-strong)", width: 1 },
};
export const strokeOf = (kind: EdgeKind) => STROKE[kind];

export const ThreadEdge = memo(function ThreadEdge({ id, sourceX, sourceY, targetX, targetY, data, selected }: EdgeProps<FlowEdge>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  if (!data) return null;
  const { edge, dim, active, fresh } = data;
  const s = STROKE[edge.kind];
  const strong = active || fresh || selected;
  const flowing = fresh || selected || (active && edge.kind !== "member");
  return (
    <BaseEdge id={id} path={path} interactionWidth={edge.connection ? 18 : 0} className={cn(flowing && "edge-flow")}
      style={{ stroke: selected ? "var(--text)" : s.color, strokeWidth: s.width + (strong ? 0.9 : 0), strokeDasharray: flowing ? undefined : s.dash, opacity: dim ? 0.08 : strong ? 1 : edge.kind === "member" ? 0.75 : 0.5, transition: "opacity 160ms ease-out" }} />
  );
});
