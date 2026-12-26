-- ==========================================================================
-- Denim Store Kochi — Duplicate Customer Prevention System
--
-- IMPORTANT:
--   * Reuses your existing Supabase project & public.enquiries table.
--   * Does NOT delete existing enquiry records or create duplicate tables.
--   * Does NOT touch public."Table", public.profiles, or Storage buckets.
--   * Atomic database-level uniqueness: repeat enquiries from the same
--     normalized mobile number NEVER create duplicate customer rows.
--   * Privacy: ONLY verified Admins (public.is_admin()) can read customers.
--
-- REVIEW BEFORE RUNNING in:
--   Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- 1. Helper: Consistent mobile normalization (+91, 91, 0, spaces, dashes)
--    Returns NULL if fewer than 7 digits (never guesses or merges missing numbers).
create or replace function public.normalize_mobile(raw text)
returns text
language plpgsql
immutable
as $$
declare
  digits text;
begin
  if raw is null then
    return null;
  end if;

  digits := regexp_replace(raw, '\D', '', 'g');

  if length(digits) < 7 then
    return null;
  end if;

  if length(digits) = 12 and left(digits, 2) = '91' then
    digits := right(digits, 10);
  elsif length(digits) = 11 and left(digits, 1) = '0' then
    digits := right(digits, 10);
  elsif length(digits) > 10 then
    digits := right(digits, 10);
  end if;

  return digits;
end;
$$;

-- 2. Unique Customers table (1 row per normalized mobile number)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  mobile_key text not null unique,
  mobile text not null,
  shop_name text,
  customer_name text,
  location text,
  total_enquiries integer not null default 1 check (total_enquiries >= 1),
  first_enquiry_at timestamptz not null default now(),
  last_enquiry_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customers_last_enquiry_idx
  on public.customers (last_enquiry_at desc);

create index if not exists customers_repeat_idx
  on public.customers (total_enquiries)
  where total_enquiries > 1;

-- 3. Link enquiry history/activity rows in existing public.enquiries to customer_id
alter table public.enquiries
  add column if not exists customer_id uuid references public.customers(id) on delete set null;

create index if not exists enquiries_customer_id_idx
  on public.enquiries (customer_id);

-- 4. Atomic BEFORE INSERT trigger on public.enquiries
--    * Uses INSERT ... ON CONFLICT (mobile_key) DO UPDATE for race-safe atomicity.
--    * First enquiry creates 1 customer row (total_enquiries = 1).
--    * Repeat enquiry updates existing customer (total_enquiries + 1, last_enquiry_at).
--    * Assigns new.customer_id so every enquiry history row links to the same customer.
--    * SECURITY DEFINER lets anon submit enquiries without reading public.customers.
create or replace function public.upsert_customer_before_enquiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_ts timestamptz;
  v_customer_id uuid;
begin
  v_key := public.normalize_mobile(new.mobile);

  -- Never guess or merge customers when mobile number is missing/invalid
  if v_key is null then
    return new;
  end if;

  v_ts := coalesce(new.created_at, now());

  insert into public.customers (
    mobile_key,
    mobile,
    shop_name,
    customer_name,
    location,
    total_enquiries,
    first_enquiry_at,
    last_enquiry_at,
    created_at,
    updated_at
  )
  values (
    v_key,
    trim(new.mobile),
    nullif(trim(coalesce(new.shop_name, '')), ''),
    nullif(trim(coalesce(new.customer_name, '')), ''),
    nullif(trim(coalesce(new.location, '')), ''),
    1,
    v_ts,
    v_ts,
    now(),
    now()
  )
  on conflict (mobile_key) do update set
    mobile = excluded.mobile,
    shop_name = coalesce(excluded.shop_name, public.customers.shop_name),
    customer_name = coalesce(excluded.customer_name, public.customers.customer_name),
    location = coalesce(excluded.location, public.customers.location),
    total_enquiries = public.customers.total_enquiries + 1,
    first_enquiry_at = least(public.customers.first_enquiry_at, excluded.first_enquiry_at),
    last_enquiry_at = greatest(public.customers.last_enquiry_at, excluded.last_enquiry_at),
    updated_at = now()
  returning id into v_customer_id;

  new.customer_id := v_customer_id;
  return new;
