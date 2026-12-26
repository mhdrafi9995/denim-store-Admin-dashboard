-- ==========================================================================
-- Denim Store Kochi — 3 Failed Login Attempts + 15-Minute Lockout
-- 100% SUPABASE FREE PLAN COMPATIBLE (No Teams/Enterprise Hook required!)
--
-- HOW IT WORKS:
--   * Used strictly by the server-side Next.js route: POST /api/auth/login
--   * ZERO passwords, hashes, or emails stored in tracking tables.
--   * Atomic row-level locking (SELECT ... FOR UPDATE) prevents parallel
--     requests from bypassing the 3-attempt limit.
--   * Blocks EVEN the correct password while locked_until > now().
--   * Resets failed_attempts to 0 on successful login.
--   * Unknown emails use IP-based rate limiting (public.login_ip_attempts)
--     instead of creating user lockout rows.
--   * Strict RLS + REVOKE ALL from public/anon/authenticated.
--   * Only server-side service_role can call these 3 RPC functions.
--
-- Run in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==========================================================================

-- 1. Existing-user failed login tracker (NO passwords, NO hashes, NO emails)
create table if not exists public.login_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_failed_at timestamptz,
  last_success_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_attempts enable row level security;
revoke all on table public.login_attempts from public;
revoke all on table public.login_attempts from anon;
revoke all on table public.login_attempts from authenticated;

