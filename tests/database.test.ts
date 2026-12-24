import { beforeAll, describe, expect, it } from "vitest";
import { ALICE, BOB, createDatabase } from "./helpers/db";
import { createDemoWorkspace } from "@/lib/demo/seed";
import { SQL_TABLE, fromRow, toRow } from "@/lib/database/supabase";
import { TABLES } from "@/lib/database/repository";

type Db = Awaited<ReturnType<typeof createDatabase>>;
let t: Db;
let wsA: string;
let wsB: string;

const addNote = async (user: string, ws: string, title: string, text = title) =>
  (await t.as<{ id: string }>(user, "insert into notes (workspace_id, title, text) values ($1, $2, $3) returning id", [ws, title, text]))[0]!.id;

beforeAll(async () => {
  t = await createDatabase();
  wsA = (await t.as<{ id: string }>(ALICE, "select create_workspace('Alice') as id"))[0]!.id;
  wsB = (await t.as<{ id: string }>(BOB, "select create_workspace('Bob') as id"))[0]!.id;
});

describe("schema and row-level security", () => {
  it("creates a profile for each new account and an owner membership", async () => {
    expect((await t.db.query("select id from public.users")).rows).toHaveLength(2);
    expect(await t.as(ALICE, "select role from workspace_members where workspace_id = $1", [wsA])).toEqual([{ role: "owner" }]);
  });

  it("protects every table with row-level security", async () => {
    const { rows } = await t.db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });

  it("hides one user's workspace from another", async () => {
    const id = await addNote(ALICE, wsA, "Private");
    expect(await t.as(BOB, "select id from notes where id = $1", [id])).toEqual([]);
    expect(await t.as(BOB, "select id from workspaces where id = $1", [wsA])).toEqual([]);
    expect(await t.as(BOB, "update notes set title = 'x' where id = $1 returning id", [id])).toEqual([]);
    expect(await t.as(BOB, "delete from notes where id = $1 returning id", [id])).toEqual([]);
    await expect(addNote(BOB, wsA, "Intruder")).rejects.toThrow(/row-level security/);
  });

  it("stops a user moving their own note into someone else's workspace", async () => {
    const id = await addNote(BOB, wsB, "Bob's");
    await expect(t.as(BOB, "update notes set workspace_id = $1 where id = $2", [wsA, id])).rejects.toThrow(/row-level security/);
  });

  it("refuses connections across workspaces", async () => {
    const mine = await addNote(BOB, wsB, "Mine");
    const theirs = await addNote(ALICE, wsA, "Theirs");
    await expect(
      t.as(BOB, "insert into note_connections (workspace_id, source_note_id, target_note_id, relationship, explanation, origin) values ($1, $2, $3, 'related', 'x', 'manual')", [wsB, mine, theirs]),
    ).rejects.toThrow(/foreign key/);
  });

  it("gives anonymous visitors nothing", async () => {
    await expect(t.as(null, "select * from notes")).rejects.toThrow(/permission denied/);
    await expect(t.as(null, "select create_workspace('x')")).rejects.toThrow(/permission denied/);
  });

  it("stops members granting themselves access", async () => {
    await expect(t.as(BOB, "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'editor')", [wsA, BOB])).rejects.toThrow(/row-level security/);
    await expect(t.as(BOB, "insert into workspaces (name, owner_id) values ('x', $1)", [BOB])).rejects.toThrow(/permission denied/);
  });

  it("lets a viewer read but not write", async () => {
    await t.as(ALICE, "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'viewer')", [wsA, BOB]);
    expect((await t.as(BOB, "select id from notes where workspace_id = $1", [wsA])).length).toBeGreaterThan(0);
    await expect(addNote(BOB, wsA, "No")).rejects.toThrow(/row-level security/);
    await t.as(ALICE, "delete from workspace_members where workspace_id = $1 and user_id = $2", [wsA, BOB]);
    expect(await t.as(BOB, "select id from notes where workspace_id = $1", [wsA])).toEqual([]);
  });
});

describe("tags and concepts", () => {
  it("replaces a note's tags and reuses tag rows", async () => {
    const id = await addNote(ALICE, wsA, "Tagged");
    const tags = () => t.as<{ name: string }>(ALICE, "select t.name from note_tags nt join tags t on t.id = nt.tag_id where nt.note_id = $1 order by 1", [id]);
    await t.as(ALICE, "select set_note_tags($1, $2)", [id, ["ai", "draft"]]);
    await t.as(ALICE, "select set_note_tags($1, $2)", [id, ["ai", "final"]]);
    expect((await tags()).map((r) => r.name)).toEqual(["ai", "final"]);
    await t.as(ALICE, "select set_note_tags($1, $2)", [id, []]);
    expect(await tags()).toEqual([]);
    await expect(t.as(BOB, "select set_note_tags($1, $2)", [id, ["hack"]])).rejects.toThrow(/not found/i);
  });
});

