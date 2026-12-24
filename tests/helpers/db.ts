import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

export const ALICE = "00000000-0000-4000-8000-00000000000a";
export const BOB = "00000000-0000-4000-8000-00000000000b";

/** Real Postgres with pgvector, in process, with the parts of Neon Auth and the Data API the migration relies on. */
export async function createDatabase() {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(`
    create role anonymous nologin;
    create role authenticated nologin;
    create schema auth;
    create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, email text);
    -- On a new connection Neon's own version loses the user, so the schema must not depend on it.
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  `);
  for (const file of readdirSync("db/migrations").sort()) await db.exec(readFileSync(`db/migrations/${file}`, "utf8"));
  await db.query("insert into neon_auth.\"user\" (id, email) values ($1, 'alice@example.com'), ($2, 'bob@example.com')", [ALICE, BOB]);

  /** Runs a query as a signed-in user, with row-level security in force. */
  const as = async <T>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [user ? JSON.stringify({ sub: user, role: "authenticated" }) : ""]);
      await tx.exec(`set local role ${user ? "authenticated" : "anonymous"}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  return { db, as };
}
