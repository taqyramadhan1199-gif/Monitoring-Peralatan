// Service worker: menyimpan tampilan agar aplikasi cepat terbuka.
// Data (api) selalu diambil langsung dari server, tidak pernah disimpan di cache.
const CACHE = 'stamet-ops-v23';
const SHELL = ['./', 'css/style.css?v=20261202d', 'js/app.js?v=20261202d', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\/api(\.php)?$/.test(u.pathname)) return;
  // utamakan versi terbaru dari server; pakai cache hanya jika server tidak terjangkau
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
