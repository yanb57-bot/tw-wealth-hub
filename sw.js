const APP_VERSION = '1.18';
const CACHE_NAME = 'tw-wealth-hub-v1-18';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  `./css/styles.css?v=${APP_VERSION}`,
  `./js/defaults.js?v=${APP_VERSION}`,
  `./js/engines.js?v=${APP_VERSION}`,
  `./js/charts.js?v=${APP_VERSION}`,
  `./js/live-sync.js?v=${APP_VERSION}`,
  `./js/views-overview.js?v=${APP_VERSION}`,
  `./js/views-stocks.js?v=${APP_VERSION}`,
  `./js/views-clash.js?v=${APP_VERSION}`,
  `./js/views-loans.js?v=${APP_VERSION}`,
  `./js/views-ledger.js?v=${APP_VERSION}`,
  `./js/modals.js?v=${APP_VERSION}`,
  `./js/app.js?v=${APP_VERSION}`,
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(
        APP_SHELL.map(url =>
          fetch(new Request(url, { cache: 'reload' }))
            .then(res => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    ).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith('tw-wealth-hub-') && k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache cross-origin live APIs or same-origin /data/ live snapshots
  if (url.origin !== self.location.origin || url.pathname.includes('/data/')) return;

  // Network-first for HTML navigation (always bypass stale HTTP cache when online)
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then(res => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put('./index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Network-first for app code (JS / CSS / manifest) so updates appear immediately online
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then(res => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Stale-while-revalidate for icons and static media
  event.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req)
        .then(res => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
