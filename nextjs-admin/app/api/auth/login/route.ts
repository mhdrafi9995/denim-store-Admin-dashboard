import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function getServerAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Server-only secret key — NEVER prefix with NEXT_PUBLIC_ and NEVER send to browser!
  const secretKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    return null;
  }

  return createSupabaseClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

interface LockoutRpcResult {
  locked: boolean;
  scope?: 'account' | 'ip';
  remaining_seconds?: number;
  failed_attempts?: number;
  attempts_left?: number;
  message?: string;
}

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Please enter your Admin email and password.' },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const adminClient = getServerAdminClient();

  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          'Server lockout protection is not configured yet. Add SUPABASE_SERVICE_ROLE_KEY (server-only, no NEXT_PUBLIC_ prefix) in Vercel Environment Variables and run supabase/login-lockout.sql.',
      },
      { status: 503 }
    );
  }

  // 1. Check lockout BEFORE verifying password (blocks even the correct password during lock!)
  const { data: lockCheckRaw, error: lockCheckErr } = await adminClient.rpc(
    'check_login_lockout',
    { p_email: email, p_ip: ip }
  );

  if (lockCheckErr) {
    return NextResponse.json(
      { error: `Lockout check error: ${lockCheckErr.message}` },
      { status: 500 }
    );
  }

  const lockCheck = lockCheckRaw as LockoutRpcResult | null;
  if (lockCheck?.locked) {
    return NextResponse.json(
      {
        error:
          lockCheck.message ||
          `Account temporarily locked due to too many failed login attempts. Try again in ${lockCheck.remaining_seconds || 900} seconds.`,
        locked: true,
        remainingSeconds: lockCheck.remaining_seconds || 900,
      },
      { status: 429 }
    );
  }

  // 2. Verify credentials via standard Supabase SSR client (sets secure HttpOnly auth cookies)
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data?.user) {
    const { data: failRaw } = await adminClient.rpc('record_failed_login', {
      p_email: email,
      p_ip: ip,
    });
    const failRes = failRaw as LockoutRpcResult | null;

    if (failRes?.locked) {
      return NextResponse.json(
        {
          error:
            failRes.message ||
            `Account temporarily locked due to too many failed login attempts. Try again in ${failRes.remaining_seconds || 900} seconds.`,
          locked: true,
          remainingSeconds: failRes.remaining_seconds || 900,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error:
          failRes?.scope === 'account' && typeof failRes.attempts_left === 'number'
            ? `Invalid email or password. ${failRes.attempts_left} attempt(s) remaining before 15-minute lockout.`
            : error?.message || 'Invalid email or password.',
      },
      { status: 401 }
    );
  }

  // 3. Verify authorized Admin role in public.profiles
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('role, full_name, email')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileErr || !profile || String(profile.role).toLowerCase() !== 'admin') {
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        error: profileErr
          ? profileErr.message
          : !profile
            ? 'No admin profile found for this user. Run supabase/admin-rls.sql.'
            : `Access denied: your role is "${profile.role}". Admin privileges required.`,
      },
      { status: 403 }
    );
  }

  // 4. Successful Admin login -> reset failed attempts counter
  await adminClient.rpc('reset_login_attempts', {
    p_user_id: data.user.id,
    p_ip: ip,
  });

  return NextResponse.json({
    ok: true,
    user: {
      id: data.user.id,
      email: profile.email || data.user.email || email,
      name: profile.full_name || email.split('@')[0],
      role: 'Admin',
    },
  });
}
