/* ==========================================================================
   Cross Country Admin Dashboard — PWA Registration & Safe Auto-Update
   Only registers on HTTPS (or localhost/127.0.0.1). Skips file:// cleanly.
   ========================================================================== */

(() => {
  if (!('serviceWorker' in navigator)) return;

  const isLocal =
    location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !isLocal) return;

  let refreshedForUpdate = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshedForUpdate) return;
    refreshedForUpdate = true;
    window.location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });

      // Proactively check for new Service Worker versions on load
      reg.update().catch(() => {});

      reg.addEventListener('updatefound', () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        nextWorker.addEventListener('statechange', () => {
          if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
            nextWorker.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
    } catch (err) {
      console.warn('[PWA] Service worker registration skipped:', err?.message || err);
    }
  });
})();
