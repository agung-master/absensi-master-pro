/* Service worker Presensi & HRIS Pro.
   - API Apps Script TIDAK pernah di-cache (langsung ke jaringan).
   - Halaman (navigasi): network-first dengan batas waktu 3 dtk lalu fallback cache -> versi baru selalu terambil, tetap terbuka saat sinyal buruk.
   - Aset CDN/statis: stale-while-revalidate, update cache dijamin selesai lewat waitUntil.
   Ubah VER setiap deploy besar agar cache lama dibuang. */
const VER = 'hris-pro-v3';
const API_HOSTS = ['script.google.com', 'script.googleusercontent.com', 'googleusercontent.com', 'nominatim.openstreetmap.org'];
const NAV_TIMEOUT_MS = 3000;
const SHELL = ['./'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VER)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheable(res) {
  return res && res.status !== 206 && (res.ok || res.type === 'opaque');
}
function store(req, res) {
  if (!cacheable(res)) return Promise.resolve();
  const copy = res.clone();
  return caches.open(VER).then((c) => c.put(req, copy)).catch(() => {});
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (API_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) return;
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VER);
      const net = fetch(req).then((res) => { e.waitUntil(store(req, res)); return res; });
      try {
        return await Promise.race([
          net,
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NAV_TIMEOUT_MS))
        ]);
      } catch (err) {
        const hit = (await cache.match(req)) || (await cache.match('./'));
        if (hit) { net.catch(() => {}); return hit; }
        try { return await net; } catch (e2) { return Response.error(); }
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => { e.waitUntil(store(req, res)); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    try { return await net; } catch (err) { return Response.error(); }
  })());
});
