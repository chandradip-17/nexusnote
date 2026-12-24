import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { WorkspaceData } from "@/types";

const store = new Map<string, string>();
beforeAll(() => {
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("window", { addEventListener: () => undefined, setTimeout, clearTimeout });
  vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible", documentElement: { classList: { toggle: () => undefined } } });
});

describe("workspace", async () => {
  const { bootWorkspace, flush, replayJournal, resetDemo, useWorkspace, createWorkspace, switchWorkspace } = await import("@/stores/workspace");
  const actions = await import("@/stores/actions");
  const { fuseNote, needsAnalysis } = await import("@/lib/ai/client");
  const { localRepository, DEMO_META } = await import("@/lib/database/local");
  const { markdownToDoc } = await import("@/lib/content/from-markdown");
  const { GUIDE_NOTE } = await import("@/lib/demo/links");
  const { buildGraph } = await import("@/lib/graph/build");
  const { layoutGraph } = await import("@/lib/graph/layout");
  const data = () => useWorkspace.getState().data;
  const saved = async () => (await localRepository.load(DEMO_META)) as WorkspaceData;

  it("seeds the demo and persists edits", async () => {
    await bootWorkspace();
    expect(useWorkspace.getState().status).toBe("ready");
    const note = actions.createNote({ title: "Kept", tags: ["Beta ", "beta"] });
    actions.setNoteContent(note.id, markdownToDoc("Hello **there**"));
    await flush();
    expect((await saved()).notes[note.id]).toMatchObject({ title: "Kept", text: "Hello there", tags: ["beta"] });
    actions.trashNote(note.id);
    actions.restoreNote(note.id);
    actions.deleteNoteForever(note.id);
    await flush();
    expect((await saved()).notes[note.id]).toBeUndefined();
  });

  it("recovers edits a closing tab could not finish saving, without undoing newer ones", async () => {
    const base = data();
    const [a, b] = Object.values(base.notes);
    const later = "2999-01-01T00:00:00.000Z";
    const lost = { ...a!, title: "Typed just before closing", updatedAt: later };
    store.set("nexusnote:unsaved:demo", JSON.stringify([{ table: "notes", upsert: [lost, { ...b!, title: "Stale", updatedAt: "2000-01-01T00:00:00.000Z" }], remove: [] }]));
    const next = replayJournal("demo", base);
    expect(next.notes[a!.id]!.title).toBe("Typed just before closing");
    expect(next.notes[b!.id]!.title).toBe(b!.title);
    expect(replayJournal("another", base)).toBe(base);
    await flush();
    expect(store.has("nexusnote:unsaved:demo")).toBe(false);
  });

  it("fuses a note into connections, tasks and the graph, and respects decisions", async () => {
    const note = actions.createNote({ title: GUIDE_NOTE.title, content: markdownToDoc(GUIDE_NOTE.markdown) });
    const { runId, engine } = await fuseNote(note.id);
    expect(engine).toBe("simulated");
    const mine = () => Object.values(data().connections).filter((c) => c.sourceNoteId === note.id || c.targetNoteId === note.id);
    expect(mine().length).toBeGreaterThan(1);
    expect(mine().every((c) => c.status === "suggested" && c.runId === runId && c.explanation)).toBe(true);
    const tasks = Object.values(data().tasks).filter((t) => t.sourceNoteId === note.id);
    expect(tasks.length).toBeGreaterThan(1);
    expect(tasks.every((t) => t.status === "suggested")).toBe(true);
    expect(needsAnalysis(data().notes[note.id]!)).toBe(false);
    expect((await fuseNote(note.id)).cached).toBe(true);

    const rejected = mine()[0]!;
    actions.setConnectionStatus(rejected.id, "dismissed");
    actions.acceptTask(tasks[0]!.id);
    await fuseNote(note.id, { force: true });
    expect(data().connections[rejected.id]?.status).toBe("dismissed");
    expect(data().tasks[tasks[0]!.id]?.status).toBe("todo");
    const pairs = mine().map((c) => actions.pairKey(c.sourceNoteId, c.targetNoteId));
    expect(new Set(pairs).size).toBe(pairs.length);

    const options = { kinds: { concept: true, tag: false, collection: false }, collectionId: "", tag: "", limit: 40, expanded: new Set<string>() };
    const graph = buildGraph(data(), options);
    const ids = new Set(graph.nodes.map((n) => n.id));
    expect(ids.has(`note:${note.id}`)).toBe(true);
    expect(graph.edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
    expect(graph.edges.some((e) => e.connection?.id === rejected.id)).toBe(false);
    expect([...layoutGraph(graph)]).toEqual([...layoutGraph(graph)]);

    const small = buildGraph(data(), { ...options, limit: 3 });
    expect(small.nodes.filter((n) => n.kind === "note")).toHaveLength(3);
    const hub = small.nodes.find((n) => n.kind === "note" && n.hidden > 0)!;
    expect(buildGraph(data(), { ...options, limit: 3, expanded: new Set([hub.id]) }).nodes.find((n) => n.id === hub.id)!.hidden).toBe(0);
  });

  it("keeps workspaces apart and restores the demo", async () => {
    await createWorkspace("Mine", "local");
    expect(Object.keys(data().notes)).toHaveLength(0);
    actions.createNote({ title: "Private" });
    await switchWorkspace("demo");
    expect(actions.findNoteByTitle("Private")).toBeUndefined();
    expect(actions.findNoteByTitle(GUIDE_NOTE.title)).toBeDefined();
    await resetDemo();
    expect(actions.findNoteByTitle(GUIDE_NOTE.title)).toBeUndefined();
    expect(Object.keys((await saved()).notes)).toHaveLength(14);
  });
});
