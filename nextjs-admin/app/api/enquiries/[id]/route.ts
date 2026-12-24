import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import {
  ENQUIRIES_TABLE,
  ENQUIRY_SELECT_COLUMNS,
  ENQUIRY_STATUSES,
  fromDbEnquiry,
  type DbEnquiryRow,
  type EnquiryStatus,
} from '@/types/enquiry';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !String(id).trim()) {
    return NextResponse.json({ error: 'Invalid enquiry ID.' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile || String(profile.role).toLowerCase() !== 'admin') {
    return NextResponse.json({ error: 'Admin privileges required.' }, { status: 403 });
  }

  let body: { status?: unknown };
  try {
    body = (await request.json()) as { status?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const nextStatus = String(body?.status ?? '').trim() as EnquiryStatus;
  if (!ENQUIRY_STATUSES.includes(nextStatus)) {
    return NextResponse.json(
      { error: `Invalid status. Allowed: ${ENQUIRY_STATUSES.join(', ')}.` },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from(ENQUIRIES_TABLE)
    .update({ status: nextStatus })
    .eq('id', id)
    .select(ENQUIRY_SELECT_COLUMNS)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    enquiry: fromDbEnquiry(data as DbEnquiryRow),
  });
}
