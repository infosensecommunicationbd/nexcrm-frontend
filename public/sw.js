/* NexCRM service worker — Web Push receiver + PWA offline shell.
 *
 * Push payload shape (sent by the backend NotificationDispatchService):
 *   { title, body, url, type }
 *
 * PWA caching policy (deliberately conservative — NexCRM holds live customer
 * data, so the worker must never serve stale or private content):
 *   - Precache holds ONLY the offline page, the manifest, the icons and the
 *     favicon. No app HTML, no JS/CSS bundles, no API responses.
 *   - Cross-origin requests (the API lives at api.nexcrm.net) are never
 *     intercepted — they pass straight to the network.
 *   - Non-GET requests are never intercepted.
 *   - Same-origin /api and /storage paths are never intercepted.
 *   - Navigations are network-first; only when the network fails is the
 *     branded offline page served. Navigation responses are never cached,
 *     because they can carry authenticated app state.
 *   - The precached shell files are served cache-first (they are static and
 *     versioned by the cache name below).
 */

const SHELL_CACHE = 'nexcrm-shell-v1';
const SHELL_FILES = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/favicon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API + everything cross-origin: untouched
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/storage')) return;

  if (request.mode === 'navigate') {
    // Network-first; the offline page is the only fallback ever served.
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html')),
    );
    return;
  }

  if (SHELL_FILES.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)),
    );
  }
  // Every other request (hashed bundles, images, …) is left to the network.
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'NexCRM';
  const options = {
    body: data.body || '',
    icon: '/favicon.png',
    badge: '/favicon.png',
    tag: data.type || undefined,
    data: { url: data.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Focus an existing tab if one is open, navigating it to the target.
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            client.navigate(url).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    }),
  );
});
