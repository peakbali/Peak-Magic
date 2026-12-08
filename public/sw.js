// Peak Magic service worker: lets the installed app start and play offline.
// - The page itself: network first (so updates show up), cached copy when offline.
// - Built files in assets/ have a hash in their name, so they are cached for good.
// - Art and everything else: served from cache, refreshed in the background.

// The build writes its id here (vite.config.ts), so every new version has a new
// sw.js: the browser installs it, and it deletes the old version's files.
const CACHE = 'peak-magic-__SW_BUILD__';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./'))),
    );
    return;
  }

  const hashed = url.pathname.includes('/assets/');
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const refresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      if (hit && hashed) return hit;
      return hit ? (event.waitUntil(refresh), hit) : refresh;
    }),
  );
});