end;
$$;

drop trigger if exists trg_sync_customer_from_enquiry on public.enquiries;
drop trigger if exists trg_upsert_customer_before_enquiry on public.enquiries;

create trigger trg_upsert_customer_before_enquiry
  before insert on public.enquiries
  for each row
  execute function public.upsert_customer_before_enquiry();

-- 5. Safe Double-Click-Resistant RPC for the Public Website (optional recommended path)
--    Ignores accidental duplicate submission from same mobile + category + requirement
--    within 10 seconds, while still returning success safely.
create or replace function public.submit_enquiry_safe(
  p_shop_name text,
  p_customer_name text default null,
  p_mobile text default null,
  p_location text default null,
  p_category text default null,
  p_requirement text default null,
  p_product_name text default null,
  p_product_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_existing_id text;
  v_enquiry_id text;
  v_customer_id uuid;
begin
  v_key := public.normalize_mobile(p_mobile);

  if v_key is not null then
    select e.id::text, e.customer_id
      into v_existing_id, v_customer_id
    from public.enquiries e
    where public.normalize_mobile(e.mobile) = v_key
      and coalesce(trim(lower(e.category)), '') = coalesce(trim(lower(p_category)), '')
      and coalesce(trim(lower(e.requirement)), '') = coalesce(trim(lower(p_requirement)), '')
      and e.created_at >= now() - interval '10 seconds'
    order by e.created_at desc
    limit 1;

    if v_existing_id is not null then
      return jsonb_build_object(
        'ok', true,
        'duplicate_ignored', true,
        'enquiry_id', v_existing_id,
        'customer_id', v_customer_id
      );
    end if;
  end if;

  insert into public.enquiries (
    shop_name,
    customer_name,
    mobile,
    location,
    category,
    requirement,
    product_name,
    product_code,
    status
  )
  values (
    trim(coalesce(p_shop_name, '')),
    nullif(trim(coalesce(p_customer_name, '')), ''),
    trim(coalesce(p_mobile, '')),
    nullif(trim(coalesce(p_location, '')), ''),
    nullif(trim(coalesce(p_category, '')), ''),
    nullif(trim(coalesce(p_requirement, '')), ''),
    nullif(trim(coalesce(p_product_name, '')), ''),
    nullif(trim(coalesce(p_product_code, '')), ''),
    'New'
  )
  returning id::text, customer_id into v_enquiry_id, v_customer_id;

  return jsonb_build_object(
    'ok', true,
    'duplicate_ignored', false,
    'enquiry_id', v_enquiry_id,
    'customer_id', v_customer_id
  );
end;
$$;

grant execute on function public.submit_enquiry_safe(text, text, text, text, text, text, text, text)
  to anon, authenticated;

-- 6. Safe one-time Backfill from existing public.enquiries (preserves ALL history rows)
insert into public.customers (
  mobile_key,
  mobile,
  shop_name,
  customer_name,
  location,
  total_enquiries,
  first_enquiry_at,
  last_enquiry_at,
  created_at,
  updated_at
)
select
  public.normalize_mobile(e.mobile) as mobile_key,
  (array_agg(trim(e.mobile) order by e.created_at desc nulls last))[1] as mobile,
  (array_agg(nullif(trim(coalesce(e.shop_name, '')), '') order by e.created_at desc nulls last)
    filter (where nullif(trim(coalesce(e.shop_name, '')), '') is not null))[1] as shop_name,
  (array_agg(nullif(trim(coalesce(e.customer_name, '')), '') order by e.created_at desc nulls last)
    filter (where nullif(trim(coalesce(e.customer_name, '')), '') is not null))[1] as customer_name,
  (array_agg(nullif(trim(coalesce(e.location, '')), '') order by e.created_at desc nulls last)
    filter (where nullif(trim(coalesce(e.location, '')), '') is not null))[1] as location,
  count(*)::integer as total_enquiries,
  min(coalesce(e.created_at, now())) as first_enquiry_at,
  max(coalesce(e.created_at, now())) as last_enquiry_at,
  now(),
  now()
from public.enquiries e
where public.normalize_mobile(e.mobile) is not null
group by public.normalize_mobile(e.mobile)
on conflict (mobile_key) do update set
  mobile = excluded.mobile,
  shop_name = coalesce(excluded.shop_name, public.customers.shop_name),
  customer_name = coalesce(excluded.customer_name, public.customers.customer_name),
  location = coalesce(excluded.location, public.customers.location),
  total_enquiries = excluded.total_enquiries,
  first_enquiry_at = excluded.first_enquiry_at,
  last_enquiry_at = excluded.last_enquiry_at,
  updated_at = now();

-- Backfill customer_id on existing enquiry rows
update public.enquiries e
set customer_id = c.id
from public.customers c
where e.customer_id is null
  and public.normalize_mobile(e.mobile) = c.mobile_key;

-- 7. Strict Row Level Security on public.customers (Admin ONLY)
alter table public.customers enable row level security;

revoke all on table public.customers from anon;
revoke all on table public.customers from authenticated;
grant select, update, delete on table public.customers to authenticated;

drop policy if exists "Admin read customers" on public.customers;
drop policy if exists "Admin update customers" on public.customers;
drop policy if exists "Admin delete customers" on public.customers;

create policy "Admin read customers"
  on public.customers
  for select
  to authenticated
  using (public.is_admin());

create policy "Admin update customers"
  on public.customers
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admin delete customers"
  on public.customers
  for delete
  to authenticated
  using (public.is_admin());

-- ==========================================================================
-- 8. SAFE VERIFICATION TEST (rolls back automatically — ZERO test data kept!)
--    Run this separately in SQL Editor AFTER running the migration above:
--
-- begin;
--   select count(*) as unique_before from public.customers;
--   select count(*) as activities_before from public.enquiries;
--
--   -- Same mobile in 3 different formats -> 1 UNIQUE customer (total_enquiries = 3)
--   insert into public.enquiries (shop_name, customer_name, mobile, location, category, requirement, status)
--   values
--     ('Test Shop A', 'User A', '9876543210', 'Kochi', 'Wholesale', '5 Sets', 'New'),
--     ('Test Shop A', 'User A', '+91 98765 43210', 'Kochi', 'Wholesale', '10 Sets', 'New'),
--     ('Test Shop A', 'User A', '098765-43210', 'Kochi', 'Wholesale', '2 Sets', 'New');
--
--   -- New mobile -> +1 UNIQUE customer (total +2 unique, NOT +4)
--   insert into public.enquiries (shop_name, customer_name, mobile, location, category, requirement, status)
--   values
--     ('Test Shop B', 'User B', '9123456789', 'Calicut', 'Wholesale', '3 Sets', 'New');
--
--   select
--     count(*) as unique_after,
--     count(*) filter (where total_enquiries > 1) as repeat_customers,
--     max(last_enquiry_at) as last_enquiry_date
--   from public.customers;
--
--   select count(*) as activities_after from public.enquiries;
--
--   select mobile_key, total_enquiries, first_enquiry_at, last_enquiry_at
--   from public.customers
--   where mobile_key in ('9876543210', '9123456789');
--
--   -- All 3 rows for 9876543210 must share the exact same customer_id
--   select id, mobile, customer_id, requirement from public.enquiries
--   where public.normalize_mobile(mobile) = '9876543210';
-- rollback;
-- ==========================================================================
