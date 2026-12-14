// Service worker: makes recipes available offline (handy in a kitchen with bad wifi).
// Bump VERSION to force clients to drop old caches.
const VERSION = 'v2';
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES);
      await cache.addAll(['/', '/about/']);
      // Best effort: pre-cache every recipe page listed in the sitemap.
      try {
        const index = await (await fetch('/sitemap-index.xml')).text();
        const sub = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
        for (const path of sub) {
          const xml = await (await fetch(path)).text();
          const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
          await Promise.all(urls.map((u) => cache.add(u).catch(() => {})));
        }
      } catch {}
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS]);
      for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  // Pages: network first so edits show up, cached copy when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        try {
          const res = await fetch(request);
          if (res.ok) cache.put(request, res.clone());
          return res;
        } catch {
          return (await cache.match(request)) || (await cache.match('/')) || Response.error();
        }
      })(),
    );
    return;
  }

  // Hashed build assets, images, fonts, icons: cache first.
  if (/^\/(_astro|icons)\//.test(url.pathname) || /\.(png|jpe?g|webp|avif|svg|woff2)$/.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      })(),
    );
  }
});
