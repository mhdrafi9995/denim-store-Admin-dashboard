/* ==========================================================================
   Denim Store Kochi — Supabase Data & Storage Service (public."Table")
   EXACT existing columns:
     id (bigint), Brand (text), Fit (text), Fabric (text),
     Size Ratio (text), MOQ (text), Code (text), Colors (text),
     Stock (smallint / int2), image_url (text), image_path (text)
   Storage bucket: PRODUCT PHOTOS (already created, Public)
   Note: No Status or Rating column exists in public."Table".
         Display status is derived purely from Stock on the client.
   ========================================================================== */

window.SupabaseService = (() => {
  const bridge = window.SupabaseBridge;
  const TABLE_NAME = bridge?.config?.productsTable || 'Table';
  const STORAGE_BUCKET = bridge?.config?.bucket || 'PRODUCT PHOTOS';
  const INT2_MAX = 32767;
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

  const SELECT_COLUMNS =
    'id, "Brand", "Fit", "Fabric", "Size Ratio", "MOQ", "Code", "Colors", "Stock", "image_url", "image_path"';

  const DEFAULT_SWATCH_PALETTE = [
    '#1E3A5F',
    '#4A6B91',
    '#9CA3AF',
    '#CBB692',
    '#0F172A',
  ];

  const COLOR_NAME_TO_HEX = {
    'dark blue': '#1E3A5F',
    navy: '#1B3A66',
    blue: '#4A6B91',
    'slate blue': '#4A6B91',
    grey: '#9CA3AF',
    gray: '#9CA3AF',
    beige: '#CBB692',
    khaki: '#CBB692',
    black: '#0F172A',
    olive: '#6B7254',
    white: '#E5E7EB',
  };

  const HEX_TO_COLOR_NAME = {
    '#1E3A5F': 'Dark Blue',
    '#1B3A66': 'Dark Blue',
    '#4A6B91': 'Blue',
    '#2563EB': 'Blue',
    '#9CA3AF': 'Grey',
    '#94A3B8': 'Grey',
    '#CBB692': 'Beige',
    '#D3BE9B': 'Beige',
    '#0F172A': 'Black',
    '#000000': 'Black',
  };

  function getClient() {
    if (!bridge || !bridge.client) {
      throw new Error('Supabase client is not configured.');
    }
    return bridge.client;
  }

  function pickThumbnail(brand, fit) {
    const f = String(fit || '').toLowerCase();
    const b = String(brand || '').toLowerCase();
    if (b.includes('kids') || b.includes('junior')) return 'assets/images/product-kids-set.png';
    if (f.includes('wide')) return 'assets/images/product-wide-leg.png';
    if (f.includes('cargo')) return 'assets/images/product-cargo.png';
    if (f.includes('boot')) return 'assets/images/product-boot-cut.png';
    if (b.includes('morgan')) return 'assets/images/product-cargo.png';
    return 'assets/images/product-straight-fit.png';
  }

  function tokenToHex(token) {
    const t = String(token || '').trim();
    if (!t) return null;
    if (/^#[0-9a-f]{3,8}$/i.test(t)) return t.toUpperCase();
    return COLOR_NAME_TO_HEX[t.toLowerCase()] || null;
  }

  function parseColorsToHex(raw) {
    if (Array.isArray(raw)) {
      return raw.map(tokenToHex).filter(Boolean);
    }

    const text = String(raw || '').trim();
    if (!text) return [];

    const countMatch = text.match(/^(\d+)\s*colou?rs?$/i);
    if (countMatch) {
      const count = Math.max(0, Math.min(5, Number(countMatch[1]) || 0));
      return DEFAULT_SWATCH_PALETTE.slice(0, count);
    }

    if (text.startsWith('[')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          return parsed.map(tokenToHex).filter(Boolean);
        }
      } catch {
        // fall through
      }
    }

    return text
      .split(/[,/|;]+/)
      .map((s) => tokenToHex(s))
      .filter(Boolean);
  }

  function hexListToDbText(colors) {
    if (!Array.isArray(colors) || !colors.length) return '';
    return colors
      .map((c) => {
        const str = String(c || '').trim();
        return HEX_TO_COLOR_NAME[str.toUpperCase()] || str;
      })
      .filter(Boolean)
      .join(', ');
  }

  function colorHexToLabel(hex) {
    return HEX_TO_COLOR_NAME[String(hex || '').toUpperCase()] || 'Other';
  }

  function parseStockInt2(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return null;
    const rounded = Math.round(num);
    if (rounded < 0 || rounded > INT2_MAX) return null;
    return rounded;
  }

  function deriveStatusFromStock(stock, threshold) {
    if (stock <= 0) return 'Out of Stock';
    if (stock <= threshold) return 'Low Stock';
    return 'Active';
  }

  /* ---------- Image Validation & Unique Storage Path ---------- */
  function validateImageFile(file) {
    if (!file) return { ok: false, message: 'No image file selected.' };
    const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const mime = String(file.type || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext) || (mime && !ALLOWED_MIME_TYPES.has(mime))) {
      return {
        ok: false,
        message: 'Invalid image format. Please upload JPG, JPEG, PNG, or WEBP only.',
      };
    }

    if (file.size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        message: 'Image is too large. Maximum allowed size is 5 MB.',
      };
    }

    return { ok: true, ext: ext === 'jpeg' ? 'jpg' : ext };
  }

  function generateUniqueImagePath(code, ext) {
    const safeCode = String(code || 'product')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') || 'product';
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    return `products/${safeCode}-${Date.now()}-${randomPart}.${ext}`;
  }

  async function uploadProductImage(file, code, onProgress) {
    const validation = validateImageFile(file);
    if (!validation.ok) {
      throw new Error(validation.message);
    }

    await requireAdminClient();
    const sb = getClient();
    const filePath = generateUniqueImagePath(code, validation.ext);
    const contentType = file.type === 'image/jpg' ? 'image/jpeg' : file.type || `image/${validation.ext}`;

    if (typeof onProgress === 'function') onProgress(25, 'Validating image...');
    if (typeof onProgress === 'function') onProgress(55, 'Uploading image to Storage...');

    const { error: uploadError } = await sb.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType,
      });

    if (uploadError) {
      console.error('[Supabase Storage] Upload failed:', {
        bucket: STORAGE_BUCKET,
        filePath,
        status: uploadError.status,
        statusCode: uploadError.statusCode,
        error: uploadError.error,
        message: uploadError.message,
      });
      throw uploadError;
    }

    const { data: urlData } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    const publicUrl = urlData?.publicUrl || '';
    if (!publicUrl) {
      throw new Error('Image uploaded, but failed to resolve public URL.');
    }

    if (typeof onProgress === 'function') onProgress(80, 'Saving product details...');
    return { url: publicUrl, path: filePath };
  }

  async function deleteProductImage(imagePath) {
    const cleanPath = String(imagePath || '').trim();
    if (!cleanPath) return false;
    try {
      const sb = getClient();
      const { error } = await sb.storage.from(STORAGE_BUCKET).remove([cleanPath]);
      if (error) {
        console.warn('[Supabase Storage] Old image cleanup warning:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('[Supabase Storage] Old image cleanup error:', err?.message || err);
      return false;
    }
  }

  /* Map exact Supabase public."Table" row -> UI product object */
  function fromDbProduct(row) {
    const brand = String(row['Brand'] ?? '').trim();
    const fit = String(row['Fit'] ?? '').trim();
    const fabric = String(row['Fabric'] ?? '').trim();
    const sizeRatio = String(row['Size Ratio'] ?? '').trim();
    const moq = String(row['MOQ'] ?? '').trim();
    const code = String(row['Code'] ?? '').trim();
    const colorsRaw = String(row['Colors'] ?? '').trim();
    const stock = parseStockInt2(row['Stock']) ?? 0;
    const imageUrl = String(row['image_url'] ?? '').trim();
    const imagePath = String(row['image_path'] ?? '').trim() || null;
    const threshold = Number(bridge?.config?.defaultLowStock ?? 300);
    const statusLabel = deriveStatusFromStock(stock, threshold);

    return {
      id: row.id,
      name: `${brand} ${fit}`.trim() || code || 'Unnamed Product',
      brand,
      fit,
      fabric,
      sizeRatio,
      moq,
      code,
      colors: parseColorsToHex(colorsRaw),
      colorsText: colorsRaw,
      stock,
      inStock: stock > 0,
      lowStockThreshold: threshold,
      rating: null, // No Rating column in public."Table"
      status: statusLabel,
      imageUrl: imageUrl || null,
      imagePath,
      image: imageUrl || pickThumbnail(brand, fit),
    };
  }

  /* Validate & map Admin Panel payload -> ONLY existing columns in public."Table". */
  function toDbProduct(payload) {
    const brand = String(payload.brand ?? '').trim();
    const fit = String(payload.fit ?? '').trim();
    const fabric = String(payload.fabric ?? '').trim();
    const sizeRatio = String(payload.sizeRatio ?? '').trim();
    const moq = String(payload.moq ?? '').trim();
    const code = String(payload.code ?? '').trim().toUpperCase();
    const colorsText = String(payload.colorsText ?? '').trim() || hexListToDbText(payload.colors);
    const hasStockInput =
      payload.stock !== '' && payload.stock !== null && payload.stock !== undefined;
    const stock = hasStockInput ? parseStockInt2(payload.stock) : 0;

    if (!brand) throw new Error('Brand is required.');
    if (!fit) throw new Error('Fit is required.');
    if (!fabric) throw new Error('Fabric is required.');
    if (!sizeRatio) throw new Error('Size Ratio is required.');
    if (!moq) throw new Error('MOQ is required.');
    if (!colorsText) throw new Error('Select at least one Color.');
    if (stock === null) throw new Error(`Stock must be an integer between 0 and ${INT2_MAX}.`);

    const row = {
      'Brand': brand,
      'Fit': fit,
      'Fabric': fabric,
      'Size Ratio': sizeRatio,
      'MOQ': moq,
      'Code': code,
      'Colors': colorsText,
      'Stock': stock,
    };

    if (payload.imageUrl !== undefined) {
      row['image_url'] = payload.imageUrl || null;
    }
    if (payload.imagePath !== undefined) {
      row['image_path'] = payload.imagePath || null;
    }

    return row;
  }

  function classifyError(error) {
    const code = error?.code || '';
    const msg = String(error?.message || '').toLowerCase();
    const status = Number(error?.status ?? error?.statusCode);

    if (
      code === 'NoSuchBucket' ||
      msg.includes('bucket not found')
    ) {
      return {
        kind: 'bucket_missing',
        message: `Supabase Storage bucket "${STORAGE_BUCKET}" was not found. Check exact bucket name and case in js/config.js.`,
      };
    }

    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      status === 404 ||
      msg.includes('could not find the table')
    ) {
      return {
        kind: 'schema_missing',
        message: `Supabase table "${TABLE_NAME}" was not found in schema "public".`,
      };
    }

    if (
      msg.includes('jwt expired') ||
      msg.includes('invalid jwt') ||
      msg.includes('not authenticated')
    ) {
      return {
        kind: 'auth_expired',
        message: 'Your Admin login session expired. Please sign out and sign in again.',
      };
    }

    if (
      code === '42501' ||
      status === 401 ||
      status === 403 ||
      msg.includes('row-level security') ||
      msg.includes('permission denied') ||
      msg.includes('unauthorized')
    ) {
      return {
        kind: 'rls_blocked',
        message: `Permission denied by RLS (${error?.message || 'Unauthorized'}). Verify you are signed in as Admin and policies exist for "${STORAGE_BUCKET}".`,
      };
    }

    if (msg.includes('mime type') || msg.includes('not supported')) {
      return {
        kind: 'invalid_mime',
        message: `Image type rejected by Storage bucket: ${error?.message || 'Unsupported MIME type.'}`,
      };
    }

    if (code === '22003') {
      return {
        kind: 'range_error',
        message: `Stock value must be between 0 and ${INT2_MAX} (smallint column limit).`,
      };
    }

    if (code === 'PGRST204') {
      return {
        kind: 'column_mismatch',
        message: `Database column mismatch: ${error?.message || 'Reload schema cache in Supabase Settings → API.'}`,
      };
    }

    if (code === 'PGRST116') {
      return {
        kind: 'rls_blocked',
        message: 'No matching row returned (check Admin UPDATE/SELECT RLS policy on this table).',
      };
    }

    return {
      kind: 'error',
      message: error?.message || 'Unexpected Supabase error.',
    };
  }

  async function ensureFreshSession() {
    const sb = getClient();
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session) return null;

    const expiresAtSec = Number(data.session.expires_at || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!expiresAtSec || expiresAtSec - nowSec < 60) {
      const { data: refreshed, error: refreshErr } = await sb.auth.refreshSession();
      if (refreshErr || !refreshed?.session) return null;
      return refreshed.session;
    }

    return data.session;
  }

  async function getActiveRoleInfo() {
    try {
      const sb = getClient();
      const session = await ensureFreshSession();
      if (session?.user) {
        let appRole = 'unknown';
        try {
          const { data: profile } = await sb
            .from('profiles')
            .select('role')
            .eq('id', session.user.id)
            .maybeSingle();
          if (profile?.role) appRole = profile.role;
        } catch {
          appRole = 'unverified';
        }
        return {
          role: 'authenticated',
          appRole,
          email: session.user.email || '',
          userId: session.user.id || '',
        };
      }
    } catch {
      // Fall through to anon
    }
    return { role: 'anon', appRole: 'anon', email: '', userId: '' };
  }

  async function requireAdminClient() {
    const sb = getClient();
    const session = await ensureFreshSession();
    if (!session?.user) {
      const err = new Error('Your Admin session is inactive or expired. Please sign in again.');
      err.status = 401;
      throw err;
    }

    // Double-check JWT validity directly with Supabase Auth before Storage/DB access
    const { data: userData, error: userErr } = await sb.auth.getUser(session.access_token);
    if (userErr || !userData?.user?.id) {
      const err = new Error('Authentication check failed. Please sign out and sign in again.');
      err.status = 401;
      throw err;
    }

    const info = await getActiveRoleInfo();
    if (info.appRole !== 'admin') {
      const err = new Error(`Access denied: role "${info.appRole}" cannot access Admin resources.`);
      err.status = 403;
      throw err;
    }

    return {
      userId: userData.user.id,
      email: userData.user.email || info.email || '',
      role: 'authenticated',
      appRole: info.appRole,
    };
  }

  async function fetchProducts() {
    if (!bridge || !bridge.isConfigured()) {
      return {
        ok: false,
        kind: 'not_configured',
        role: 'none',
        message: bridge?.getStatus().reason || 'Supabase not configured.',
        products: [],
      };
    }

    const sb = getClient();
    const roleInfo = await getActiveRoleInfo();
    const { data, error, status, count } = await sb
      .from(TABLE_NAME)
      .select(SELECT_COLUMNS, { count: 'exact' })
      .order('id', { ascending: false });

    console.info(
      `[Supabase] Role="${roleInfo.role}" (${roleInfo.appRole})${roleInfo.email ? ` ${roleInfo.email}` : ''} | GET "${TABLE_NAME}" ->`,
      { status, count: count ?? data?.length ?? 0, data, error }
    );

    if (error) {
      const info = classifyError(error);
      return { ok: false, role: roleInfo.role, appRole: roleInfo.appRole, ...info, error, products: [] };
    }

    return {
      ok: true,
      tableName: TABLE_NAME,
      role: roleInfo.role,
      appRole: roleInfo.appRole,
      userEmail: roleInfo.email,
      status,
      rawRows: data || [],
      products: (data || []).map(fromDbProduct),
    };
  }

  /* Helper for public storefront websites: hides Out of Stock (Stock <= 0) rows */
  async function fetchInStockProducts() {
    if (!bridge || !bridge.isConfigured()) return [];
    const sb = getClient();
    const { data, error } = await sb
      .from(TABLE_NAME)
      .select(SELECT_COLUMNS)
      .gt('Stock', 0)
      .order('id', { ascending: false });
    if (error) throw error;
    return (data || []).map(fromDbProduct);
  }

  async function addProduct(payload, imageFile = null, onProgress = null) {
    await requireAdminClient();
    const sb = getClient();

    let uploaded = null;
    if (imageFile) {
      uploaded = await uploadProductImage(imageFile, payload.code, onProgress);
    } else if (typeof onProgress === 'function') {
      onProgress(65, 'Saving product details...');
    }

    const row = toDbProduct({
      ...payload,
      imageUrl: uploaded ? uploaded.url : null,
      imagePath: uploaded ? uploaded.path : null,
    });

    const { data, error } = await sb
      .from(TABLE_NAME)
      .insert(row)
      .select(SELECT_COLUMNS)
      .single();

    if (error) {
      // Roll back orphaned uploaded image if DB insert fails
      if (uploaded?.path) await deleteProductImage(uploaded.path);
      throw error;
    }

    if (typeof onProgress === 'function') onProgress(100, 'Upload complete!');
    return fromDbProduct(data);
  }

  async function updateProduct(id, payload, imageFile = null, previousProduct = null, onProgress = null) {
    await requireAdminClient();
    const sb = getClient();

    let uploaded = null;
    const oldImagePath = previousProduct?.imagePath || null;

    if (imageFile) {
      uploaded = await uploadProductImage(imageFile, payload.code, onProgress);
    } else if (typeof onProgress === 'function') {
      onProgress(65, 'Updating product details...');
    }

    const nextPayload = { ...payload };
    if (uploaded) {
      nextPayload.imageUrl = uploaded.url;
      nextPayload.imagePath = uploaded.path;
    } else if (payload.removeImage) {
      nextPayload.imageUrl = null;
      nextPayload.imagePath = null;
    } else {
      // Keep existing image_url and image_path untouched
      nextPayload.imageUrl = previousProduct?.imageUrl ?? null;
      nextPayload.imagePath = previousProduct?.imagePath ?? null;
    }

    const row = toDbProduct(nextPayload);

    const { data, error } = await sb
      .from(TABLE_NAME)
      .update(row)
      .eq('id', id)
      .select(SELECT_COLUMNS)
      .single();

    if (error) {
      // Roll back newly uploaded image if DB update fails (keep old image safe!)
      if (uploaded?.path) await deleteProductImage(uploaded.path);
      throw error;
    }

    // ONLY delete the old Storage image AFTER the new DB row save succeeds
    if (oldImagePath && (uploaded || payload.removeImage)) {
      await deleteProductImage(oldImagePath);
    }

    if (typeof onProgress === 'function') onProgress(100, 'Updated successfully!');
    return fromDbProduct(data);
  }

  async function updateStock(id, newStock) {
    await requireAdminClient();
    const sb = getClient();
    const qty = parseStockInt2(newStock);
    if (qty === null) {
      throw new Error(`Stock must be an integer between 0 and ${INT2_MAX}.`);
    }

    const { data, error } = await sb
      .from(TABLE_NAME)
      .update({ 'Stock': qty })
      .eq('id', id)
      .select(SELECT_COLUMNS)
      .single();

    if (error) throw error;
    return fromDbProduct(data);
  }

  async function deleteProduct(id, imagePath = null) {
    await requireAdminClient();
    const sb = getClient();
    const { error } = await sb
      .from(TABLE_NAME)
      .delete()
      .eq('id', id);

    if (error) throw error;

    // Clean up Storage image only AFTER product row deletion succeeds
    if (imagePath) {
      await deleteProductImage(imagePath);
    }
    return true;
  }

  /* ---------- Live Enquiries Management (public.enquiries) ---------- */
  const ENQUIRIES_TABLE = 'enquiries';
  const ENQUIRY_STATUSES = ['New', 'Contacted', 'Converted', 'Cancelled'];
  const ENQUIRY_SELECT_COLUMNS =
    'id, shop_name, mobile, location, category, requirement, status, created_at';

  function normalizeEnquiryStatus(raw) {
    const val = String(raw ?? '').trim().toLowerCase();
    if (val === 'contacted') return 'Contacted';
    if (val === 'converted') return 'Converted';
    if (val === 'cancelled' || val === 'canceled') return 'Cancelled';
    return 'New';
  }

  function fromDbEnquiry(row) {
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

  async function fetchEnquiries() {
    if (!bridge || !bridge.isConfigured()) {
      return { ok: false, message: 'Supabase not configured.', enquiries: [] };
    }

    try {
      const adminUser = await requireAdminClient();
      const sb = getClient();
      const { data, error, status, count } = await sb
        .from(ENQUIRIES_TABLE)
        .select(ENQUIRY_SELECT_COLUMNS, { count: 'exact' })
        .order('created_at', { ascending: false });

      console.info(
        `[Supabase] Verified Admin UID="${adminUser.userId}" (${adminUser.appRole}) | GET "public.${ENQUIRIES_TABLE}" ->`,
        { status, count: count ?? data?.length ?? 0, error }
      );

      if (error) {
        const info = classifyError(error);
        console.warn('[Supabase] Enquiries list error:', error?.message || error);
        return { ok: false, message: `${error.code ? `${error.code}: ` : ''}${info.message}`, enquiries: [] };
      }

      return {
        ok: true,
        role: adminUser.role,
        appRole: adminUser.appRole,
        userId: adminUser.userId,
        status,
        enquiries: (data || []).map(fromDbEnquiry),
      };
    } catch (err) {
      const info = classifyError(err);
      console.warn('[Supabase] Enquiries auth/fetch error:', err?.message || err);
      return { ok: false, message: info.message, enquiries: [] };
    }
  }

  async function updateEnquiryStatus(id, nextStatus) {
    const cleanStatus = String(nextStatus || '').trim();
    if (!ENQUIRY_STATUSES.includes(cleanStatus)) {
      throw new Error(`Invalid status "${cleanStatus}". Allowed: ${ENQUIRY_STATUSES.join(', ')}.`);
    }

    await requireAdminClient();
    const sb = getClient();
    const { data, error } = await sb
      .from(ENQUIRIES_TABLE)
      .update({ status: cleanStatus })
      .eq('id', id)
      .select(ENQUIRY_SELECT_COLUMNS)
      .single();

    if (error) {
      console.error('[Supabase] Enquiry status update failed:', error);
      throw error;
    }

    return fromDbEnquiry(data);
  }

  async function fetchEnquiryStats() {
    if (!bridge || !bridge.isConfigured()) {
      return { ok: false, total: null, newCount: null, message: 'Supabase not configured.' };
    }

    try {
      const sb = getClient();
      const [totalRes, newRes] = await Promise.all([
        sb.from(ENQUIRIES_TABLE).select('*', { count: 'exact', head: true }),
        sb.from(ENQUIRIES_TABLE).select('*', { count: 'exact', head: true }).eq('status', 'New'),
      ]);

      if (totalRes.error || newRes.error) {
        const err = totalRes.error || newRes.error;
        console.warn('[Supabase] Enquiries count error:', err?.message || err);
        return { ok: false, total: null, newCount: null, message: err?.message || 'Unable to load enquiries.' };
      }

      return {
        ok: true,
        total: totalRes.count ?? 0,
        newCount: newRes.count ?? 0,
      };
    } catch (err) {
      console.warn('[Supabase] Enquiries fetch error:', err?.message || err);
      return { ok: false, total: null, newCount: null, message: err?.message || 'Unable to load enquiries.' };
    }
  }

  function subscribeEnquiries(onChange) {
    if (!bridge || !bridge.isConfigured() || typeof onChange !== 'function') return null;
    try {
      const sb = getClient();
      return sb
        .channel('enquiries-stats-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: ENQUIRIES_TABLE }, () => {
          onChange();
        })
        .subscribe();
    } catch (err) {
      console.warn('[Supabase] Enquiries realtime subscribe warning:', err?.message || err);
      return null;
    }
  }

  return {
    TABLE_NAME,
    ENQUIRIES_TABLE,
    ENQUIRY_STATUSES,
    STORAGE_BUCKET,
    INT2_MAX,
    MAX_IMAGE_BYTES,
    validateImageFile,
    getActiveRoleInfo,
    uploadProductImage,
    deleteProductImage,
    fetchProducts,
    fetchInStockProducts,
    fetchEnquiries,
    updateEnquiryStatus,
    fetchEnquiryStats,
    subscribeEnquiries,
    addProduct,
    updateProduct,
    updateStock,
    deleteProduct,
    classifyError,
    colorHexToLabel,
    deriveStatusFromStock,
    isConfigured: () => Boolean(bridge && bridge.isConfigured()),
  };
})();
