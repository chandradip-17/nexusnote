import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

export const ALICE = "00000000-0000-4000-8000-00000000000a";
export const BOB = "00000000-0000-4000-8000-00000000000b";

/** Real Postgres with pgvector, in process, with the parts of Supabase the migration relies on. */
export async function createDatabase() {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create schema extensions;
    grant usage on schema extensions to authenticated, anon;
  `);
  await db.exec(readFileSync("supabase/migrations/20260101000000_init.sql", "utf8"));
  await db.query("insert into auth.users (id, email) values ($1, 'alice@example.com'), ($2, 'bob@example.com')", [ALICE, BOB]);

  /** Runs a query as a signed-in user, with row-level security in force. */
  const as = async <T>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  return { db, as };
}
