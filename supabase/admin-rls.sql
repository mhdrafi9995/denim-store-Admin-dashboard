-- ==========================================================================
-- Denim Store Kochi — Secure Admin Authorization & RLS for public."Table"
--
-- IMPORTANT:
--   * Does NOT create a new product table.
--   * Does NOT disable Row Level Security (RLS stays ENABLED).
--   * Does NOT grant ANY public/anon access to warehouse stock.
--   * Does NOT modify or delete any existing rows in public."Table".
--
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- ---------- 1. Admin/Team Profiles Table (linked to Supabase Auth) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique,
  full_name text not null default 'Team Member',
  role text not null default 'staff'
    check (role in ('admin', 'staff', 'warehouse')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Always default new signups to lowest privilege ('staff') so clients cannot self-assign 'admin'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    'staff'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 2. Verified Admin Helper Function ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Restrict execute permissions cleanly
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ---------- 3. RLS on public.profiles ----------
alter table public.profiles enable row level security;

drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles"
  on public.profiles
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Prevent anonymous visitors from reading or writing profiles
revoke all on table public.profiles from anon;

-- ---------- 4. Strict Admin-Only RLS on Existing public."Table" ----------
-- Confirm RLS remains ENABLED (never disabled)
alter table public."Table" enable row level security;

-- Explicitly revoke direct privileges from anonymous visitors
revoke all on table public."Table" from anon;

-- Remove any conflicting older policies if present
drop policy if exists "Admin SELECT Table" on public."Table";
drop policy if exists "Admin INSERT Table" on public."Table";
drop policy if exists "Admin UPDATE Table" on public."Table";
drop policy if exists "Admin DELETE Table" on public."Table";
drop policy if exists "Allow authenticated read Table" on public."Table";
drop policy if exists "Allow authenticated insert Table" on public."Table";
drop policy if exists "Allow authenticated update Table" on public."Table";
drop policy if exists "Allow authenticated delete Table" on public."Table";
drop policy if exists "Allow authenticated write Table" on public."Table";
drop policy if exists "Allow anon read Table" on public."Table";

-- SELECT (Read warehouse products — verified Admin only)
create policy "Admin SELECT Table"
  on public."Table"
  for select
  to authenticated
  using (public.is_admin());

-- INSERT (Add new product — verified Admin only)
create policy "Admin INSERT Table"
  on public."Table"
  for insert
  to authenticated
  with check (public.is_admin());

-- UPDATE (Edit product & update stock — verified Admin only)
create policy "Admin UPDATE Table"
  on public."Table"
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- DELETE (Delete product — verified Admin only)
create policy "Admin DELETE Table"
  on public."Table"
  for delete
  to authenticated
  using (public.is_admin());

-- ---------- 5. Assign ONLY Existing Auth User as First Admin ----------
-- Links strictly by auth.users.id = 'd27b24a4-9e40-4c88-86bf-6f4fd346ad61'
-- and email = 'rc1rafi@gmail.com' without creating any new Auth user.
insert into public.profiles (id, email, full_name, role)
select id, email, 'MR Rafi', 'admin'
from auth.users
where id = 'd27b24a4-9e40-4c88-86bf-6f4fd346ad61'
  and lower(email) = lower('rc1rafi@gmail.com')
on conflict (id) do update
  set role = 'admin',
      email = excluded.email,
      full_name = excluded.full_name,
      updated_at = now();

-- ==========================================================================
-- OPTIONAL VERIFICATION QUERIES (run after executing above):
--
--   select id, email, full_name, role from public.profiles;
--
--   select tablename, rowsecurity
--   from pg_tables
--   where schemaname = 'public' and tablename in ('Table', 'profiles');
--
--   select policyname, cmd, roles, qual, with_check
--   from pg_policies
--   where schemaname = 'public' and tablename in ('Table', 'profiles')
--   order by tablename, cmd;
-- ==========================================================================
