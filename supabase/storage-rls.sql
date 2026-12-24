-- ==========================================================================
-- Denim Store Kochi — Secure Storage RLS Policies for "PRODUCT PHOTOS"
--
-- IMPORTANT:
--   * Does NOT create a new bucket (uses your existing "PRODUCT PHOTOS" bucket).
--   * Does NOT create a new product table or modify existing product data.
--   * Public visitors can VIEW images (for storefront & dashboard display).
--   * ONLY verified Admins (public.is_admin()) can UPLOAD, UPDATE, or DELETE.
--
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- Ensure existing bucket is marked public so getPublicUrl() works for visitors
update storage.buckets
set public = true
where id = 'PRODUCT PHOTOS';

-- Remove older policies with matching names so this script is safe to re-run
drop policy if exists "Public view product images" on storage.objects;
drop policy if exists "Admin upload product images" on storage.objects;
drop policy if exists "Admin update product images" on storage.objects;
drop policy if exists "Admin delete product images" on storage.objects;

-- 1. Public READ (anyone visiting the store website or dashboard can view images)
create policy "Public view product images"
  on storage.objects
  for select
  using (bucket_id = 'PRODUCT PHOTOS');

-- 2. Admin-only UPLOAD
create policy "Admin upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'PRODUCT PHOTOS'
    and public.is_admin()
  );

-- 3. Admin-only UPDATE (replace/overwrite)
create policy "Admin update product images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'PRODUCT PHOTOS'
    and public.is_admin()
  )
  with check (
    bucket_id = 'PRODUCT PHOTOS'
    and public.is_admin()
  );

-- 4. Admin-only DELETE (cleanup old images on replace or product delete)
create policy "Admin delete product images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'PRODUCT PHOTOS'
    and public.is_admin()
  );

-- ==========================================================================
-- VERIFY policies:
--   select policyname, cmd, roles
--   from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like '%product images%';
-- ==========================================================================