describe("retrieval", () => {
  const vec = (i: number) => JSON.stringify(Array.from({ length: 1024 }, (_, k) => (k === i ? 1 : 0.001)));

  it("ranks by vector similarity, and by words without an embedding", async () => {
    const near = await addNote(ALICE, wsA, "Near");
    const far = await addNote(ALICE, wsA, "Far");
    const secret = await addNote(BOB, wsB, "Secret");
    const chunk = "insert into note_chunks (workspace_id, note_id, chunk_index, content, content_hash, embedding) values ($1, $2, 0, $3, 'h', $4)";
    await t.as(ALICE, chunk, [wsA, near, "Embeddings make semantic search possible.", vec(1)]);
    await t.as(ALICE, chunk, [wsA, far, "The launch party needs a venue.", vec(500)]);
    await t.as(BOB, chunk, [wsB, secret, "Embeddings that Alice must never see.", vec(1)]);

    const match = "select note_title from match_note_chunks($1, $2, $3)";
    expect(await t.as(ALICE, match, [wsA, "", vec(1)])).toEqual([{ note_title: "Near" }, { note_title: "Far" }]);
    expect(await t.as(ALICE, match, [wsA, "how does semantic search work?", null])).toEqual([{ note_title: "Near" }]);
    expect(await t.as(ALICE, match, [wsB, "embeddings", vec(1)])).toEqual([]);
    await t.as(ALICE, "update notes set deleted_at = now() where id = $1", [near]);
    expect(await t.as(ALICE, match, [wsA, "", vec(1)])).toEqual([{ note_title: "Far" }]);
  });
});

describe("repository mapping", () => {
  it("writes every demo entity to its table and reads it back unchanged", async () => {
    const data = createDemoWorkspace(new Date("2026-06-10T09:00:00Z"));
    const ws = (await t.as<{ id: string }>(ALICE, "select create_workspace('Mapping') as id"))[0]!.id;
    // Demo ids are readable strings; the database wants UUIDs.
    const ids = new Map<string, string>();
    const text = JSON.stringify(data).replace(/"(demo-[a-z]+(?:-[a-z0-9]+)*)"/g, (_, id: string) => {
      if (!ids.has(id)) ids.set(id, crypto.randomUUID());
      return `"${ids.get(id)}"`;
    });
    const mapped = JSON.parse(text) as typeof data;
    for (const table of TABLES) {
      for (const entity of Object.values(mapped[table])) {
        const row = toRow(table, entity, ws);
        const cols = Object.keys(row);
        const isUuidArray = (c: string) => c === "note_ids";
        const values = cols.map((c) => (row[c] !== null && typeof row[c] === "object" && !isUuidArray(c) ? JSON.stringify(row[c]) : row[c]));
        await t.as(ALICE, `insert into ${SQL_TABLE[table]} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, values);
      }
    }
    for (const a of Object.values(mapped.analyses)) await t.as(ALICE, "select set_note_concepts($1, $2)", [a.noteId, JSON.stringify(a.concepts)]);

    const [note] = await t.as<Record<string, unknown>>(ALICE, "select *, '[{\"tags\":{\"name\":\"ai\"}}]'::jsonb as note_tags from notes where workspace_id = $1 and title = 'Vector databases'", [ws]);
    const back = fromRow("notes", note!) as (typeof data.notes)[string];
    const original = Object.values(mapped.notes).find((n) => n.title === "Vector databases")!;
    expect(back.content).toEqual(original.content);
    expect(back.tags).toEqual(["ai"]);
    expect(back.collectionId).toBe(original.collectionId);
    expect(back).not.toHaveProperty("workspaceId");
    const concepts = await t.as<{ name: string }>(ALICE, "select c.name from note_concepts nc join concepts c on c.id = nc.concept_id where nc.note_id = $1 order by nc.rank", [original.id]);
    expect(concepts.map((c) => c.name)).toEqual(mapped.analyses[Object.keys(mapped.analyses).find((k) => mapped.analyses[k]!.noteId === original.id)!]!.concepts.map((c) => c.name));
  });
});
