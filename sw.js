/* Keeps the scrapbook working without internet */
const V = 'scrapbook-v5';
const FILES = ["./", "index.html", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png", "css/app.css", "js/affirm.js", "js/boot.js", "js/companion.js", "js/core.js", "js/extras.js", "js/home.js", "js/icons.js", "js/inbox.js", "js/magic.js", "pair.html", "js/page.js", "js/studio.js", "img/foot.webp", "img/hero.webp", "img/poster.webp", "img/sheet.webp", "img/st-flower-pink.webp", "img/st-frangipani.webp", "img/st-frangipani2.webp", "img/st-hibiscus.webp", "img/st-lavender2.webp", "img/st-shell.webp", "img/st-shell2.webp"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("scrapbook-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
/* Things shared to the scrapbook from another app wait here, on this device, until the scrapbook opens and collects them. */
function keepShare(item) { return new Promise((res, rej) => { const r = indexedDB.open('my-scrapbook-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { autoIncrement: true }); r.onerror = () => rej(r.error); r.onsuccess = () => { const tx = r.result.transaction('items', 'readwrite'); tx.objectStore('items').add(item); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = tx.onabort = () => rej(tx.error); }; }); }
self.addEventListener('fetch', e => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try { const f = await e.request.formData(); const str = k => { const v = f.get(k); return typeof v === 'string' ? v : ''; };
        await keepShare({ title: str('title'), text: str('text'), url: str('url'), files: f.getAll('files').filter(x => x && typeof x !== 'string'), at: Date.now() }); } catch (err) { /* open the scrapbook anyway */ }
      return Response.redirect('./?shared=' + Date.now() + '#inbox', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).pathname.includes('/transfers/')) { e.respondWith(fetch(e.request, { cache: 'no-store' })); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request).then(r => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

