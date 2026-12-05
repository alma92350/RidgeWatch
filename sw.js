// Offline support: network-first for the page and other unhashed files (so updates arrive),
// cache-first for hashed assets. Only OK responses are cached.
// version.json is never cached: it tells the running game about new releases.
//
// The build (vite.config.ts, plan part 7.3) writes the build id and the list of every hashed file into this
// copy in dist/, so each release is a new worker that caches the whole game at install: an installed game
// plays offline from the first launch, even parts never opened online. In dev the list stays empty.
const CACHE = 'ridgewatch-v1';
const BUILD = "202612050743";
const ASSETS = `ridgewatch-assets-${BUILD}`;
const PRECACHE = ["./assets/BufferGeometryUtils-CZGIREGO.js","./assets/aispotter-DyGG3brf.js","./assets/animal-B5ViysXf.js","./assets/animals-B1nJZYLC.js","./assets/ballistics-B2TMOJuH.js","./assets/betastats-CMjo2-SH.js","./assets/board-CdLYglHr.js","./assets/calls-9J7fH7rU.js","./assets/cardlessons-YFKF5gNR.js","./assets/casefield-BybeocuM.js","./assets/caseprops-B54V-SM3.js","./assets/codec-46m9De2c.js","./assets/contract-C8Bdt6qu.js","./assets/coop-Cjol-Hbk.js","./assets/course-CUO9tQus.js","./assets/daily-CggXU1aK.js","./assets/district-CdbZQOGc.js","./assets/district-CpfedIQL.js","./assets/field-Dt5w0Dro.js","./assets/gear-CcpdarUp.js","./assets/hide-DInUplza.js","./assets/hunt-J1uz0eoX.js","./assets/hunt-z6LRRUBZ.js","./assets/index-D4Yia3rJ.js","./assets/index-DOsiQ0hq.css","./assets/instructor-CfQeUaIt.js","./assets/lessons-3pF_5vmN.js","./assets/optics-D4jvdL8Z.js","./assets/peer-CvriFM8g.js","./assets/protocol-cDW4NQnl.js","./assets/qrcode-TX7ZlNo8.js","./assets/range-BcGA4ZmP.js","./assets/readability-BmdS54vp.js","./assets/season.worker-PxRyzaU7.js","./assets/sound-oX6IiFHv.js","./assets/terrain-ByQ7Qi8h.js","./assets/three-DWea8qs-.js","./assets/valley-AAECV_kL.js","./assets/valleycode-DhfEozo-.js","./assets/vr-BIvmBtDP.js","./assets/wildlife-C9v9XBsF.js","./assets/wind-CNehKdwD.js","./assets/xr-CFCor1JZ.js","./assets/xrpad-DSunzx1Y.js"];

self.addEventListener('install', (event) => {
  // The four district packs (heightmaps, ~0.5 MB each) are cached once, so every valley plays offline.
  const districts = ['pine-ridge', 'marsh-flats', 'canyon-rim', 'winter-valley'].flatMap((d) => [`./districts/${d}.bin`, `./districts/${d}.json`]);
  event.waitUntil(
    Promise.all([
      caches.open(CACHE).then(async (c) => {
        await c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg']);
        for (const u of districts) if (!(await c.match(u))) await c.add(u);
      }),
      // One failed file must not stop the worker: it is fetched again the first time it is needed.
      caches.open(ASSETS).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))),
    ]),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Keep this release's files and the previous release's (a page still open on it may load a part late).
  event.waitUntil(
    caches.keys().then((keys) => {
      const assets = keys.filter((k) => k.startsWith('ridgewatch-assets-') && k !== ASSETS);
      const keep = new Set([CACHE, ASSETS, ...assets.slice(-1)]);
      return Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    }),
  );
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
function remember(req, res, cache = CACHE) {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(cache).then((c) => c.put(req, copy));
  }
  return res;
}

// ignoreVary: a server may answer `Vary: Origin`, and a module script is requested with an Origin header that
// the install's fetch did not send. A hashed file never changes, so any stored copy of it is the right one.
function cacheFirst(req) {
  return caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => remember(req, res, ASSETS)));
}

// The page, manifest and icon can change under the same name, so go to the network first and fall back offline.
function networkFirst(req, isPage) {
  return fetch(req)
    .then((res) => remember(req, res))
    .catch(() => caches.match(req).then((r) => r || (isPage ? caches.match('./index.html') : Response.error())));
}
