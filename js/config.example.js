/* ==========================================================================
   Denim Store Kochi — Public Frontend Config Example
   Copy to js/config.js (or run scripts/generate-config.ps1 from .env).
   ONLY use your Supabase Project URL and Publishable/Anon key here.
   NEVER put service_role or sb_secret_ keys in frontend code!
   ========================================================================== */

window.APP_CONFIG = {
  SUPABASE_URL: 'https://your-project-ref.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_your_public_key_here',
  PRODUCTS_TABLE: 'Table',
  STORAGE_BUCKET: 'PRODUCT PHOTOS',
  LOW_STOCK_THRESHOLD: 300,
};
