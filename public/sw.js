// Offline support: keep the front page, the planner and its fonts, so both open in the workshop without a connection.
// Paths are relative to this file, so the app works from any folder.
// The build fills in CACHE and FILES (see vite.config.js): every version keeps all of its files from the
// first visit in a cache of its own, and the old version's cache is cleared once the new one takes over.
const CACHE = 'stitch-draft-dev';
const FILES = [];
const HOME = new URL('./', self.location).href;
const PLANNER = new URL('./planner.html', self.location).href;
const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './planner.html', './manifest.webmanifest', './icon.svg', ...FILES])));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  // fonts do not change between versions, so they move over from the old cache before it is cleared
  event.waitUntil(caches.open(CACHE).then(async (now) => {
    for (const name of await caches.keys()) {
      if (name === CACHE) continue;
      const old = await caches.open(name);
      for (const req of await old.keys()) {
        if (FONT.test(req.url) && !(await now.match(req))) await now.put(req, await old.match(req));
      }
      await caches.delete(name);
    }
  }));
  self.clients.claim();
});
// The page sends the font lists it loaded before this worker took over. Keep each list and its Latin font
// files (the ones this app's text uses), so the logos and labels look the same offline from the first visit.
self.addEventListener('message', (event) => {
  const lists = ((event.data && event.data.keep) || []).filter((u) => FONT.test(u));
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(lists.map(async (u) => {
    try {
      const res = await fetch(u);
      if (!res.ok) return;
      const css = await res.clone().text();
      await c.put(u, res);
      const files = new Set();
      for (const [face] of css.matchAll(/@font-face\s*{[^}]*}/g)) {
        const src = face.includes('U+0000-00FF') && face.match(/url\((['"]?)([^'")]+)\1\)/);
        if (src && FONT.test(src[2])) files.add(src[2]);
      }
      await Promise.all([...files].map((f) => c.match(f).then((hit) => hit || fetch(f).then((r) => { if (r.ok) return c.put(f, r); }))));
    } catch (e) { /* offline or blocked: the fonts are kept on a later visit instead */ }
  }))));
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
  if (!sameOrigin && !FONT.test(request.url)) return;
  // built files carry a content hash in their name and font files never change: cache first
  if ((sameOrigin && url.pathname.includes('/assets/')) || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => keep(request, res))));
    return;
  }
  // everything else (the page, the font list, icons): the network first so updates arrive, the cache when offline
  // each page is kept under its own address, without any #link or ?query, and falls back to the planner offline
  if (request.mode === 'navigate') {
    const page = url.pathname.endsWith('/planner.html') ? PLANNER : url.pathname.endsWith('/') || url.pathname.endsWith('/index.html') ? HOME : url.origin + url.pathname;
    event.respondWith(fetch(request).then((res) => keep(page, res)).catch(() => caches.match(page).then((hit) => hit || caches.match(PLANNER))));
    return;
  }
  event.respondWith(fetch(request).then((res) => keep(request, res)).catch(() => caches.match(request)));
});
