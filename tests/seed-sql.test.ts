import { beforeAll, expect, it } from "vitest";
import { ALICE, BOB, createDatabase } from "./helpers/db";
import { buildSeedSql } from "./helpers/seed-sql";
import { createDemoWorkspace } from "@/lib/demo/seed";

let t: Awaited<ReturnType<typeof createDatabase>>;
const sql = buildSeedSql();
const forAlice = sql.replace("owner_email text := null", "owner_email text := 'alice@example.com'");
beforeAll(async () => {
  t = await createDatabase();
});

it("keeps supabase/seed.sql in step with the demo", async () => {
  await expect(sql).toMatchFileSnapshot("../supabase/seed.sql");
});

it("asks which account to use when there are several", async () => {
  await expect(t.db.exec(sql)).rejects.toThrow(/several accounts/);
});

it("loads the whole demo into one account, once", async () => {
  await t.db.exec(forAlice);
  await t.db.exec(forAlice);
  const demo = createDemoWorkspace();
  const count = async (user: string, table: string) => (await t.as<{ n: number }>(user, `select count(*)::int as n from ${table}`))[0]!.n;
  expect(await count(ALICE, "workspaces")).toBe(1);
  expect(await count(ALICE, "notes")).toBe(Object.keys(demo.notes).length);
  expect(await count(ALICE, "note_connections")).toBe(Object.keys(demo.connections).length);
  expect(await count(ALICE, "tasks")).toBe(Object.keys(demo.tasks).length);
  expect(await count(ALICE, "flashcards")).toBe(Object.keys(demo.cards).length);
  expect(await count(ALICE, "note_tags")).toBeGreaterThan(0);
  expect(await count(ALICE, "note_concepts")).toBeGreaterThan(0);
  expect(await count(BOB, "notes")).toBe(0);
  // Links inside note bodies must point at the new ids.
  expect(await t.as(ALICE, "select title from notes where content::text like '%\"demo-%'")).toEqual([]);
  const [recent] = await t.as<{ ok: boolean }>(ALICE, "select max(updated_at) between now() - interval '3 days' and now() + interval '1 minute' as ok from notes");
  expect(recent!.ok).toBe(true);
  const [ws] = await t.as<{ id: string }>(ALICE, "select id from workspaces");
  const hits = await t.as<{ note_title: string }>(ALICE, "select note_title from match_note_chunks($1, 'vector database tenant isolation')", [ws!.id]);
  expect(hits.map((h) => h.note_title)).toContain("Vector databases");
});
