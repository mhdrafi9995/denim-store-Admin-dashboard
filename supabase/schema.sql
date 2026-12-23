-- ==========================================================================
-- Denim Store Kochi — Wholesale Admin Dashboard
-- Supabase Schema + Storage + Role-Based Security (RLS)
-- Safe to run multiple times (uses IF NOT EXISTS; never deletes data).
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- Enable UUID helper
create extension if not exists pgcrypto;

-- ---------- 1. User Profiles & Role Access (admin | staff | warehouse) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default 'Team Member',
  email text unique,
  role text not null default 'staff' check (role in ('admin', 'staff', 'warehouse')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatically create a profile row when a new Auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'role', 'staff')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper function to read current user's role safely
create or replace function public.current_user_role()
returns text
language sql
stable
security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- ---------- 2. Master Sizes & Colors ----------
create table if not exists public.sizes (
  id bigserial primary key,
  label text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.colors (
  id bigserial primary key,
  name text not null unique,
  hex_code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- 3. Products Table ----------
create table if not exists public.products (
  id bigserial primary key,
  name text not null,
  brand text not null default 'Cross Country',
  fit text not null default 'Straight Fit',
  fabric text not null default 'Non Lycra',
  size_ratio text not null default '28-36',
  moq text not null default '5 Pcs',
  code text not null unique,
  colors jsonb not null default '["#1B3A66"]'::jsonb,
  stock integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 300 check (low_stock_threshold >= 0),
  rating numeric(2,1) not null default 5.0 check (rating >= 0 and rating <= 5),
  status text not null default 'Active' check (status in ('Active', 'Low Stock', 'Draft')),
  image_url text not null default 'assets/images/product-straight-fit.png',
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 4. Size & Color Variant Stock ----------
create table if not exists public.product_variants (
  id bigserial primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  size_label text not null,
  color_name text not null,
  color_hex text not null default '#1B3A66',
  stock integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 50 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now(),
  unique (product_id, size_label, color_name)
);

-- ---------- 5. Stock Movements Audit Log ----------
create table if not exists public.stock_movements (
  id bigserial primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  previous_stock integer not null,
  change_qty integer not null,
  new_stock integer not null,
  reason text not null default 'Manual stock update',
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- 6. Wholesale Orders ----------
create table if not exists public.wholesale_orders (
  id bigserial primary key,
  order_number text not null unique,
  buyer_name text not null,
  shop_name text,
  phone text,
  total_pieces integer not null default 0 check (total_pieces >= 0),
  total_amount numeric(12,2) not null default 0,
  status text not null default 'Pending'
    check (status in ('Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled')),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wholesale_order_items (
  id bigserial primary key,
  order_id bigint not null references public.wholesale_orders (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  product_code text,
  product_name text not null,
  size_ratio text,
  color_hex text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null default 0
);

-- Auto-update updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated_at on public.wholesale_orders;
create trigger trg_orders_updated_at
  before update on public.wholesale_orders
  for each row execute function public.set_updated_at();

-- ---------- 7. Low Stock Alerts View ----------
create or replace view public.low_stock_alerts as
select
  id,
  name,
  code,
  brand,
  stock,
  low_stock_threshold,
  status,
  image_url,
  updated_at
from public.products
where stock <= low_stock_threshold
order by stock asc;

-- ---------- 8. Enable Row Level Security (RLS) ----------
alter table public.profiles enable row level security;
alter table public.sizes enable row level security;
alter table public.colors enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.stock_movements enable row level security;
alter table public.wholesale_orders enable row level security;
alter table public.wholesale_order_items enable row level security;

-- Profiles policies
drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all" on public.profiles
  for select using (auth.uid() = id or public.current_user_role() = 'admin');

drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles" on public.profiles
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Products policies
-- NOTE: Authenticated team members (admin/staff/warehouse) can read products.
-- Only Admin can insert/delete; Admin & Warehouse can update stock/details.
drop policy if exists "Authenticated read products" on public.products;
create policy "Authenticated read products" on public.products
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin insert products" on public.products;
create policy "Admin insert products" on public.products
  for insert with check (public.current_user_role() = 'admin');

drop policy if exists "Admin and warehouse update products" on public.products;
create policy "Admin and warehouse update products" on public.products
  for update using (public.current_user_role() in ('admin', 'warehouse'))
  with check (public.current_user_role() in ('admin', 'warehouse'));

drop policy if exists "Admin delete products" on public.products;
create policy "Admin delete products" on public.products
  for delete using (public.current_user_role() = 'admin');

-- Sizes & Colors policies
drop policy if exists "Authenticated read sizes" on public.sizes;
create policy "Authenticated read sizes" on public.sizes
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin manage sizes" on public.sizes;
create policy "Admin manage sizes" on public.sizes
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated read colors" on public.colors;
create policy "Authenticated read colors" on public.colors
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin manage colors" on public.colors;
create policy "Admin manage colors" on public.colors
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Product variants policies
drop policy if exists "Authenticated read variants" on public.product_variants;
create policy "Authenticated read variants" on public.product_variants
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin and warehouse manage variants" on public.product_variants;
create policy "Admin and warehouse manage variants" on public.product_variants
  for all using (public.current_user_role() in ('admin', 'warehouse'))
  with check (public.current_user_role() in ('admin', 'warehouse'));

-- Stock movements policies
drop policy if exists "Authenticated read stock movements" on public.stock_movements;
create policy "Authenticated read stock movements" on public.stock_movements
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin and warehouse insert stock movements" on public.stock_movements;
create policy "Admin and warehouse insert stock movements" on public.stock_movements
  for insert with check (public.current_user_role() in ('admin', 'warehouse'));

-- Wholesale orders policies
drop policy if exists "Authenticated read orders" on public.wholesale_orders;
create policy "Authenticated read orders" on public.wholesale_orders
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin and staff create orders" on public.wholesale_orders;
create policy "Admin and staff create orders" on public.wholesale_orders
  for insert with check (public.current_user_role() in ('admin', 'staff'));

drop policy if exists "Team update orders" on public.wholesale_orders;
create policy "Team update orders" on public.wholesale_orders
  for update using (public.current_user_role() in ('admin', 'staff', 'warehouse'))
  with check (public.current_user_role() in ('admin', 'staff', 'warehouse'));

drop policy if exists "Admin delete orders" on public.wholesale_orders;
create policy "Admin delete orders" on public.wholesale_orders
  for delete using (public.current_user_role() = 'admin');

drop policy if exists "Authenticated read order items" on public.wholesale_order_items;
create policy "Authenticated read order items" on public.wholesale_order_items
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admin and staff manage order items" on public.wholesale_order_items;
create policy "Admin and staff manage order items" on public.wholesale_order_items
  for all using (public.current_user_role() in ('admin', 'staff'))
  with check (public.current_user_role() in ('admin', 'staff'));

-- ---------- 9. Storage Bucket for Product Images ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public view product images" on storage.objects;
create policy "Public view product images" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "Admin upload product images" on storage.objects;
create policy "Admin upload product images" on storage.objects
  for insert with check (
    bucket_id = 'product-images'
    and public.current_user_role() = 'admin'
  );

drop policy if exists "Admin update product images" on storage.objects;
create policy "Admin update product images" on storage.objects
  for update using (
    bucket_id = 'product-images'
    and public.current_user_role() = 'admin'
  );

drop policy if exists "Admin delete product images" on storage.objects;
create policy "Admin delete product images" on storage.objects
  for delete using (
    bucket_id = 'product-images'
    and public.current_user_role() = 'admin'
  );

-- ==========================================================================
-- AFTER CREATING YOUR FIRST USER in Authentication -> Users:
-- Run this one-time query (replace with your real email) to make them Admin:
--
--   update public.profiles
--   set role = 'admin', full_name = 'MR Rafi'
--   where email = 'admin@denimstorekochi.com';
-- ==========================================================================
