import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import {
  ENQUIRIES_TABLE,
  ENQUIRY_SELECT_COLUMNS,
  fromDbEnquiry,
  type DbEnquiryRow,
} from '@/types/enquiry';

export const dynamic = 'force-dynamic';

async function requireServerAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile || String(profile.role).toLowerCase() !== 'admin') {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Admin privileges required.' }, { status: 403 }),
    };
  }

  return { ok: true as const, supabase, userId: user.id };
}

export async function GET() {
  const auth = await requireServerAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from(ENQUIRIES_TABLE)
    .select(ENQUIRY_SELECT_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const enquiries = ((data as DbEnquiryRow[]) || []).map(fromDbEnquiry);
  return NextResponse.json({
    enquiries,
    adminUserId: auth.userId,
    stats: {
      total: enquiries.length,
      newCount: enquiries.filter((e) => e.status === 'New').length,
    },
  });
}
