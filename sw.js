/* Keeps the scrapbook working without internet */
const V = 'scrapbook-v2';
const FILES = ["./", "index.html", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png", "css/app.css", "js/affirm.js", "js/boot.js", "js/companion.js", "js/core.js", "js/extras.js", "js/home.js", "js/icons.js", "js/page.js", "js/studio.js", "img/foot.webp", "img/hero.webp", "img/poster.webp", "img/sheet.webp", "img/st-flower-pink.webp", "img/st-frangipani.webp", "img/st-frangipani2.webp", "img/st-hibiscus.webp", "img/st-lavender2.webp", "img/st-shell.webp", "img/st-shell2.webp"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request).then(r => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
