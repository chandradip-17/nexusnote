import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import type { Graph } from "./build";

export interface Point {
  x: number;
  y: number;
}
interface SimNode extends SimulationNodeDatum {
  id: string;
  degree: number;
  kind: string;
}

/** d3-force seeds from node order, so the same graph always lands in the same place. */
export function layoutGraph(graph: Graph, previous: ReadonlyMap<string, Point> = new Map(), aspect = 1.45): Map<string, Point> {
  const known = graph.nodes.filter((n) => previous.has(n.id)).length;
  const nodes: SimNode[] = graph.nodes.map((n) => ({ id: n.id, degree: n.degree, kind: n.kind, ...previous.get(n.id) }));
  const simulation = forceSimulation(nodes)
    .force("link", forceLink<SimNode, { source: string; target: string; kind: string }>(graph.edges.map((e) => ({ source: e.source, target: e.target, kind: e.kind }))).id((n) => n.id).distance((l) => (l.kind === "member" ? 105 : 150)).strength((l) => (l.kind === "member" ? 0.22 : 0.4)))
    .force("charge", forceManyBody<SimNode>().strength(-620).distanceMax(700))
    // Labels are wider than nodes, so collision leaves room for them.
    .force("collide", forceCollide<SimNode>((n) => (n.kind === "note" ? 72 : 56)).iterations(2))
    .force("x", forceX(0).strength(0.05 / aspect))
    .force("y", forceY(0).strength(0.05 * aspect))
    .stop();
  // Mostly familiar nodes only need to settle, which keeps the picture stable.
  if (known > nodes.length / 2) simulation.alpha(0.35);
  const ticks = known > nodes.length / 2 ? 90 : 320;
  for (let i = 0; i < ticks; i++) simulation.tick();
  return new Map(nodes.map((n) => [n.id, { x: Math.round(n.x ?? 0), y: Math.round(n.y ?? 0) }]));
}
