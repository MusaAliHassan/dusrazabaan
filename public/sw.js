const SHELL_CACHE = 'dusrazabaan-shell-v1';
const AUDIO_CACHE = 'dusrazabaan-audio-v1';

const BASE = self.location.pathname.replace(/sw\.js$/, '');

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const core = [
        BASE,
        `${BASE}index.html`,
        `${BASE}manifest.webmanifest`,
        `${BASE}audio-manifest.json`,
        `${BASE}icons/favicon.svg`,
        `${BASE}icons/icon-192.png`,
        `${BASE}icons/icon-512.png`,
        `${BASE}icons/apple-touch-icon.png`,
      ];
      await Promise.allSettled(core.map((u) => cache.add(u)));
      // Warm Unit 1 sentence audio silently so first lesson works offline right away
      try {
        const res = await fetch(`${BASE}audio-manifest.json`);
        if (res.ok) {
          const manifest = await res.json();
          const u1 = manifest.units?.u1 || [];
          const audioCache = await caches.open(AUDIO_CACHE);
          await Promise.allSettled(u1.map((id) => audioCache.add(`${BASE}audio/${id}.mp3`)));
        }
      } catch {
        // offline during install — harmless
      }
      self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('dusrazabaan-') && k !== SHELL_CACHE && k !== AUDIO_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Audio MP3 files: cache-first, store on first play for offline replay
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(AUDIO_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return new Response('', { status: 503, statusText: 'Audio offline' });
        }
      })()
    );
    return;
  }

  // HTML navigations: network-first with cached app shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put(`${BASE}index.html`, res.clone());
          }
          return res;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match(`${BASE}index.html`)) || (await cache.match(BASE)) || Response.error();
        }
      })()
    );
    return;
  }

  // Static assets (JS/CSS/fonts/icons/json): cache-first, revalidate in background
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req);
      if (hit) {
        fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
          })
          .catch(() => {});
        return hit;
      }
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })()
  );
});
