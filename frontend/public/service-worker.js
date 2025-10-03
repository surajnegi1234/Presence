const CACHE_NAME = 'v1';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/AuthTrack_192x192.png',
  '/AuthTrack_512x512.png'
  // You can add more known files here if needed
];

// Precache known assets
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_URLS);
    })
  );
});

// Cache-first for static assets, network-first for others
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Only cache static assets (JS, CSS, images, etc.)
  if (url.origin === self.location.origin && url.pathname.startsWith('/static/')) {
    // Cache-first for static assets
    event.respondWith(
      caches.match(request).then(response => {
        return response || fetch(request).then(networkResponse => {
          return caches.open(CACHE_NAME).then(cache => {
            cache.put(request, networkResponse.clone());
            return networkResponse;
          });
        });
      })
    );
  } else if (url.origin === self.location.origin && (
      url.pathname === '/' ||
      url.pathname === '/index.html' ||
      url.pathname === '/manifest.json' ||
      url.pathname === '/favicon.ico' ||
      url.pathname === '/AuthTrack_192x192.png' ||
      url.pathname === '/AuthTrack_512x512.png'
    )) {
    // Cache-first for precached files
    event.respondWith(
      caches.match(request).then(response => response || fetch(request))
    );
  } else if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin/') || url.pathname.startsWith('/attendance')) {
    // Always network for API/backend calls, never cache
    event.respondWith(fetch(request));
  } else if (request.url.includes('/ws')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            error: 'You are offline. Real-time updates are not available.'
          }),
          {
            headers: { 'Content-Type': 'application/json' }
          }
        );
      })
    );
    if (request.url.includes('apis.google.com')) {
      event.respondWith(
        fetch(request).catch(() => {
          return new Response(
            JSON.stringify({
              error: 'Google services are not available offline.'
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            }
          );
        })
      );
      return;
    }
  } else {
    // Default: network-first
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
  }
});



