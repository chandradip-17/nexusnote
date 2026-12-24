"use client";
import "@xyflow/react/dist/base.css";
import { ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type EdgeTypes, type FitViewOptions, type NodeTypes } from "@xyflow/react";
import { FileText, Maximize, Minus, Plus, Search, Waypoints, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildGraph, graphTags, nodeId, type Graph, type GraphNode, type NodeKind } from "@/lib/graph/build";
import { layoutGraph, type Point } from "@/lib/graph/layout";
import { cn, plural, timeAgo, truncate } from "@/lib/utils";
import { useData } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { ConnectionItem } from "../notes/connection-item";
import { Page } from "../shell/page";
import { Chip, Empty } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Menu, Select } from "../ui/menu";
import { Checkbox } from "../ui/controls";
import { EDGE_LABEL, ItemNode, KIND_LABEL, Mark, nodeSize, strokeOf, ThreadEdge, type FlowEdge, type FlowNode } from "./graph-parts";

const nodeTypes: NodeTypes = { item: ItemNode };
const edgeTypes: EdgeTypes = { thread: ThreadEdge };
const STEP = 40;
// Leaves room for labels, the zoom buttons and the legend.
const FIT: FitViewOptions = { padding: { top: "36px", right: "76px", bottom: "92px", left: "48px" }, maxZoom: 1.15 };

const toFlow = (graph: Graph, points: ReadonlyMap<string, Point>): FlowNode[] =>
  graph.nodes.map((node) => {
    const size = nodeSize(node);
    const p = points.get(node.id) ?? { x: 0, y: 0 };
    return { id: node.id, type: "item", position: { x: p.x - size / 2, y: p.y - size / 2 }, width: size, height: size, ariaLabel: `${KIND_LABEL[node.kind].slice(0, -1)}: ${node.label}, ${plural(node.degree, "connection")}`, data: { node, dim: false, active: false, fresh: false } };
  });

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 hidden flex-wrap gap-x-4 gap-y-1 rounded-lg border border-line bg-surface/90 px-3 py-2 text-xs text-muted md:flex">
      {(["note", "concept"] as const).map((k) => <span key={k} className="flex items-center gap-1.5"><Mark kind={k} size={10} />{KIND_LABEL[k].slice(0, -1)}</span>)}
      {(["shared", "similarity", "link", "manual"] as const).map((k) => {
        const s = strokeOf(k);
        return <span key={k} className="flex items-center gap-1.5"><svg width="20" height="6" aria-hidden><path d="M0 3h20" stroke={s.color} strokeWidth={s.width + 0.4} strokeDasharray={s.dash} /></svg>{EDGE_LABEL[k]}</span>;
      })}
    </div>
  );
}

