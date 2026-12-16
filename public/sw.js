// Peak Magic service worker: lets the installed app start and play offline.
// - The page itself: network first (so updates show up), cached copy when offline.
// - Built files in assets/ have a hash in their name, so they are cached for good.
// - Art and everything else: served from cache, refreshed in the background.
// - Art, music and fonts live in their own cache that is kept across updates:
//   wiping it with every new version made the game download every painting
//   again, so the first event, shop or fight after an update opened slowly.

// The build writes its id here (vite.config.ts), so every new version has a new
// sw.js: the browser installs it, and it deletes the old version's files.
const CACHE = 'peak-magic-__SW_BUILD__';
/** Kept across versions: files are looked up by URL and refreshed in the background. */
const ART = 'peak-magic-art';
/** Art already checked for a newer copy since this version started. */
const checked = new Set();
const MEDIA = /\.(webp|png|jpe?g|svg|mp3|ogg|m4a|wav|woff2?|ttf)$/i;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const art = await caches.open(ART);
      // app icons are no longer kept here (old copies showed an old logo)
      for (const req of await art.keys()) {
        if (/\/icons\/|\/favicon\.png$/.test(new URL(req.url).pathname)) await art.delete(req);
      }
      for (const k of await caches.keys()) {
        if (k === CACHE || k === ART) continue;
        // an older version's art moves over instead of being downloaded again
        try {
          const old = await caches.open(k);
          for (const req of await old.keys()) {
            if (!MEDIA.test(new URL(req.url).pathname) || (await art.match(req))) continue;
            const res = await old.match(req);
            if (res) await art.put(req, res);
          }
        } catch {
          /* nothing worth keeping */
        }
        await caches.delete(k);
      }
      await self.clients.claim();
    })(),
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

  // The manifest and app icons: network first, like the page. Served from the
  // long-lived art cache, an install could pick up an old icon.
  if (/manifest\.webmanifest$|\/icons\//.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.open(CACHE).then((c) => c.match(req))),
    );
    return;
  }

  const hashed = url.pathname.includes('/assets/');
  const media = MEDIA.test(url.pathname);
  event.respondWith(
    caches.open(media ? ART : CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      // a hashed file never changes: a cached copy needs no network at all
      if (hit && hashed) return hit;
      const refresh = () =>
        fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
      if (!hit) return refresh();
      // art is checked for a newer copy once while this worker runs, not on every use:
      // refreshing a painting each time a screen opened competed with the
      // downloads that screen was waiting for
      if (!media || !checked.has(req.url)) {
        checked.add(req.url);
        event.waitUntil(refresh());
      }
      return hit;
    }),
  );
});
