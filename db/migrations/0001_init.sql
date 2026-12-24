-- NexusNote AI schema for Neon.
-- Turn on Neon Auth and the Data API first. They create the neon_auth and auth schemas
-- and the authenticated and anonymous roles that this file uses.
--
-- Every content table carries workspace_id. Foreign keys to notes include it, so a
-- row can never point at a note in another workspace, even through a bug in the app.

create schema if not exists extensions;
create extension if not exists vector with schema extensions;
grant usage on schema extensions to authenticated;

-- Identity -------------------------------------------------------------------

-- A profile for each account with a workspace. create_workspace adds it, because Neon
-- owns the accounts table and does not allow triggers on it.
create table public.users (
  id uuid primary key references neon_auth."user" (id) on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workspaces_owner_idx on public.workspaces (owner_id);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- Content --------------------------------------------------------------------

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);
create index collections_workspace_idx on public.collections (workspace_id);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  collection_id uuid,
  title text not null default '',
  content jsonb not null default '{"type":"doc","content":[]}',
  text text not null default '',
  favorite boolean not null default false,
  source text not null default 'manual' check (source in ('manual', 'text', 'pdf', 'voice', 'meeting', 'ai')),
  archived_at timestamptz,
  deleted_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (collection_id, workspace_id) references public.collections (id, workspace_id) on delete set null (collection_id)
);
create index notes_recent_idx on public.notes (workspace_id, updated_at desc) where deleted_at is null;
create index notes_collection_idx on public.notes (collection_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (workspace_id, name),
  unique (id, workspace_id)
);

create table public.note_tags (
  note_id uuid not null,
  tag_id uuid not null,
  workspace_id uuid not null,
  primary key (note_id, tag_id),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade,
  foreign key (tag_id, workspace_id) references public.tags (id, workspace_id) on delete cascade
);
create index note_tags_tag_idx on public.note_tags (tag_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  note_id uuid not null,
  name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,
  page_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade
);
create index attachments_note_idx on public.attachments (note_id);
create index attachments_workspace_idx on public.attachments (workspace_id);

-- Retrieval ------------------------------------------------------------------

