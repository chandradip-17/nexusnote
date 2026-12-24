import { createStore, del, get, set } from "idb-keyval";
import type { WorkspaceData, WorkspaceMeta } from "@/types";
import { emptyWorkspace } from "@/lib/demo/seed";
import type { WorkspaceRepository } from "./repository";

const VERSION = 1;
interface Stored {
  version: number;
  data: WorkspaceData;
}

const store = () => createStore("nexusnote", "workspaces");

/** Browser storage (IndexedDB). Used for the demo and for private local workspaces. */
export const localRepository: WorkspaceRepository & { destroy(id: string): Promise<void> } = {
  async load(meta) {
    const saved = await get<Stored>(`workspace:${meta.id}`, store());
    if (!saved || saved.version !== VERSION) return null;
    return { ...emptyWorkspace(), ...saved.data };
  },
  async save(meta, _changes, snapshot) {
    await set(`workspace:${meta.id}`, { version: VERSION, data: snapshot } satisfies Stored, store());
  },
  destroy: (id) => del(`workspace:${id}`, store()),
};

const LIST_KEY = "nexusnote:workspaces";
const ACTIVE_KEY = "nexusnote:active";
export const DEMO_META: WorkspaceMeta = { id: "demo", name: "Cairn (demo)", kind: "demo" };

export function listLocalWorkspaces(): WorkspaceMeta[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]");
    const own = Array.isArray(parsed)
      ? parsed.filter((w): w is WorkspaceMeta => typeof w?.id === "string" && typeof w?.name === "string" && w?.kind === "local")
      : [];
    return [DEMO_META, ...own];
  } catch {
    return [DEMO_META];
  }
}

export const saveLocalWorkspaces = (list: WorkspaceMeta[]) =>
  localStorage.setItem(LIST_KEY, JSON.stringify(list.filter((w) => w.kind === "local")));
export const getActiveWorkspaceId = () => localStorage.getItem(ACTIVE_KEY);
export const setActiveWorkspaceId = (id: string) => localStorage.setItem(ACTIVE_KEY, id);