function Inspector({ node, edgeId, graph, onClose, onSelect, onExpand }: { node: GraphNode | undefined; edgeId: string | null; graph: Graph; onClose: () => void; onSelect: (id: string) => void; onExpand: (id: string) => void }) {
  const data = useData();
  const edge = edgeId ? graph.edges.find((e) => e.id === edgeId) : undefined;
  if (edge?.connection) {
    return (
      <div className="p-4">
        <div className="flex items-center justify-between"><h2 className="font-semibold">Why these are connected</h2><IconButton label="Close details" onClick={onClose}><X /></IconButton></div>
        <ConnectionItem key={edge.id} connection={data.connections[edge.connection.id] ?? edge.connection} defaultOpen />
      </div>
    );
  }
  if (!node) return null;
  const linked = graph.edges.filter((e) => e.source === node.id || e.target === node.id);
  const others = linked.map((e) => ({ edge: e, other: graph.nodes.find((n) => n.id === (e.source === node.id ? e.target : e.source))! })).filter((x) => x.other);
  const note = node.kind === "note" ? data.notes[node.ref] : undefined;
  const description = node.kind === "concept" ? Object.values(data.analyses).flatMap((a) => a.concepts).find((c) => c.name === node.ref)?.description : node.kind === "collection" ? data.collections[node.ref]?.description : undefined;
  const threads = others.filter((x) => x.edge.connection);
  const rest = others.filter((x) => !x.edge.connection);
  return (
    <div className="p-4">
      <div className="flex items-start gap-2">
        <span className="mt-1.5"><Mark kind={node.kind} size={13} /></span>
        <div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">{node.label}</h2><p className="text-xs text-faint">{note ? `Edited ${timeAgo(note.updatedAt)}` : `In ${plural(node.degree, "note")}`}</p></div>
        <IconButton label="Close details" onClick={onClose}><X /></IconButton>
      </div>
      <p className="mt-2 text-muted">{note ? data.analyses[note.id]?.summary ?? truncate(note.text, 200) : description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {note && <Button asChild size="sm" variant="primary"><Link href={`/notes/${note.id}`}><FileText />Open note</Link></Button>}
        {node.hidden > 0 && <Button size="sm" onClick={() => onExpand(node.id)}><Plus />Show {node.hidden} more</Button>}
      </div>
      {threads.length > 0 && <section className="mt-5"><h3 className="font-semibold">Connected notes</h3>{threads.map((x) => <ConnectionItem key={x.edge.id} connection={x.edge.connection!} from={node.ref} />)}</section>}
      {rest.length > 0 && (
        <section className="mt-5">
          <h3 className="font-semibold">{note ? "Also linked to" : "Notes"}</h3>
          <ul className="mt-1">{rest.map((x) => <li key={x.edge.id}><button type="button" onClick={() => onSelect(x.other.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-muted transition-colors hover:bg-hover hover:text-text"><Mark kind={x.other.kind} size={9} /><span className="truncate">{x.other.label}</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}

function GraphCanvas() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useData();
  const { fitView, zoomIn, zoomOut, setCenter, getZoom } = useReactFlow();
  const theme = useWorkspace((s) => s.meta.id);
  const collectionId = params.get("collection") ?? "";
  const tag = params.get("tag") ?? "";
  const run = params.get("run");
  const focus = params.get("focus") ? nodeId("note", params.get("focus")!) : params.get("concept") ? nodeId("concept", params.get("concept")!) : null;

  const [kinds, setKinds] = useState({ concept: true, tag: false, collection: false });
  const [limit, setLimit] = useState(STEP);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(focus ? [focus] : []));
  const [selected, setSelected] = useState<string | null>(focus);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const { notes, connections, analyses, collections } = data;

  const graph = useMemo(() => buildGraph({ notes, connections, analyses, collections }, { kinds, collectionId, tag, limit, expanded }), [notes, connections, analyses, collections, kinds, collectionId, tag, limit, expanded]);
  // Re-lay out only when the set of nodes or edges changes, not when a status does.
  const shape = `${theme}|${graph.nodes.map((n) => n.id).join()}|${graph.edges.map((e) => e.id).join()}`;
  const [laid, setLaid] = useState(() => ({ shape, points: layoutGraph(graph) }));
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(toFlow(graph, laid.points));
  if (laid.shape !== shape) {
    // Dragged positions carry over, so filtering does not undo the reader's arrangement.
    const current = new Map(nodes.map((n) => [n.id, { x: n.position.x + (n.width ?? 0) / 2, y: n.position.y + (n.height ?? 0) / 2 }]));
    const points = layoutGraph(graph, current);
    setLaid({ shape, points });
    setNodes(toFlow(graph, points));
  }

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => (q ? new Set(graph.nodes.filter((n) => n.label.toLowerCase().includes(q)).map((n) => n.id)) : null), [graph.nodes, q]);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const center = hovered ?? selected;
  const near = useMemo(() => {
    if (!center) return null;
    const set = new Set([center]);
    for (const e of graph.edges) if (e.source === center || e.target === center) set.add(e.source).add(e.target);
    return set;
  }, [center, graph.edges]);
  const isFresh = useCallback((e: Graph["edges"][number]) => Boolean(run && e.connection?.runId === run), [run]);
  const freshNodes = useMemo(() => new Set(graph.edges.filter(isFresh).flatMap((e) => [e.source, e.target])), [graph.edges, isFresh]);

  const drawnNodes = useMemo(() => nodes.flatMap((n) => {
    const node = byId.get(n.id);
    if (!node) return [];
    return [{ ...n, selected: n.id === selected, data: { node, dim: matches ? !matches.has(n.id) : near ? !near.has(n.id) : false, active: Boolean(near?.has(n.id) || matches?.has(n.id)), fresh: freshNodes.has(n.id) } }];
  }), [nodes, byId, selected, matches, near, freshNodes]);
  const drawnEdges = useMemo(() => graph.edges.map((edge): FlowEdge => {
    const touches = center !== null && (edge.source === center || edge.target === center);
    return { id: edge.id, source: edge.source, target: edge.target, type: "thread", selected: edge.id === edgeId, focusable: Boolean(edge.connection), ariaLabel: `${EDGE_LABEL[edge.kind]}: ${byId.get(edge.source)?.label} and ${byId.get(edge.target)?.label}`, data: { edge, dim: matches ? true : near ? !touches : false, active: touches, fresh: isFresh(edge) } };
  }), [graph.edges, center, near, matches, edgeId, byId, isFresh]);

  const glide = useCallback((id: string) => {
    const p = laid.points.get(id);
    if (p) void setCenter(p.x, p.y, { zoom: Math.max(getZoom(), 0.95), duration: 350 });
  }, [laid.points, setCenter, getZoom]);
  const select = (id: string) => {
    setSelected(id);
    setEdgeId(null);
    setHovered(null);
  };
  const clear = () => {
    setSelected(null);
    setEdgeId(null);
  };
  const fitted = useRef(false);
  useEffect(() => {
    // React Flow fits the first view itself. Later changes to what is shown glide.
    if (!fitted.current) {
      fitted.current = true;
      return;
    }
    const t = setTimeout(() => void fitView({ ...FIT, duration: 300 }), 40);
    return () => clearTimeout(t);
  }, [collectionId, tag, limit, kinds, fitView]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/graph?${next}`, { scroll: false });
  };
  const node = selected ? byId.get(selected) : undefined;
  const open = Boolean(node || (edgeId && graph.edges.some((e) => e.id === edgeId)));
  const filtered = Boolean(collectionId || tag);

  return (
    <Page fill crumbs={[{ label: "Knowledge graph" }]} actions={<Button size="sm" variant="ai" onClick={() => setUi({ fusion: "workspace" })}><Waypoints /><span className="max-sm:sr-only">Run Fusion</span></Button>}>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <form role="search" className="relative w-full sm:w-56" onSubmit={(e) => { e.preventDefault(); const first = matches && [...matches][0]; if (first) { setQuery(""); select(first); glide(first); } }}>
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-faint" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find in graph" aria-label="Find in graph" className="field h-8 py-0 pl-8 text-sm" />
        </form>
        <Select label="Collection" value={collectionId} onChange={(v) => setParam("collection", v)} options={[{ value: "", label: "All collections" }, ...Object.values(collections).map((c) => ({ value: c.id, label: c.name }))]} />
        <Select label="Tag" value={tag} onChange={(v) => setParam("tag", v)} options={[{ value: "", label: "All tags" }, ...graphTags(data).map((t) => ({ value: t, label: t }))]} />
        <Menu align="start" trigger={<Button size="sm">Show</Button>}>
          {(["concept", "tag", "collection"] as const).map((k: Exclude<NodeKind, "note">) => (
            <label key={k} className="menu-item"><Checkbox label={KIND_LABEL[k]} checked={kinds[k]} onChange={(v) => setKinds({ ...kinds, [k]: v })} /><Mark kind={k} size={10} />{KIND_LABEL[k]}</label>
          ))}
        </Menu>
        <p className="text-xs text-faint sm:ml-auto" role="status">
          {matches ? `${plural(matches.size, "match", "matches")}` : `${plural(graph.nodes.filter((n) => n.kind === "note").length, "note")} of ${graph.totalNotes}, ${plural(graph.edges.filter((e) => e.kind !== "member").length, "connection")}`}
        </p>
        {graph.nodes.filter((n) => n.kind === "note").length < graph.totalNotes && <Button size="sm" onClick={() => setLimit(limit + STEP)}>Show more notes</Button>}
      </div>
      {!graph.nodes.length ? (
        <div className="grid flex-1 place-items-center">
          {filtered ? <Empty icon={Waypoints} title="No notes match these filters" body="Try another collection or tag."><Button onClick={() => router.replace("/graph")}>Clear filters</Button></Empty>
            : <Empty icon={Waypoints} title="Your graph starts with a note" body="Write or import a few notes, then run Knowledge Fusion to see how they connect."><Button variant="primary" onClick={() => setUi({ capture: "text" })}><Plus />Capture a note</Button></Empty>}
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1">
          <div className="graph-canvas relative min-w-0 flex-1" data-testid="graph">
            <ReactFlow<FlowNode, FlowEdge>
              nodes={drawnNodes} edges={drawnEdges} onNodesChange={onNodesChange} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
              fitView fitViewOptions={FIT} minZoom={0.15} maxZoom={2.5} nodesConnectable={false} deleteKeyCode={null} multiSelectionKeyCode={null} onlyRenderVisibleElements={graph.nodes.length > 150}
              onNodeClick={(_, n) => select(n.id)} onNodeDoubleClick={(_, n) => n.data.node.kind === "note" && router.push(`/notes/${n.data.node.ref}`)}
              onNodeMouseEnter={(_, n) => setHovered(n.id)} onNodeMouseLeave={() => setHovered(null)}
              onEdgeClick={(_, e) => { if (e.data?.edge.connection) { setEdgeId(e.id); setSelected(null); } }} onPaneClick={clear}
              onKeyDown={(e) => {
                const id = (e.target as HTMLElement).closest?.(".react-flow__node")?.getAttribute("data-id");
                if (id && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(id); }
                if (e.key === "Escape") clear();
              }}
            />
            <Legend />
            <div className="absolute top-3 right-3 flex flex-col gap-1 rounded-lg border border-line bg-surface p-1">
              <IconButton label="Zoom in" side="left" onClick={() => void zoomIn({ duration: 150 })}><Plus /></IconButton>
              <IconButton label="Zoom out" side="left" onClick={() => void zoomOut({ duration: 150 })}><Minus /></IconButton>
              <IconButton label="Fit everything in view" side="left" onClick={() => void fitView({ ...FIT, duration: 300 })}><Maximize /></IconButton>
            </div>
            {run && freshNodes.size > 0 && <div className="absolute top-3 left-3"><Chip tone="cyan" className="py-1">New from your latest Fusion run <button type="button" aria-label="Stop highlighting" className="ml-1 rounded hover:text-text" onClick={() => setParam("run", "")}><X className="size-3" /></button></Chip></div>}
          </div>
          {open && (
            <aside aria-label="Details" className={cn("overflow-y-auto border-line bg-surface max-[900px]:absolute max-[900px]:inset-x-0 max-[900px]:bottom-0 max-[900px]:max-h-[55%] max-[900px]:rounded-t-2xl max-[900px]:border-t max-[900px]:shadow-pop min-[900px]:w-80 min-[900px]:shrink-0 min-[900px]:border-l")}>
              <Inspector node={node} edgeId={edgeId} graph={graph} onClose={clear} onSelect={(id) => { select(id); glide(id); }} onExpand={(id) => setExpanded(new Set([...expanded, id]))} />
            </aside>
          )}
        </div>
      )}
    </Page>
  );
}

export function GraphView() {
  const params = useSearchParams();
  // A new focus is a new question, so selection and expansion start over.
  return <ReactFlowProvider key={`${params.get("focus")}|${params.get("concept")}`}><GraphCanvas /></ReactFlowProvider>;
}
