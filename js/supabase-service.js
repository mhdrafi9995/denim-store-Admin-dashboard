/* ==========================================================================
   Denim Store Kochi — Supabase Data Service (Connected to public."Table")
   Actual columns:
     id (bigint), Brand (text), Fit (text), Fabric (text),
     Size Ratio (text), MOQ (text), Code (text), Colors (text),
     Stock (int2), Status (boolean)
   Note: No Rating column exists in public."Table".
   ========================================================================== */

window.SupabaseService = (() => {
  const bridge = window.SupabaseBridge;
  const TABLE_NAME = bridge?.config?.productsTable || 'Table';
  const INT2_MAX = 32767;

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

  /* Supports "5 COLOURS", comma-separated names ("Blue, Black"), hex codes, or JSON arrays.
     Returns [] instead of inventing fake colors when empty/unrecognized. */
  function parseColorsToHex(raw) {
    if (Array.isArray(raw)) {
      return raw.map(tokenToHex).filter(Boolean);
    }

    const text = String(raw || '').trim();
    if (!text) return [];

    // Handle count text like "5 COLOURS" / "3 COLORS"
    const countMatch = text.match(/^(\d+)\s*colou?rs?$/i);
    if (countMatch) {
      const count = Math.max(0, Math.min(5, Number(countMatch[1]) || 0));
      return DEFAULT_SWATCH_PALETTE.slice(0, count);
    }

    // Handle JSON array string
    if (text.startsWith('[')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          return parsed.map(tokenToHex).filter(Boolean);
        }
      } catch {
        // fall through to delimiter split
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

  function mapStatusBooleanToLabel(val) {
    if (val === true) return 'Active';
    if (val === false) return 'Inactive';
    const s = String(val ?? '').trim().toLowerCase();
    if (s === 'true' || s === 'active') return 'Active';
    if (s === 'false' || s === 'inactive' || s === 'draft') return 'Inactive';
    return 'Inactive';
  }

  function mapStatusLabelToBoolean(val) {
    if (typeof val === 'boolean') return val;
    const s = String(val ?? '').trim().toLowerCase();
    return s === 'true' || s === 'active';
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
    const statusBool = typeof row['Status'] === 'boolean' ? row['Status'] : mapStatusLabelToBoolean(row['Status']);
    const statusLabel = mapStatusBooleanToLabel(row['Status']);
    const threshold = Number(bridge?.config?.defaultLowStock ?? 300);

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
      lowStockThreshold: threshold,
      rating: null, // No Rating column in public."Table"
      statusBool,
      status: statusLabel,
      image: pickThumbnail(brand, fit),
    };
  }

  /* Validate & map Admin Panel payload -> EXACT case-sensitive public."Table" columns.
     No unsafe silent product defaults. */
  function toDbProduct(payload) {
    const brand = String(payload.brand ?? '').trim();
    const fit = String(payload.fit ?? '').trim();
    const fabric = String(payload.fabric ?? '').trim();
    const sizeRatio = String(payload.sizeRatio ?? '').trim();
    const moq = String(payload.moq ?? '').trim();
    const code = String(payload.code ?? '').trim().toUpperCase();
    const colorsText = String(payload.colorsText ?? '').trim() || hexListToDbText(payload.colors);
    const stock = parseStockInt2(payload.stock);

    if (!brand) throw new Error('Brand is required.');
    if (!fit) throw new Error('Fit is required.');
    if (!fabric) throw new Error('Fabric is required.');
    if (!sizeRatio) throw new Error('Size Ratio is required.');
    if (!moq) throw new Error('MOQ is required.');
    if (!code) throw new Error('Product Code is required.');
    if (!colorsText) throw new Error('Select at least one Color.');
    if (stock === null) throw new Error(`Stock must be an integer between 0 and ${INT2_MAX}.`);

    return {
      'Brand': brand,
      'Fit': fit,
      'Fabric': fabric,
      'Size Ratio': sizeRatio,
      'MOQ': moq,
      'Code': code,
      'Colors': colorsText,
      'Stock': stock,
      'Status': mapStatusLabelToBoolean(payload.status),
    };
  }

  function classifyError(error) {
    const code = error?.code || '';
    const msg = String(error?.message || '').toLowerCase();
    const status = error?.status;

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
      code === '42501' ||
      status === 401 ||
      status === 403 ||
      msg.includes('row-level security') ||
      msg.includes('permission denied')
    ) {
      return {
        kind: 'rls_blocked',
        message: `RLS blocked access on public."${TABLE_NAME}". Verified Admin role is required.`,
      };
    }

    if (code === '22003') {
      return {
        kind: 'range_error',
        message: `Stock value must be between 0 and ${INT2_MAX} (int2 column limit).`,
      };
    }

    return {
      kind: 'error',
      message: error?.message || 'Unexpected Supabase error.',
    };
  }

  async function getActiveRoleInfo() {
    try {
      const sb = getClient();
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        let appRole = 'unknown';
        try {
          const { data: profile } = await sb
            .from('profiles')
            .select('role')
            .eq('id', data.session.user.id)
            .maybeSingle();
          if (profile?.role) appRole = profile.role;
        } catch {
          appRole = 'unverified';
        }
        return {
          role: 'authenticated',
          appRole,
          email: data.session.user.email || '',
          userId: data.session.user.id || '',
        };
      }
    } catch {
      // Fall through to anon
    }
    return { role: 'anon', appRole: 'anon', email: '', userId: '' };
  }

  /* Defense-in-depth client check (actual security enforced by Postgres RLS) */
  async function requireAdminClient() {
    const info = await getActiveRoleInfo();
    if (info.role !== 'authenticated') {
      const err = new Error('Please sign in with your verified Admin account.');
      err.status = 401;
      throw err;
    }
    if (info.appRole !== 'admin') {
      const err = new Error(`Access denied: role "${info.appRole}" cannot modify products.`);
      err.status = 403;
      throw err;
    }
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
      .select('*', { count: 'exact' })
      .order('id', { ascending: false });

    console.info(
      `[Supabase] Role="${roleInfo.role}" (${roleInfo.appRole})${roleInfo.email ? ` ${roleInfo.email}` : ''} | GET "${TABLE_NAME}" select('*') ->`,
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

  async function addProduct(payload) {
    await requireAdminClient();
    const sb = getClient();
    const row = toDbProduct(payload);

    const { data, error } = await sb
      .from(TABLE_NAME)
      .insert(row)
      .select('*')
      .single();

    if (error) throw error;
    return fromDbProduct(data);
  }

  async function updateProduct(id, payload) {
    await requireAdminClient();
    const sb = getClient();
    const row = toDbProduct(payload);

    const { data, error } = await sb
      .from(TABLE_NAME)
      .update(row)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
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
      .select('*')
      .single();

    if (error) throw error;
    return fromDbProduct(data);
  }

  async function deleteProduct(id) {
    await requireAdminClient();
    const sb = getClient();
    const { error } = await sb
      .from(TABLE_NAME)
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  return {
    TABLE_NAME,
    INT2_MAX,
    getActiveRoleInfo,
    fetchProducts,
    addProduct,
    updateProduct,
    updateStock,
    deleteProduct,
    classifyError,
    colorHexToLabel,
    isConfigured: () => Boolean(bridge && bridge.isConfigured()),
  };
})();
