import type { TableName, WorkspaceData, WorkspaceMeta } from "@/types";

export const TABLES: TableName[] = [
  // Parents come before children so foreign keys hold when changes are written in order.
  "collections", "notes", "analyses", "connections", "insights", "tasks",
  "studySets", "cards", "reviews", "chatSessions", "chatMessages", "attachments",
];

export interface TableChange {
  table: TableName;
  upsert: WorkspaceData[TableName][string][];
  remove: string[];
}

/** Where a workspace is stored. The UI never knows which one is active. */
export interface WorkspaceRepository {
  load(meta: WorkspaceMeta): Promise<WorkspaceData | null>;
  save(meta: WorkspaceMeta, changes: TableChange[], snapshot: WorkspaceData): Promise<void>;
}

/** Row-level diff. Entities are immutable in the store, so identity comparison is enough. */
export function diffWorkspace(prev: WorkspaceData, next: WorkspaceData): TableChange[] {
  const changes: TableChange[] = [];
  for (const table of TABLES) {
    const before = prev[table] as Record<string, WorkspaceData[TableName][string]>;
    const after = next[table] as Record<string, WorkspaceData[TableName][string]>;
    if (before === after) continue;
    const upsert = Object.values(after).filter((row) => before[row.id] !== row);
    const remove = Object.keys(before).filter((id) => !after[id]);
    if (upsert.length || remove.length) changes.push({ table, upsert, remove });
  }
  return changes;
}
