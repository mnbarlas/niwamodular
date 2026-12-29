const CACHE_NAME = 'niwa-modular-pwa-shell-v2';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        SHELL_ASSETS.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' }))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Only intercept same-origin requests for the PWA shell
  if (url.origin !== self.location.origin) return;

  // Never serve sw.js from cache
  if (url.pathname.endsWith('/sw.js')) return;

  const isNavigation = event.request.mode === 'navigate';
  const isShellDoc =
    isNavigation ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/manifest.json');

  // Network-first for HTML & manifest so new deployments load immediately
  if (isShellDoc) {
    const fetchTarget = isNavigation ? './index.html' : event.request.url;
    event.respondWith(
      fetch(new Request(fetchTarget, { cache: 'no-store' }))
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            const cacheKey = isNavigation ? './index.html' : event.request;
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(isNavigation ? './index.html' : event.request)
        )
    );
    return;
  }

  // Stale-while-revalidate for static assets (icons, etc.)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
