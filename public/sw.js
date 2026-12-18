// Offline support: keep the app and its fonts so the planner opens in the workshop without a connection.
// Paths are relative to this file, so the app works from any folder.
const CACHE = 'bag-planner-v2';
const HOME = new URL('./', self.location).href;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icon.svg'])));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
const keep = (request, res) => {
  if (res.ok || res.type === 'opaque') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return res;
};
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  // built files carry a content hash in their name and font files never change: cache first
  if ((sameOrigin && url.pathname.includes('/assets/')) || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => keep(request, res))));
    return;
  }
  // everything else (the page, the font list, icons): the network first so updates arrive, the cache when offline
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((res) => keep(HOME, res)).catch(() => caches.match(HOME)));
    return;
  }
  event.respondWith(fetch(request).then((res) => keep(request, res)).catch(() => caches.match(request)));
});
