import { create } from "zustand";
import { toast } from "sonner";
import type { TableName, WorkspaceData, WorkspaceMeta } from "@/types";
import { browserDb, isSignedIn } from "@/lib/database/client";
import {
  DEMO_META, getActiveWorkspaceId, listLocalWorkspaces, localRepository, saveLocalWorkspaces, setActiveWorkspaceId,
} from "@/lib/database/local";
import { diffWorkspace, type TableChange, type WorkspaceRepository } from "@/lib/database/repository";
import { createCloudWorkspace, listCloudWorkspaces, cloudRepository } from "@/lib/database/cloud";
import { createDemoWorkspace, emptyWorkspace } from "@/lib/demo/seed";
import { errorMessage, uid } from "@/lib/utils";

interface WorkspaceState {
  status: "loading" | "ready" | "error";
  error: string | null;
  meta: WorkspaceMeta;
  workspaces: WorkspaceMeta[];
  data: WorkspaceData;
  saveState: "saved" | "pending" | "error";
}

export const useWorkspace = create<WorkspaceState>(() => ({
  status: "loading",
  error: null,
  meta: DEMO_META,
  workspaces: [DEMO_META],
  data: emptyWorkspace(),
  saveState: "saved",
}));

const SAVE_DELAY = 350;
let persisted: WorkspaceData = useWorkspace.getState().data;
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;
let attempt = 0;
let channel: BroadcastChannel | null = null;

/** Re-indexes notes for semantic search after a cloud save. Failure only affects ranking. */
function indexNotes(ids: string[]) {
  if (!ids.length) return;
  void fetch("/api/notes/index", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ noteIds: ids.slice(0, 20) }),
  })
    .then(() => indexNotes(ids.slice(20)))
    .catch(() => undefined);
}

function repositoryFor(meta: WorkspaceMeta): WorkspaceRepository {
  if (meta.kind !== "cloud") return localRepository;
  const db = browserDb();
  if (!db) throw new Error("Accounts are turned off on this deployment.");
  return cloudRepository(db, indexNotes);
}

/** Writes pending changes now. Safe to call at any time; saves never overlap. */
export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  while (inFlight) await inFlight;
  const { data, meta } = useWorkspace.getState();
  const changes = diffWorkspace(persisted, data);
  if (!changes.length) {
    localStorage.removeItem(journalKey(meta.id));
    if (useWorkspace.getState().saveState !== "saved") useWorkspace.setState({ saveState: "saved" });
    return;
  }
  inFlight = (async () => {
    try {
      await repositoryFor(meta).save(meta, changes, data);
      persisted = data;
      attempt = 0;
      localStorage.removeItem(journalKey(meta.id));
      channel?.postMessage({ id: meta.id });
      if (useWorkspace.getState().data === data) useWorkspace.setState({ saveState: "saved" });
    } catch (error) {
      attempt++;
      useWorkspace.setState({ saveState: "error" });
      if (attempt === 1) toast.error("Your latest changes aren't saved yet", { description: `${errorMessage(error)} Retrying in the background.` });
      if (attempt <= 6) timer = setTimeout(() => void flush(), Math.min(30_000, 1000 * 2 ** attempt));
    } finally {
      inFlight = null;
    }
  })();
  await inFlight;
}

const journalKey = (id: string) => `nexusnote:unsaved:${id}`;

/** Leaving the page can cut an async save short, so what is pending is also written synchronously. */
function writeJournal() {
  const { data, meta, status } = useWorkspace.getState();
  const changes = status === "ready" ? diffWorkspace(persisted, data) : [];
  if (!changes.length) return;
  try {
    localStorage.setItem(journalKey(meta.id), JSON.stringify(changes));
  } catch {
    // Too large for localStorage. The normal save is still under way.
  }
}

/** Replays what the last visit could not finish saving. */
export function replayJournal(id: string, data: WorkspaceData): WorkspaceData {
  const raw = localStorage.getItem(journalKey(id));
  if (!raw) return data;
  let changes: TableChange[];
  try {
    changes = JSON.parse(raw) as TableChange[];
  } catch {
    localStorage.removeItem(journalKey(id));
    return data;
  }
  const next = { ...data };
  for (const { table, upsert, remove } of changes) {
    const rows: Record<string, { id: string; updatedAt: string }> = { ...next[table] };
    for (const row of upsert) if (!rows[row.id] || rows[row.id]!.updatedAt <= row.updatedAt) rows[row.id] = row;
    for (const gone of remove) delete rows[gone];
    Object.assign(next, { [table]: rows });
  }
  return next;
}

/** Shown while text is still in the editor and has not reached the store. */
export const markPending = () => useWorkspace.getState().saveState === "saved" && useWorkspace.setState({ saveState: "pending" });

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flush(), SAVE_DELAY);
}

/** The single write path: every feature changes data through here. */
export function mutate(recipe: (data: WorkspaceData) => Partial<WorkspaceData>) {
  const { data, status } = useWorkspace.getState();
  if (status !== "ready") return;
  useWorkspace.setState({ data: { ...data, ...recipe(data) }, saveState: "pending" });
  schedule();
}

export function put<T extends TableName>(table: T, ...rows: WorkspaceData[T][string][]) {
  mutate((d) => ({ [table]: { ...d[table], ...Object.fromEntries(rows.map((r) => [r.id, r])) } }));
}

