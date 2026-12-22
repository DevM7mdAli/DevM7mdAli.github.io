-- 0009: only listed admins can write.
--
-- Before this, is_admin() returned true for ANY signed-in account and four
-- policies skipped it entirely, so disabled sign-ups were the only protection.
--
-- To add an admin later (SQL editor):
--   insert into private.admins (user_id) values ('<auth user id>');

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admins enable row level security;

-- Seed with the owner. Refuses to guess if there is more than one account.
do $$
begin
  if not exists (select 1 from private.admins) then
    if (select count(*) from auth.users) <> 1 then
      raise exception 'Expected exactly one auth user; add the admin to private.admins by hand';
    end if;
    insert into private.admins (user_id) select id from auth.users;
  end if;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.admins a where a.user_id = (select auth.uid())
  );
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Public tables: one read policy and one admin write policy each.
drop policy if exists "Allow public read access on experiences" on public.experiences;
drop policy if exists "Allow public read access on projects" on public.projects;
drop policy if exists "Allow public read access on categories" on public.project_categories;

drop policy if exists "Admin write experiences" on public.experiences;
create policy "Admin write experiences" on public.experiences
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin write profile_settings" on public.profile_settings;
create policy "Admin write profile_settings" on public.profile_settings
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin write categories" on public.project_categories;
create policy "Admin write categories" on public.project_categories
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin write projects" on public.projects;
create policy "Admin write projects" on public.projects
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "admin write project_skills" on public.project_skills;
create policy "admin write project_skills" on public.project_skills
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "admin write skill_groups" on public.skill_groups;
create policy "admin write skill_groups" on public.skill_groups
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "admin write skills" on public.skills;
create policy "admin write skills" on public.skills
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Storage: uploads, replacements and deletes in portfolio-assets.
drop policy if exists "admin insert assets" on storage.objects;
create policy "admin insert assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-assets' and (select public.is_admin()));

drop policy if exists "admin update assets" on storage.objects;
create policy "admin update assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio-assets' and (select public.is_admin()))
  with check (bucket_id = 'portfolio-assets' and (select public.is_admin()));

drop policy if exists "admin delete assets" on storage.objects;
create policy "admin delete assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-assets' and (select public.is_admin()));

-- Reordering: RLS filters blocked rows silently, so fail loudly instead of
-- letting the CMS report "Order saved" when nothing changed.
create or replace function public.reorder_projects(ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.projects p
  set sort_order = x.ord - 1
  from unnest(ids) with ordinality as x(id, ord)
  where p.id = x.id;
  get diagnostics changed = row_count;

  if changed <> coalesce(cardinality(ids), 0) then
    raise exception 'Reorder blocked: % of % projects updated',
      changed, coalesce(cardinality(ids), 0)
      using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.reorder_projects(uuid[]) from public, anon;
grant execute on function public.reorder_projects(uuid[]) to authenticated, service_role;
