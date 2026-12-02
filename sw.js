// Hadopsalm service worker. build.mjs stamps VERSION and PRECACHE. Scope-relative, so it works under any base path.
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `hadopsalm-${VERSION}`;
const scope = self.registration.scope;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((p) => new Request(new URL(p, scope).href, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('hadopsalm-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match(new URL('./', scope).href)));
    return;
  }
  // Code (html, css, js, json) is network-first so a deploy shows up on the next open; fonts and images are cache-first.
  const staticAsset = /\.(woff2?|png|jpe?g|webp|svg|ico)$/i.test(new URL(request.url).pathname);
  const store = (r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(request, c)); } return r; };
  if (staticAsset) e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(store)));
  else e.respondWith(fetch(request, { cache: 'no-cache' }).then(store).catch(() => caches.match(request)));
});