export function patch<T extends TableName>(table: T, id: string, changes: Partial<WorkspaceData[T][string]>, touch = true) {
  mutate((d) => {
    const row = d[table][id];
    if (!row) return {};
    const next = { ...row, ...changes, ...(touch && { updatedAt: new Date().toISOString() }) };
    return { [table]: { ...d[table], [id]: next } };
  });
}

export function drop(table: TableName, ids: string[]) {
  const gone = new Set(ids);
  mutate((d) => ({ [table]: Object.fromEntries(Object.entries(d[table]).filter(([id]) => !gone.has(id))) }));
}

async function open(meta: WorkspaceMeta) {
  let data = await repositoryFor(meta).load(meta);
  let fresh = false;
  if (!data) {
    data = meta.kind === "demo" ? createDemoWorkspace() : emptyWorkspace();
    fresh = true;
  }
  persisted = fresh ? emptyWorkspace() : data;
  setActiveWorkspaceId(meta.id);
  const current = replayJournal(meta.id, data);
  useWorkspace.setState({ meta, data: current, status: "ready", error: null, saveState: "saved" });
  if (fresh || current !== data) await flush();
}

/** Adds the signed-in user's workspaces to the list. False when they couldn't be reached. */
async function addCloudWorkspaces(): Promise<boolean> {
  try {
    const db = browserDb();
    if (!db || !(await isSignedIn())) return true;
    const cloud = await listCloudWorkspaces(db);
    useWorkspace.setState(({ workspaces }) => ({ workspaces: [...cloud, ...workspaces.filter((w) => !cloud.some((c) => c.id === w.id))] }));
    return true;
  } catch (error) {
    toast.error("Couldn't reach your cloud workspaces", { description: `${errorMessage(error)} Local workspaces still work.` });
    return false;
  }
}

/** After signing in, the next load opens the account's first workspace instead of the last local one. */
export const openCloudNext = () => setActiveWorkspaceId("cloud");

let booted = false;
export async function bootWorkspace() {
  if (booted) return;
  booted = true;
  const local = listLocalWorkspaces();
  const active = getActiveWorkspaceId();
  useWorkspace.setState({ workspaces: local });
  // A workspace in this browser opens at once. Only a cloud workspace has to wait for the network.
  const here = active === null ? DEMO_META : local.find((w) => w.id === active);
  const cloud = addCloudWorkspaces();
  const reached = here ? true : await cloud;
  const { workspaces } = useWorkspace.getState();
  const meta = here ?? workspaces.find((w) => w.id === active) ?? workspaces[0] ?? DEMO_META;
  try {
    await open(meta);
  } catch (error) {
    useWorkspace.setState({ status: "error", error: errorMessage(error), meta });
  }
  if (!reached && active) setActiveWorkspaceId(active); // Try the cloud workspace again next time.

  const leave = () => {
    writeJournal();
    void flush();
  };
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
  window.addEventListener("pagehide", leave);
  window.addEventListener("online", () => void flush());

  // Keep a second tab on the same local workspace in step, unless it has unsaved edits.
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("nexusnote");
    channel.onmessage = async (event: MessageEvent<{ id: string }>) => {
      const { meta: current, saveState } = useWorkspace.getState();
      if (current.kind === "cloud" || event.data.id !== current.id || saveState !== "saved") return;
      const data = await localRepository.load(current);
      if (data && useWorkspace.getState().saveState === "saved") {
        persisted = data;
        useWorkspace.setState({ data });
      }
    };
  }
}

export async function retryBoot() {
  booted = false;
  useWorkspace.setState({ status: "loading", error: null });
  await bootWorkspace();
}

export async function switchWorkspace(id: string) {
  const meta = useWorkspace.getState().workspaces.find((w) => w.id === id);
  if (!meta || meta.id === useWorkspace.getState().meta.id) return;
  await flush();
  useWorkspace.setState({ status: "loading" });
  try {
    await open(meta);
  } catch (error) {
    useWorkspace.setState({ status: "error", error: errorMessage(error) });
  }
}

export async function createWorkspace(name: string, kind: "local" | "cloud") {
  const db = browserDb();
  const meta: WorkspaceMeta = kind === "cloud" && db ? await createCloudWorkspace(db, name) : { id: uid(), name, kind: "local" };
  const workspaces = [...useWorkspace.getState().workspaces, meta];
  if (meta.kind === "local") saveLocalWorkspaces(workspaces);
  useWorkspace.setState({ workspaces });
  await switchWorkspace(meta.id);
}

export async function deleteLocalWorkspace(id: string) {
  const { workspaces, meta } = useWorkspace.getState();
  const target = workspaces.find((w) => w.id === id);
  if (target?.kind !== "local") return;
  if (meta.id === id) await switchWorkspace(DEMO_META.id);
  const rest = workspaces.filter((w) => w.id !== id);
  saveLocalWorkspaces(rest);
  await localRepository.destroy(id);
  useWorkspace.setState({ workspaces: rest });
}

export async function resetDemo() {
  const { meta } = useWorkspace.getState();
  if (meta.kind !== "demo") return;
  mutate(() => createDemoWorkspace());
  await flush();
}
