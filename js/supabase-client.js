/* ==========================================================================
   Denim Store Kochi — Supabase Client Initialization
   Reads public browser-safe config from window.APP_CONFIG (js/config.js).
   ========================================================================== */

window.SupabaseBridge = (() => {
  const cfg = window.APP_CONFIG || {};
  const url = String(cfg.SUPABASE_URL || '').trim();
  const key = String(cfg.SUPABASE_PUBLISHABLE_KEY || cfg.SUPABASE_ANON_KEY || '').trim();
  const bucket = String(cfg.STORAGE_BUCKET || 'PRODUCT PHOTOS').trim();
  const productsTable = String(cfg.PRODUCTS_TABLE || 'Table').trim();
  const defaultLowStock = Number(cfg.LOW_STOCK_THRESHOLD || 300);

  let client = null;
  let status = {
    configured: false,
    reason: 'Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in js/config.js',
  };

  if (key && (/^sb_secret_/i.test(key) || /service_role/i.test(key))) {
    status = {
      configured: false,
      reason: 'Blocked: secret/service_role keys must never be used in frontend code.',
    };
    console.error('[Supabase]', status.reason);
  } else if (url && key && !url.includes('your-project-ref') && !key.includes('your_public_key')) {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        client = window.supabase.createClient(url, key, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        });
        status = { configured: true, reason: 'Client initialized' };
      } catch (err) {
        status = { configured: false, reason: err?.message || 'Failed to initialize Supabase client' };
        console.error('[Supabase] Init error:', err);
      }
    } else {
      status = { configured: false, reason: 'Supabase JS SDK (js/vendor/supabase.min.js) not loaded' };
      console.error('[Supabase]', status.reason);
    }
  }

  return {
    client,
    config: { url, bucket, productsTable, defaultLowStock },
    isConfigured: () => Boolean(client),
    getStatus: () => ({ ...status }),
  };
})();
