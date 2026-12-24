/* ==========================================================================
   Exact Supabase public.enquiries Row & UI Types
   Confirmed columns: id, created_at, status, shop_name, customer_name,
                      mobile, location, category, requirement,
                      product_name, product_code
   ========================================================================== */

export const ENQUIRIES_TABLE = 'enquiries';

export const ENQUIRY_STATUSES = ['New', 'Contacted', 'Converted', 'Cancelled'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_SELECT_COLUMNS =
  'id, shop_name, mobile, location, category, requirement, status, created_at';

export interface DbEnquiryRow {
  id: number | string;
  shop_name: string | null;
  mobile: string | null;
  location: string | null;
  category: string | null;
  requirement: string | null;
  status: string | null;
  created_at: string | null;
}

export interface Enquiry {
  id: number | string;
  shopName: string;
  mobile: string;
  location: string;
  category: string;
  requirement: string;
  status: EnquiryStatus;
  createdAt: string | null;
}

export function normalizeEnquiryStatus(raw: string | null | undefined): EnquiryStatus {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'contacted') return 'Contacted';
  if (val === 'converted') return 'Converted';
  if (val === 'cancelled' || val === 'canceled') return 'Cancelled';
  return 'New';
}

export function fromDbEnquiry(row: DbEnquiryRow): Enquiry {
  return {
    id: row.id,
    shopName: String(row.shop_name ?? '').trim(),
    mobile: String(row.mobile ?? '').trim(),
    location: String(row.location ?? '').trim(),
    category: String(row.category ?? '').trim(),
    requirement: String(row.requirement ?? '').trim(),
    status: normalizeEnquiryStatus(row.status),
    createdAt: row.created_at ?? null,
  };
}

export function formatEnquiryDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
