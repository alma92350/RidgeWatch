// Offline support: network-first for the page and other unhashed files (so updates arrive),
// cache-first for hashed assets. Only OK responses are cached.
// version.json is never cached: it tells the running game about new releases.
const CACHE = 'ridgewatch-v1';

self.addEventListener('install', (event) => {
  // The four district packs (heightmaps, ~0.5 MB each) are cached at install, so every valley plays offline.
  const districts = ['pine-ridge', 'marsh-flats', 'canyon-rim', 'winter-valley'].flatMap((d) => [`./districts/${d}.bin`, `./districts/${d}.json`]);
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg', ...districts])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.endsWith('/version.json')) return;
  const isPage = req.mode === 'navigate';
  // Vite's hashed files (assets/*-<hash>.js|css) never change, so cache-first is safe for them only.
  const isHashedAsset = new URL(req.url).pathname.includes('/assets/');
  event.respondWith(isHashedAsset ? cacheFirst(req) : networkFirst(req, isPage));
});

/** Only successful, same-origin responses are stored: a transient 404/500 must never become the cached copy. */
function remember(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}

function cacheFirst(req) {
  return caches.match(req).then((hit) => hit || fetch(req).then((res) => remember(req, res)));
}

// The page, manifest and icon can change under the same name, so go to the network first and fall back offline.
function networkFirst(req, isPage) {
  return fetch(req)
    .then((res) => remember(req, res))
    .catch(() => caches.match(req).then((r) => r || (isPage ? caches.match('./index.html') : Response.error())));
}
