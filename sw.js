// Offline support. Everything the game needs is cached on the first visit.
// Bump VERSION whenever a file in FILES changes.

const VERSION = 'code-rooms-v33';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/main.js',
  'js/engine/address.js',
  'js/engine/check.js',
  'js/engine/codegen.js',
  'js/engine/dom.js',
  'js/engine/explain.js',
  'js/engine/projector.js',
  'js/engine/run.js',
  'js/engine/runner.js',
  'js/engine/sound.js',
  'js/engine/store.js',
  'js/engine/track.js',
  'js/engine/writer.js',
  'js/rooms/index.js',
  'js/rooms/shared/brute.js',
  'js/rooms/shared/pairs.js',
  'js/rooms/shared/rows.js',
  'js/rooms/sorted/logic.js',
  'js/rooms/sorted/view.js',
  'js/rooms/jumbled/logic.js',
  'js/rooms/jumbled/view.js',
  'js/rooms/cubes/logic.js',
  'js/rooms/cubes/view.js',
  'js/rooms/plates/logic.js',
  'js/rooms/plates/view.js',
  'js/engine/codegen-data.js',
  'js/rooms/shared/tape.js',
  'js/rooms/shared/scene.js',
  'js/rooms/stock/logic.js',
  'js/rooms/search/logic.js',
  'js/rooms/chain/logic.js',
  'js/rooms/window/logic.js',
  'js/rooms/intervals/logic.js',
  'js/rooms/kth/logic.js',
  'js/rooms/fishing/logic.js',
  'js/rooms/nests/logic.js',
  'js/rooms/islands/logic.js',
  'js/rooms/coins/logic.js',
  'js/engine3d/stage.js',
  'js/engine3d/actors.js',
  'js/engine3d/row.js',
  'js/vendor/three/three.module.js',
  'js/vendor/three/three.core.js',
  'js/vendor/three/GLTFLoader.js',
  'js/vendor/three/BufferGeometryUtils.js',
  'js/vendor/three/SkeletonUtils.js',
  'js/vendor/three/RoundedBoxGeometry.js',
  'js/vendor/micropython/micropython.mjs',
  'js/vendor/micropython/micropython.wasm',
  'assets/penguin.glb',
  'assets/penguin.png',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(async keys => {
        const old = keys.filter(k => k !== VERSION);
        await Promise.all(old.map(k => caches.delete(k)));
        await self.clients.claim();
        if (!old.length) return;
        // An update: open pages still run the old files, so reload them. Every
        // move is saved, so nothing is lost. Not awaited: the reload itself
        // waits for this worker to finish activating.
        const pages = await self.clients.matchAll({ type: 'window' });
        pages.forEach(page => page.navigate(page.url).catch(() => {}));
      })
  );
});

// The game and every room address (/two-sum-sorted-array) are the same page.
const ROOT = new URL('./', self.location).pathname;
const isPage = req => {
  const path = new URL(req.url).pathname;
  return req.mode === 'navigate' && (path + '/' === ROOT || (path.startsWith(ROOT) && !path.slice(ROOT.length).includes('.')));
};

// Answer from the cache at once (good on a patchy connection) and refresh the
// cached copy in the background when the network is there.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async cache => {
      const key = isPage(req) ? 'index.html' : req;
      const cached = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(req, { cache: 'no-cache' })
        .then(res => {
          if (res.ok) cache.put(key, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) return cached;
      const res = await fresh;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('index.html');
      return Response.error();
    })
  );
});
