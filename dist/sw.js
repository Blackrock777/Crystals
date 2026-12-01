// Secondo Clic service worker: the app opens at once and works offline for text checks.
//
// - The app shell and the two data files every check needs are cached on install.
// - Everything in scope is served network-first with a short timeout, cache second: a
//   fresh deploy wins when the network answers, a sleeping free instance never blocks the
//   page, and offline the last copy is used.
// - Large data files (packs, pharmacies, shortages) and the OCR engine are cached the
//   first time they are used.
// - /api is never touched: live checks need the server, and a mocked API in tests must
//   stay mockable.
const VERSION = 'clic-giusto-v6';
const SHELL = ['./', './index.html', './seller-check.html', './seller-check.css', './seller-check.js', './seller-evidence.js', './i18n.js', './checker.html', './metodo.html', './checker-copy.js', './checker.js', './engine.js', './nav.js', './ledwall.js', './vendor/tldts-7.6.3.umd.js',
  './brand.css', './checker.css', './metodo.css', './metodo.js', './icon.svg', './manifest.webmanifest',
  './fonts/titillium-web-latin-400-normal.woff2', './fonts/titillium-web-latin-600-normal.woff2', './fonts/titillium-web-latin-700-normal.woff2',
  './fonts/caveat-latin-700-normal.woff2', './fonts/doto-latin-900-normal.woff2',
  './rules-practice/index.html', './rules-practice/practice.css', './rules-practice/practice.js',
  './rules-practice/audio/match.m4a', './rules-practice/audio/different.m4a',
  './rules-practice/audio/missing.m4a', './rules-practice/audio/offline.m4a',
  './data/medicines.json', './data/register.json', './data/metrics.json'];
const NETWORK_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function networkFirst(request) {
  return caches.open(VERSION).then(cache => {
    const fromNetwork = fetch(request).then(response => {
      if (response && response.ok && response.type === 'basic') cache.put(request, response.clone());
      return response;
    });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_MS));
    return Promise.race([fromNetwork, timeout]).catch(() => cache.match(request, { ignoreSearch: request.mode === 'navigate' }).then(hit => {
      if (hit) return hit;
      // Nothing cached: give the network its full time (it may just be slow).
      return fromNetwork.catch(() => (request.mode === 'navigate' ? cache.match('./index.html') : undefined))
        .then(r => r || new Response('', { status: 504, statusText: 'offline' }));
    }));
  });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith(networkFirst(request));
});
