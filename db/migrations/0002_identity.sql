-- Who is signed in, read from the claims that the Data API sets for each request.
--
-- Neon's auth.uid() reads the same claims, but the extension behind it loads on first use, and
-- loading it clears them. The first request on every new database connection then ran as nobody:
-- sign-up failed with "Not signed in", and lists came back empty. Nothing here may call auth.*.

begin;

create function public.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;
revoke all on function public.current_user_id() from public, anonymous;
grant execute on function public.current_user_id() to authenticated;

create or replace function public.workspace_role(p_workspace_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.workspace_members where workspace_id = p_workspace_id and user_id = public.current_user_id();
$$;

alter policy "read own profile" on public.users using (id = public.current_user_id());
alter policy "owner updates workspace" on public.workspaces
  with check (public.workspace_role(id) = 'owner' and owner_id = public.current_user_id());

create or replace function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.current_user_id();
  new_id uuid;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  insert into public.users (id, email) select u.id, u.email from neon_auth."user" u where u.id = me
    on conflict (id) do update set email = excluded.email, updated_at = now();
  insert into public.workspaces (name, owner_id) values (p_name, me) returning id into new_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_id, me, 'owner');
  return new_id;
end $$;

commit;