-- 2. IP-based rate limit tracker (for unknown emails — no user enumeration)
create table if not exists public.login_ip_attempts (
  ip_key text primary key,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_failed_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_ip_attempts enable row level security;
revoke all on table public.login_ip_attempts from public;
revoke all on table public.login_ip_attempts from anon;
revoke all on table public.login_ip_attempts from authenticated;

-- 3. RPC: Check if existing user OR client IP is currently locked
--    Called BEFORE signInWithPassword so even the correct password is blocked!
create or replace function public.check_login_lockout(
  p_email text,
  p_ip text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_now timestamptz := now();
  v_user_id uuid;
  v_ip text := coalesce(nullif(trim(p_ip), ''), 'unknown');
  v_locked_until timestamptz;
  v_remaining_sec integer;
begin
  -- Check existing user lock first (by auth.users.email)
  select u.id into v_user_id
  from auth.users u
  where lower(u.email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  if v_user_id is not null then
    select la.locked_until into v_locked_until
    from public.login_attempts la
    where la.user_id = v_user_id;

    if v_locked_until is not null and v_locked_until > v_now then
      v_remaining_sec := greatest(1, ceil(extract(epoch from (v_locked_until - v_now)))::integer);
      return jsonb_build_object(
        'locked', true,
        'scope', 'account',
        'remaining_seconds', v_remaining_sec,
        'message', format(
          'Account temporarily locked due to too many failed login attempts. Try again in %s seconds.',
          v_remaining_sec
        )
      );
    end if;
  end if;

  -- Check IP rate limit (protects against unknown-email brute force)
  select ia.locked_until into v_locked_until
  from public.login_ip_attempts ia
  where ia.ip_key = v_ip;

  if v_locked_until is not null and v_locked_until > v_now then
    v_remaining_sec := greatest(1, ceil(extract(epoch from (v_locked_until - v_now)))::integer);
    return jsonb_build_object(
      'locked', true,
      'scope', 'ip',
      'remaining_seconds', v_remaining_sec,
      'message', format(
        'Too many failed login attempts from this network. Try again in %s seconds.',
        v_remaining_sec
      )
    );
  end if;

  return jsonb_build_object('locked', false, 'remaining_seconds', 0);
end;
$$;

-- 4. RPC: Atomically record a failed login attempt
--    * Existing user: 3 consecutive failures -> 15-minute account lock
--    * Unknown email: 5 consecutive failures -> 15-minute IP rate limit
create or replace function public.record_failed_login(
  p_email text,
  p_ip text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_max_account constant integer := 3;
  v_max_ip constant integer := 5;
  v_lock_duration constant interval := interval '15 minutes';
  v_now timestamptz := now();
  v_ip text := coalesce(nullif(trim(p_ip), ''), 'unknown');
  v_user_id uuid;
  v_acc_row public.login_attempts%rowtype;
  v_ip_row public.login_ip_attempts%rowtype;
  v_next integer;
  v_remaining_sec integer;
begin
  select u.id into v_user_id
  from auth.users u
  where lower(u.email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  -- Case A: Existing user -> track atomically per user_id
  if v_user_id is not null then
    insert into public.login_attempts (user_id, failed_attempts, updated_at)
    values (v_user_id, 0, v_now)
    on conflict (user_id) do nothing;

    select * into v_acc_row
    from public.login_attempts
    where user_id = v_user_id
    for update;

    if v_acc_row.locked_until is not null and v_acc_row.locked_until > v_now then
      v_remaining_sec := greatest(1, ceil(extract(epoch from (v_acc_row.locked_until - v_now)))::integer);
      return jsonb_build_object(
        'locked', true,
        'scope', 'account',
        'failed_attempts', v_acc_row.failed_attempts,
        'remaining_seconds', v_remaining_sec,
        'message', format(
          'Account temporarily locked due to too many failed login attempts. Try again in %s seconds.',
          v_remaining_sec
        )
      );
    end if;

    if v_acc_row.locked_until is not null and v_acc_row.locked_until <= v_now then
      v_acc_row.failed_attempts := 0;
    end if;

    v_next := v_acc_row.failed_attempts + 1;

    if v_next >= v_max_account then
      update public.login_attempts
      set
        failed_attempts = v_max_account,
        locked_until = v_now + v_lock_duration,
        last_failed_at = v_now,
        updated_at = v_now
      where user_id = v_user_id;

      return jsonb_build_object(
        'locked', true,
        'scope', 'account',
        'failed_attempts', v_max_account,
        'remaining_seconds', extract(epoch from v_lock_duration)::integer,
        'message', format(
          'Account temporarily locked due to too many failed login attempts. Try again in %s seconds.',
          extract(epoch from v_lock_duration)::integer
        )
      );
    end if;

    update public.login_attempts
    set
      failed_attempts = v_next,
      locked_until = null,
      last_failed_at = v_now,
      updated_at = v_now
    where user_id = v_user_id;

    return jsonb_build_object(
      'locked', false,
      'scope', 'account',
      'failed_attempts', v_next,
      'attempts_left', greatest(0, v_max_account - v_next),
      'remaining_seconds', 0
    );
  end if;

  -- Case B: Unknown email -> IP-based rate limiting only (never creates user lockout rows)
  insert into public.login_ip_attempts (ip_key, failed_attempts, updated_at)
  values (v_ip, 0, v_now)
  on conflict (ip_key) do nothing;

  select * into v_ip_row
  from public.login_ip_attempts
  where ip_key = v_ip
  for update;

  if v_ip_row.locked_until is not null and v_ip_row.locked_until <= v_now then
    v_ip_row.failed_attempts := 0;
  end if;

  v_next := v_ip_row.failed_attempts + 1;

  if v_next >= v_max_ip then
    update public.login_ip_attempts
    set
      failed_attempts = v_max_ip,
      locked_until = v_now + v_lock_duration,
      last_failed_at = v_now,
      updated_at = v_now
    where ip_key = v_ip;

    return jsonb_build_object(
      'locked', true,
      'scope', 'ip',
      'failed_attempts', v_max_ip,
      'remaining_seconds', extract(epoch from v_lock_duration)::integer,
      'message', format(
        'Too many failed login attempts from this network. Try again in %s seconds.',
        extract(epoch from v_lock_duration)::integer
      )
    );
  end if;

  update public.login_ip_attempts
  set
    failed_attempts = v_next,
    locked_until = null,
    last_failed_at = v_now,
    updated_at = v_now
  where ip_key = v_ip;

  return jsonb_build_object(
    'locked', false,
    'scope', 'ip',
    'failed_attempts', v_next,
    'remaining_seconds', 0
  );
end;
$$;

-- 5. RPC: Reset failed counter after successful login
create or replace function public.reset_login_attempts(
  p_user_id uuid,
  p_ip text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  if p_user_id is not null then
    insert into public.login_attempts (user_id, failed_attempts, locked_until, last_success_at, updated_at)
    values (p_user_id, 0, null, v_now, v_now)
    on conflict (user_id) do update set
      failed_attempts = 0,
      locked_until = null,
      last_success_at = v_now,
      updated_at = v_now;
  end if;

  if p_ip is not null and trim(p_ip) <> '' then
    delete from public.login_ip_attempts where ip_key = trim(p_ip);
  end if;
end;
$$;

-- 6. Strict permissions: ONLY server-side service_role can execute!
revoke execute on function public.check_login_lockout(text, text) from public, anon, authenticated;
revoke execute on function public.record_failed_login(text, text) from public, anon, authenticated;
revoke execute on function public.reset_login_attempts(uuid, text) from public, anon, authenticated;

grant execute on function public.check_login_lockout(text, text) to service_role;
grant execute on function public.record_failed_login(text, text) to service_role;
grant execute on function public.reset_login_attempts(uuid, text) to service_role;

-- ==========================================================================
-- 7. SAFE ROLLBACK TEST (run separately in SQL Editor — leaves ZERO test data!)
--
-- begin;
--   select public.record_failed_login('rc1rafi@gmail.com', '127.0.0.1') as fail_1;
--   select public.record_failed_login('rc1rafi@gmail.com', '127.0.0.1') as fail_2;
--   select public.record_failed_login('rc1rafi@gmail.com', '127.0.0.1') as fail_3_locks_900s;
--   select public.check_login_lockout('rc1rafi@gmail.com', '127.0.0.1') as locked_check;
--   select public.record_failed_login('unknown-user@example.com', '203.0.113.9') as unknown_ip_only;
--   select public.reset_login_attempts('d27b24a4-9e40-4c88-86bf-6f4fd346ad61', '127.0.0.1');
--   select public.check_login_lockout('rc1rafi@gmail.com', '127.0.0.1') as after_reset;
-- rollback;
-- ==========================================================================
