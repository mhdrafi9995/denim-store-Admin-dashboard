import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { fromDbProduct, PRODUCT_SELECT_COLUMNS, PRODUCTS_TABLE, type DbProductRow } from '@/types/product';
import { ENQUIRIES_TABLE, ENQUIRY_SELECT_COLUMNS, fromDbEnquiry, type DbEnquiryRow } from '@/types/enquiry';
import DashboardClient from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Verify authorized Admin role in public.profiles on the server
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile || String(profile.role).toLowerCase() !== 'admin') {
    const reason = profileError
      ? profileError.message
      : !profile
        ? 'No admin profile found for this user.'
        : `Access denied: role "${profile.role}" cannot access the Admin dashboard.`;
    redirect(`/login?reason=${encodeURIComponent(reason)}`);
  }

  // Fetch real rows from existing public."Table" and public.enquiries (newest first)
  const [{ data: rows, error: fetchError }, enquiriesRes] = await Promise.all([
    supabase
      .from(PRODUCTS_TABLE)
      .select(PRODUCT_SELECT_COLUMNS)
      .order('id', { ascending: false }),
    supabase
      .from(ENQUIRIES_TABLE)
      .select(ENQUIRY_SELECT_COLUMNS)
      .order('created_at', { ascending: false }),
  ]);

  const initialEnquiries = enquiriesRes.error
    ? []
    : ((enquiriesRes.data as DbEnquiryRow[]) || []).map(fromDbEnquiry);

  const initialEnquiryStats = {
    total: enquiriesRes.error ? null : initialEnquiries.length,
    newCount: enquiriesRes.error
      ? null
      : initialEnquiries.filter((e) => e.status === 'New').length,
  };

  const initialProducts = ((rows as DbProductRow[]) || []).map(fromDbProduct);
  const fullName = profile.full_name || user.email?.split('@')[0] || 'Admin';
  const parts = fullName.trim().split(/\s+/);
  const initials =
    parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();

  return (
    <DashboardClient
      initialProducts={initialProducts}
      initialEnquiries={initialEnquiries}
      initialEnquiryStats={initialEnquiryStats}
      initialEnquiriesError={enquiriesRes.error?.message ?? null}
      initialError={fetchError?.message ?? null}
      adminUser={{
        name: fullName,
        email: profile.email || user.email || '',
        role: 'Admin',
        initials,
      }}
    />
  );
}
