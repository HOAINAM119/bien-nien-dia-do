/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — SERVICE WORKER (PWA OFFLINE)
   ============================================================================ */

const CACHE_NAME = 'thien-dien-truong-ca-v1.6.1-b7';
const HEAVY_ASSETS_CACHE = 'thien-dien-truong-ca-assets-v4';

const HEAVY_ASSETS = [
  './packs/maps/vn-provinces.geojson',
  './packs/maps/world-admin1.geojson',
  './packs/maps/world-nations.geojson'
];
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './js/core/hsf/protocol.js',
  './js/core/hsf/consistency-guard.js',
  './js/core/hsf/orchestrator.js',
  './js/core/six-agents.js',
  './js/modules/six-agents-ui.js',
  './css/base.css',
  './js/map/carto-icons.js',
  './js/map/strategic-layer.js',
  './css/map.css',
  './js/map/motion-engine.js',
  './js/map/graphics-v3.js',
  './js/core/chronicle-writer.js',
  './js/core/autonomous-sim.js',
  './js/core/wiki-client.js',
  './js/core/fact-checker.js',
  './packs/corpus/vn-chronicle-canon.json',
  './packs/methodologies/causal-4layers.json',
'./packs/sources/vn-core-references.json',
'./js/core/bootloader.js',
  './js/map/province-mesh.js',
'./js/core/source-retriever.js',
'./js/core/memory-compressor.js',
  './css/timeline.css',
  './css/modals.css',
  './data/presets.json',
  './data/rivers.geojson',
  './data/stages/vietnam-base.geojson',
  './js/main.js',
  './js/core/store.js',
  './js/core/db.js',
  './js/core/data-loader.js',
  './js/core/utils.js',
  './js/core/pwa-desktop.js',
  './packs/eras/vietnam-eras.json',
'./js/core/pack-manager.js',
  './js/map/base-map.js',
  './js/map/geometry.js',
  './js/modules/packs-ui.js',
  './js/map/draw-tools.js',
  './js/map/logistics-ruler.js',
  './js/map/split-map.js',
  './js/map/map-patches.js',
  './js/modules/modals-ui.js',
  './js/modules/branches.js',
  './js/modules/branch-tree.js',
  './js/modules/timeline.js',
  './js/modules/branch-diff.js',
  './js/modules/chronicle.js',
  './js/modules/intervention.js',
  './js/ai/schema.js',
  './js/ai/validator.js',
  './js/ai/ai-gateway.js',
  './js/ai/adapters/gemini.js',
  './js/ai/adapters/claude.js',
  './js/ai/adapters/openai.js'
];

const AI_API_HOSTS = [
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'api.openai.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS)),
      caches.open(HEAVY_ASSETS_CACHE).then((cache) => cache.addAll(HEAVY_ASSETS))
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([CACHE_NAME, HEAVY_ASSETS_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (AI_API_HOSTS.some((h) => url.hostname.includes(h))) return;
  if (url.pathname.includes('/ws')) return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});