/* ==========================================================================
   Cross Country Admin Dashboard (Next.js) — Safe Auth-Aware Service Worker
   * Caches ONLY safe static assets (icons, logos, offline page, hashed /_next/static/*).
   * NEVER caches /api/*, Supabase Auth/REST/Storage/Realtime responses,
     RSC payloads, /dashboard HTML, /login, credentials, or Authorization headers.
   * Versioned cache + automatic cleanup ensures users never stay on outdated code.
   ========================================================================== */

const CACHE_VERSION = 'cc-admin-next-v1';
const OFFLINE_URL = '/offline.html';

const PRECACHE_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon-512-maskable.png',
  '/assets/icons/apple-touch-icon.png',
  '/assets/images/logo-denim-store-white.png',
  '/assets/images/logo-denim-store-dark.png',
];

function isSafeStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  if (p.startsWith('/api/')) return false;
  if (p.startsWith('/_next/data/')) return false;
  if (p.startsWith('/dashboard')) return false;
  if (p.startsWith('/login')) return false;
  if (p === '/sw.js') return false;
  return (
    p.startsWith('/_next/static/') ||
    p.startsWith('/assets/icons/') ||
    p.startsWith('/assets/images/logo-') ||
    p === '/offline.html' ||
    p === '/manifest.webmanifest'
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

  // Never touch non-GET, RSC, or authenticated requests
  if (request.method !== 'GET') return;
  if (request.headers.get('authorization')) return;
  if (request.headers.get('rsc')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly bypass Supabase & Next.js API routes (network-only, never cached!)
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    url.pathname.startsWith('/api/') ||
    url.searchParams.has('_rsc')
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

  // Safe static assets only: stale-while-revalidate for seamless updates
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
