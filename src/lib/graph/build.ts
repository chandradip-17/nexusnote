import type { Connection, WorkspaceData } from "@/types";
import { conceptKey } from "@/lib/ai/local/concepts";
import { allTags, explicitLinks, liveNotes, visibleConnections } from "@/stores/selectors";

export type NodeKind = "note" | "concept" | "tag" | "collection";
export type EdgeKind = "similarity" | "shared" | "link" | "manual" | "member";

export interface GraphNode {
  id: string;
  kind: NodeKind;
  /** Note id, concept name, tag or collection id. */
  ref: string;
  label: string;
  degree: number;
  /** Neighbours that exist but are not drawn yet. */
  hidden: number;
}
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  connection?: Connection;
}
export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Notes that match the filters, drawn or not. */
  totalNotes: number;
}
export interface GraphOptions {
  kinds: Record<Exclude<NodeKind, "note">, boolean>;
  collectionId: string;
  tag: string;
  limit: number;
  /** Nodes whose whole neighbourhood is drawn regardless of the limit. */
  expanded: ReadonlySet<string>;
}

const MAX_HUBS = 10;

export const nodeId = (kind: NodeKind, ref: string) => `${kind}:${kind === "concept" ? conceptKey(ref) : ref}`;

const EDGE_KIND = (c: Connection): EdgeKind => (c.origin === "manual" ? "manual" : c.relationship === "semantic_similarity" ? "similarity" : "shared");

/**
 * Builds the drawable graph from stored data. Notes are limited to the best
 * connected ones first; expanding a node pulls in the rest of its neighbours.
 */
export function buildGraph(data: Pick<WorkspaceData, "notes" | "connections" | "analyses" | "collections">, options: GraphOptions): Graph {
  const eligible = liveNotes(data.notes).filter((n) => (!options.collectionId || n.collectionId === options.collectionId) && (!options.tag || n.tags.includes(options.tag)));
  const eligibleIds = new Set(eligible.map((n) => nodeId("note", n.id)));

  const all: GraphEdge[] = [];
  for (const c of visibleConnections(data)) all.push({ id: `c-${c.id}`, source: nodeId("note", c.sourceNoteId), target: nodeId("note", c.targetNoteId), kind: EDGE_KIND(c), connection: c });
  const paired = new Set(all.flatMap((e) => [`${e.source}|${e.target}`, `${e.target}|${e.source}`]));
  for (const l of explicitLinks(data.notes)) {
    const [source, target] = [nodeId("note", l.from), nodeId("note", l.to)];
    if (paired.has(`${source}|${target}`)) continue;
    paired.add(`${source}|${target}`).add(`${target}|${source}`);
    all.push({ id: `l-${l.from}-${l.to}`, source, target, kind: "link" });
  }

  const labels = new Map<string, { kind: NodeKind; ref: string; label: string }>();
  for (const n of eligible) labels.set(nodeId("note", n.id), { kind: "note", ref: n.id, label: n.title || "Untitled" });
  const member = (note: string, kind: Exclude<NodeKind, "note">, ref: string, label: string) => {
    const id = nodeId(kind, ref);
    if (!labels.has(id)) labels.set(id, { kind, ref, label });
    all.push({ id: `m-${note}-${id}`, source: nodeId("note", note), target: id, kind: "member" });
  };
  for (const n of eligible) {
    const seen = new Set<string>();
    if (options.kinds.concept) for (const c of data.analyses[n.id]?.concepts ?? []) if (!seen.has(conceptKey(c.name)) && seen.add(conceptKey(c.name))) member(n.id, "concept", c.name, c.name);
    if (options.kinds.tag) for (const t of n.tags) member(n.id, "tag", t, `#${t}`);
    const collection = options.kinds.collection && n.collectionId ? data.collections[n.collectionId] : undefined;
    if (collection) member(n.id, "collection", collection.id, collection.name);
  }

  const edges = all.filter((e) => eligibleIds.has(e.source) && (e.kind === "member" || eligibleIds.has(e.target)));
  const neighbours = new Map<string, Set<string>>();
  const link = (a: string, b: string) => (neighbours.get(a) ?? neighbours.set(a, new Set()).get(a)!).add(b);
  for (const e of edges) {
    link(e.source, e.target);
    link(e.target, e.source);
  }
  const degree = (id: string) => neighbours.get(id)?.size ?? 0;

  const shown = new Set([...eligibleIds].sort((a, b) => degree(b) - degree(a)).slice(0, options.limit));
  for (const id of options.expanded) if (labels.has(id)) {
    shown.add(id);
    neighbours.get(id)?.forEach((n) => shown.add(n));
  }
  // A concept or tag earns its place by joining at least two drawn notes, busiest first.
  const notesShown = new Set(shown);
  const reach = (id: string) => [...(neighbours.get(id) ?? [])].filter((n) => notesShown.has(n)).length;
  for (const kind of ["concept", "tag", "collection"] as const) {
    [...labels.keys()].filter((id) => labels.get(id)!.kind === kind && reach(id) > 1).sort((a, b) => reach(b) - reach(a)).slice(0, MAX_HUBS).forEach((id) => shown.add(id));
  }

  return {
    totalNotes: eligible.length,
    nodes: [...shown].map((id) => ({ id, ...labels.get(id)!, degree: degree(id), hidden: [...(neighbours.get(id) ?? [])].filter((n) => !shown.has(n)).length })),
    edges: edges.filter((e) => shown.has(e.source) && shown.has(e.target)),
  };
}

export const graphTags = (data: Pick<WorkspaceData, "notes">) => allTags(data.notes).map(([t]) => t);
