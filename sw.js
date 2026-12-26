/* ==========================================================================
   Cross Country Admin Dashboard — Safe Auth-Aware Service Worker
   * Caches ONLY safe public static assets (icons, logos, CSS, vendor SDK, offline page).
   * NEVER caches Supabase API/Auth/Storage responses, /api/* routes,
     login credentials, Authorization headers, or authenticated dashboard HTML.
   * Versioned cache name + immediate cleanup ensures users never stay on stale code.
   ========================================================================== */

const CACHE_VERSION = 'cc-admin-static-v1';
const OFFLINE_URL = './offline.html';

const PRECACHE_ASSETS = [
  './offline.html',
  './manifest.webmanifest',
  './css/styles.css',
  './css/login.css',
  './js/vendor/supabase.min.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
  './assets/icons/apple-touch-icon.png',
  './assets/images/logo-denim-store-white.png',
  './assets/images/logo-denim-store-dark.png',
];

function isSafeStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  if (p.includes('/api/')) return false;
  if (p.endsWith('/sw.js')) return false;
  if (p.endsWith('/js/config.js')) return false;
  return (
    p.endsWith('.css') ||
    p.endsWith('.webmanifest') ||
    p.endsWith('/offline.html') ||
    p.includes('/js/vendor/') ||
    p.includes('/assets/icons/') ||
    p.includes('/assets/images/logo-')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never touch non-GET requests or requests carrying auth headers
  if (request.method !== 'GET') return;
  if (request.headers.get('authorization')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly bypass Supabase & any /api/* requests (network-only, never cached!)
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    url.pathname.includes('/api/')
  ) {
    return;
  }

  // Page navigations: ALWAYS network-first (never cache authenticated dashboard HTML)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return cachedOffline || new Response('Offline', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  // Safe static assets only: stale-while-revalidate so updates arrive cleanly
  if (isSafeStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
