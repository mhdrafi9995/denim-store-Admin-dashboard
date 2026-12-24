-- ==========================================================================
-- Denim Store Kochi — Secure RLS Policies for public.enquiries
--
-- IMPORTANT:
--   * Does NOT create a new table (uses your existing public.enquiries).
--   * Does NOT delete or overwrite any existing enquiry records.
--   * Protects customer information (shop name, contact name, phone/WhatsApp):
--       - Website visitors (anon) can ONLY SUBMIT (INSERT) new enquiries.
--       - ONLY verified Admins (public.is_admin()) can SELECT, UPDATE, DELETE.
--
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- Enable Row Level Security on existing public.enquiries
alter table public.enquiries enable row level security;

-- Lock down privileges explicitly
revoke all on table public.enquiries from anon;
grant insert on table public.enquiries to anon;
grant select, insert, update, delete on table public.enquiries to authenticated;

-- Drop older policies with matching names so this script is safe to re-run
drop policy if exists "Public submit enquiries" on public.enquiries;
drop policy if exists "Admin read enquiries" on public.enquiries;
drop policy if exists "Admin update enquiries" on public.enquiries;
drop policy if exists "Admin delete enquiries" on public.enquiries;

-- 1. Website visitors can submit enquiries (INSERT only — cannot read others' data)
create policy "Public submit enquiries"
  on public.enquiries
  for insert
  to anon, authenticated
  with check (true);

-- 2. Only verified Admins can VIEW customer enquiries
create policy "Admin read enquiries"
  on public.enquiries
  for select
  to authenticated
  using (public.is_admin());

-- 3. Only verified Admins can UPDATE enquiry status
create policy "Admin update enquiries"
  on public.enquiries
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Only verified Admins can DELETE enquiries
create policy "Admin delete enquiries"
  on public.enquiries
  for delete
  to authenticated
  using (public.is_admin());

-- ==========================================================================
-- VERIFY policies:
--   select policyname, cmd, roles
--   from pg_policies
--   where schemaname = 'public' and tablename = 'enquiries';
-- ==========================================================================