create table public.note_chunks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  note_id uuid not null,
  chunk_index integer not null,
  heading text,
  page integer,
  content text not null,
  content_hash text not null,
  -- 1024 dimensions: keep in step with EMBEDDING_DIMENSIONS in src/lib/embeddings/provider.ts.
  embedding extensions.vector(1024),
  embedding_model text,
  search tsvector generated always as (to_tsvector('english', coalesce(heading, '') || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (note_id, chunk_index),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade
);
create index note_chunks_workspace_idx on public.note_chunks (workspace_id);
create index note_chunks_search_idx on public.note_chunks using gin (search);
create index note_chunks_embedding_idx on public.note_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- Knowledge ------------------------------------------------------------------

create table public.note_analyses (
  id uuid primary key,
  workspace_id uuid not null,
  note_id uuid not null unique,
  content_hash text not null,
  summary text not null,
  suggested_tags jsonb not null default '[]',
  open_questions jsonb not null default '[]',
  engine text not null check (engine in ('simulated', 'claude')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade
);
create index note_analyses_workspace_idx on public.note_analyses (workspace_id);

create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index concepts_name_idx on public.concepts (workspace_id, lower(name));

create table public.note_concepts (
  note_id uuid not null references public.note_analyses (note_id) on delete cascade,
  concept_id uuid not null,
  workspace_id uuid not null,
  rank integer not null default 0,
  primary key (note_id, concept_id),
  foreign key (concept_id, workspace_id) references public.concepts (id, workspace_id) on delete cascade
);
create index note_concepts_concept_idx on public.note_concepts (concept_id);

create table public.note_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  source_note_id uuid not null,
  target_note_id uuid not null,
  relationship text not null check (relationship in ('shared_concept', 'semantic_similarity', 'supports', 'contrasts', 'extends', 'related')),
  explanation text not null,
  shared_concepts jsonb not null default '[]',
  source_quote text,
  target_quote text,
  strength real not null default 0 check (strength between 0 and 1),
  status text not null default 'suggested' check (status in ('suggested', 'accepted', 'dismissed')),
  origin text not null check (origin in ('ai', 'manual')),
  engine text check (engine in ('simulated', 'claude')),
  run_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_note_id <> target_note_id),
  foreign key (source_note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade,
  foreign key (target_note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade
);
-- One connection per pair of notes, in either direction.
create unique index note_connections_pair_idx on public.note_connections (least(source_note_id, target_note_id), greatest(source_note_id, target_note_id));
create index note_connections_target_idx on public.note_connections (target_note_id);
create index note_connections_workspace_idx on public.note_connections (workspace_id, status);

create table public.insights (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  text text not null,
  concept text,
  note_ids uuid[] not null default '{}',
  engine text not null check (engine in ('simulated', 'claude')),
  dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index insights_workspace_idx on public.insights (workspace_id) where not dismissed;

-- Tasks ----------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('suggested', 'todo', 'in_progress', 'done', 'dismissed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date date,
  assignee text,
  source_note_id uuid,
  evidence text,
  origin text not null check (origin in ('ai', 'manual')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (source_note_id, workspace_id) references public.notes (id, workspace_id) on delete set null (source_note_id)
);
create index tasks_board_idx on public.tasks (workspace_id, status, due_date);
create index tasks_note_idx on public.tasks (source_note_id);

-- Study ----------------------------------------------------------------------

create table public.study_sets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  description text not null default '',
  note_ids uuid[] not null default '{}',
  engine text not null check (engine in ('simulated', 'claude')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);
create index study_sets_workspace_idx on public.study_sets (workspace_id);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  set_id uuid not null,
  kind text not null check (kind in ('flashcard', 'quiz')),
  front text not null,
  back text not null,
  options jsonb,
  answer_index integer,
  explanation text not null default '',
  source_note_id uuid,
  source_quote text,
  ease real not null default 2.5,
  interval_days integer not null default 0,
  repetitions integer not null default 0,
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (set_id, workspace_id) references public.study_sets (id, workspace_id) on delete cascade,
  foreign key (source_note_id, workspace_id) references public.notes (id, workspace_id) on delete set null (source_note_id)
);
create index flashcards_due_idx on public.flashcards (workspace_id, due_at);
create index flashcards_set_idx on public.flashcards (set_id);

create table public.study_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  card_id uuid not null,
  set_id uuid not null,
  correct boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (card_id, workspace_id) references public.flashcards (id, workspace_id) on delete cascade
);
create index study_reviews_recent_idx on public.study_reviews (workspace_id, created_at desc);
create index study_reviews_card_idx on public.study_reviews (card_id);

-- Chat -----------------------------------------------------------------------

create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  mode text not null check (mode in ('workspace', 'note')),
  note_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete set null (note_id)
);
create index chat_sessions_recent_idx on public.chat_sessions (workspace_id, updated_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  session_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  sources jsonb not null default '[]',
  engine text check (engine in ('simulated', 'claude')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, workspace_id) references public.chat_sessions (id, workspace_id) on delete cascade
);
create index chat_messages_session_idx on public.chat_messages (session_id, created_at);
create index chat_messages_workspace_idx on public.chat_messages (workspace_id);

-- Access control -------------------------------------------------------------

-- Security definer avoids recursion: policies on workspace_members call this too.
create function public.workspace_role(p_workspace_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.workspace_members where workspace_id = p_workspace_id and user_id = auth.uid();
$$;

alter table public.users enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy "read own profile" on public.users for select to authenticated using (id = auth.uid());

create policy "members read workspace" on public.workspaces for select to authenticated using (public.workspace_role(id) is not null);
create policy "owner updates workspace" on public.workspaces for update to authenticated
  using (public.workspace_role(id) = 'owner') with check (public.workspace_role(id) = 'owner' and owner_id = auth.uid());
create policy "owner deletes workspace" on public.workspaces for delete to authenticated using (public.workspace_role(id) = 'owner');

create policy "members read members" on public.workspace_members for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy "owner adds members" on public.workspace_members for insert to authenticated with check (public.workspace_role(workspace_id) = 'owner' and role <> 'owner');
create policy "owner removes members" on public.workspace_members for delete to authenticated using (public.workspace_role(workspace_id) = 'owner' and role <> 'owner');

do $$
declare t text;
begin
  foreach t in array array[
    'collections', 'notes', 'tags', 'note_tags', 'attachments', 'note_chunks', 'note_analyses', 'concepts', 'note_concepts',
    'note_connections', 'insights', 'tasks', 'study_sets', 'flashcards', 'study_reviews', 'chat_sessions', 'chat_messages'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read" on public.%I for select to authenticated using ((select public.workspace_role(workspace_id)) is not null)', t);
    execute format('create policy "editors insert" on public.%I for insert to authenticated with check ((select public.workspace_role(workspace_id)) in (''owner'', ''editor''))', t);
    execute format('create policy "editors update" on public.%I for update to authenticated using ((select public.workspace_role(workspace_id)) in (''owner'', ''editor'')) with check ((select public.workspace_role(workspace_id)) in (''owner'', ''editor''))', t);
    execute format('create policy "editors delete" on public.%I for delete to authenticated using ((select public.workspace_role(workspace_id)) in (''owner'', ''editor''))', t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select on public.users to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.users from authenticated;
revoke insert on public.workspaces from authenticated; -- create_workspace is the only way in
revoke update on public.workspace_members from authenticated;
revoke all on all tables in schema public from anonymous;

-- Functions ------------------------------------------------------------------

create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  insert into public.users (id, email) select u.id, u.email from neon_auth."user" u where u.id = auth.uid()
    on conflict (id) do update set email = excluded.email, updated_at = now();
  insert into public.workspaces (name, owner_id) values (p_name, auth.uid()) returning id into new_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- The two setters below run as the caller, so row-level security still decides.
create function public.set_note_tags(p_note_id uuid, p_names text[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare ws uuid;
begin
  select workspace_id into ws from public.notes where id = p_note_id;
  if ws is null then raise exception 'Note not found' using errcode = 'P0002'; end if;
  insert into public.tags (workspace_id, name) select distinct ws, n from unnest(p_names) n on conflict (workspace_id, name) do nothing;
  delete from public.note_tags nt using public.tags t where nt.note_id = p_note_id and t.id = nt.tag_id and t.name <> all (p_names);
  insert into public.note_tags (note_id, tag_id, workspace_id)
    select p_note_id, t.id, ws from public.tags t where t.workspace_id = ws and t.name = any (p_names)
    on conflict do nothing;
end $$;

create function public.set_note_concepts(p_note_id uuid, p_concepts jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare ws uuid;
begin
  select workspace_id into ws from public.note_analyses where note_id = p_note_id;
  if ws is null then raise exception 'Analysis not found' using errcode = 'P0002'; end if;
  insert into public.concepts (workspace_id, name, description)
    select distinct on (lower(c ->> 'name')) ws, c ->> 'name', coalesce(c ->> 'description', '') from jsonb_array_elements(p_concepts) c
    on conflict (workspace_id, lower(name)) do nothing;
  delete from public.note_concepts where note_id = p_note_id;
  insert into public.note_concepts (note_id, concept_id, workspace_id, rank)
    select p_note_id, k.id, ws, min(c.ord)::int
    from jsonb_array_elements(p_concepts) with ordinality c (value, ord)
    join public.concepts k on k.workspace_id = ws and lower(k.name) = lower(c.value ->> 'name')
    group by k.id;
end $$;

-- Vector ranking when an embedding is given, full-text ranking otherwise.
create function public.match_note_chunks(
  p_workspace_id uuid, p_query text, p_embedding text default null, p_note_id uuid default null, p_limit integer default 12
) returns table (id uuid, note_id uuid, note_title text, heading text, page integer, content text, score real)
language plpgsql stable security invoker set search_path = 'extensions' as $$
declare
  v extensions.vector(1024) := p_embedding::extensions.vector(1024);
  -- Any term may match; ranking rewards passages that match more of them.
  q tsquery := replace(plainto_tsquery('english', p_query)::text, ' & ', ' | ')::tsquery;
  n integer := least(greatest(p_limit, 1), 50);
begin
  if v is not null then
    return query
      select c.id, c.note_id, nt.title, c.heading, c.page, c.content, (1 - (c.embedding <=> v))::real
      from public.note_chunks c join public.notes nt on nt.id = c.note_id
      where c.workspace_id = p_workspace_id and c.embedding is not null
        and nt.deleted_at is null and nt.archived_at is null and (p_note_id is null or c.note_id = p_note_id)
      order by c.embedding <=> v limit n;
  else
    return query
      select c.id, c.note_id, nt.title, c.heading, c.page, c.content, ts_rank_cd(c.search, q)::real
      from public.note_chunks c join public.notes nt on nt.id = c.note_id
      where c.workspace_id = p_workspace_id and c.search @@ q
        and nt.deleted_at is null and nt.archived_at is null and (p_note_id is null or c.note_id = p_note_id)
      order by ts_rank_cd(c.search, q) desc limit n;
  end if;
end $$;
-- Keeps recall high when an HNSW scan is filtered to one workspace (pgvector 0.8 or later).
alter function public.match_note_chunks set hnsw.iterative_scan = 'strict_order';

revoke execute on all functions in schema public from public, anonymous;
grant execute on function public.workspace_role, public.create_workspace, public.set_note_tags, public.set_note_concepts, public.match_note_chunks to authenticated;
