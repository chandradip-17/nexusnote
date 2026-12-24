import type { WorkspaceData } from "@/types";
import { createDemoWorkspace } from "@/lib/demo/seed";
import { SQL_TABLE, toRow } from "@/lib/database/cloud";
import { TABLES } from "@/lib/database/repository";
import { chunkNote } from "@/lib/retrieval/chunk";
import { hashText } from "@/lib/utils";

/** Fixed, and at midday UTC, so the file comes out the same in every time zone. */
const ANCHOR = "2026-06-10T12:00:00.000Z";

/** Builds db/seed.sql from the same data as the browser demo, so the two cannot drift apart. */
export function buildSeedSql(data: WorkspaceData = createDemoWorkspace(new Date(ANCHOR))): string {
  const tables = TABLES.filter((t) => Object.keys(data[t]).length);
  const payload = Object.fromEntries(
    tables.map((t) => [SQL_TABLE[t], Object.values(data[t]).map((e) => ({ ...toRow(t, e, ""), workspace_id: undefined }))]),
  );
  const extra = {
    note_tags: Object.values(data.notes).map((n) => ({ note_id: n.id, names: n.tags })),
    note_concepts: Object.values(data.analyses).map((a) => ({ note_id: a.noteId, concepts: a.concepts })),
    note_chunks: Object.values(data.notes).flatMap((n) =>
      chunkNote(n).map((c) => ({ note_id: n.id, chunk_index: c.index, heading: c.heading, page: c.page, content: c.text, content_hash: hashText(`${n.title}\n${c.heading ?? ""}\n${c.text}`) })),
    ),
  };
  const lines = Object.entries({ ...payload, ...extra }).map(([name, rows]) => `  "${name}": [\n${rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]`);

  return `-- Demo workspace for NexusNote AI: Cairn, a fictional startup. Every person and company in it is invented.
-- Generated from src/lib/demo by "npm run seed:sql". Edit the source, not this file.
--
-- How to use it: sign up in the app once, then run this file in the Neon SQL Editor.
-- It adds one workspace to that account and changes nothing else. Running it again does nothing.
-- If the project has more than one account, put the right email on the next line but one.
do $seed$
declare
  owner_email text := null; -- for example 'you@example.com'
  owner uuid;
  ws uuid := gen_random_uuid();
  shift interval := date_trunc('minute', now()) - timestamptz '${ANCHOR}';
  item record;
  raw text := $json$
{
${lines.join(",\n")}
}
$json$;
  seed jsonb;
begin
  if owner_email is null then
    if (select count(*) from neon_auth."user") > 1 then
      raise exception 'This project has several accounts. Set owner_email at the top of the file.';
    end if;
    select id into owner from neon_auth."user";
  else
    select id into owner from neon_auth."user" where lower(email) = lower(owner_email);
  end if;
  if owner is null then
    raise notice 'No matching account yet. Sign up in the app first, then run this file again.';
    return;
  end if;
  if exists (select 1 from public.workspaces where owner_id = owner and name = 'Cairn (demo)') then
    raise notice 'This account already has the demo workspace.';
    return;
  end if;

  -- Readable ids become new UUIDs, and dates move so the workspace looks freshly used.
  for item in select distinct m[1] as value from regexp_matches(raw, '"(demo-[a-z0-9-]+)"', 'g') m loop
    raw := replace(raw, '"' || item.value || '"', '"' || gen_random_uuid() || '"');
  end loop;
  for item in select distinct m[1] as value from regexp_matches(raw, '"(\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z)"', 'g') m loop
    raw := replace(raw, '"' || item.value || '"', to_json(item.value::timestamptz + shift)::text);
  end loop;
  for item in select distinct m[1] as value from regexp_matches(raw, '"due_date":"(\\d{4}-\\d\\d-\\d\\d)"', 'g') m loop
    raw := replace(raw, '"due_date":"' || item.value || '"', '"due_date":"' || (current_date + (item.value::date - date '${ANCHOR.slice(0, 10)}')) || '"');
  end loop;
  seed := raw::jsonb;

  insert into public.users (id, email) select u.id, u.email from neon_auth."user" u where u.id = owner on conflict (id) do nothing;
  insert into public.workspaces (id, name, owner_id) values (ws, 'Cairn (demo)', owner);
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, owner, 'owner');
${tables
  .map((t) => SQL_TABLE[t])
  .map((name) => `  insert into public.${name} select r.* from jsonb_array_elements(seed -> '${name}') e, jsonb_populate_record(null::public.${name}, e || jsonb_build_object('workspace_id', ws)) r;`)
  .join("\n")}
  perform public.set_note_tags((e ->> 'note_id')::uuid, array(select jsonb_array_elements_text(e -> 'names'))) from jsonb_array_elements(seed -> 'note_tags') e;
  perform public.set_note_concepts((e ->> 'note_id')::uuid, e -> 'concepts') from jsonb_array_elements(seed -> 'note_concepts') e;
  insert into public.note_chunks (workspace_id, note_id, chunk_index, heading, page, content, content_hash)
    select ws, (e ->> 'note_id')::uuid, (e ->> 'chunk_index')::int, e ->> 'heading', (e ->> 'page')::int, e ->> 'content', e ->> 'content_hash'
    from jsonb_array_elements(seed -> 'note_chunks') e;
end $seed$;
`;
}
