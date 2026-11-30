/* Service worker sederhana untuk Presensi & HRIS Pro.
   Letakkan sw.js di folder yang sama dengan index.html (hosting statis: GitHub Pages / Netlify / Vercel / dsb).
   - Data API (Apps Script) TIDAK pernah di-cache: selalu langsung ke jaringan.
   - Halaman & aset CDN: stale-while-revalidate, sehingga aplikasi terbuka cepat dan tetap tampil saat sinyal buruk. */
const VER = 'hris-pro-v1';
const API_HOSTS = ['script.google.com', 'script.googleusercontent.com', 'googleusercontent.com'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (API_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  e.respondWith(
    caches.open(VER).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: false });
      const net = fetch(req)
        .then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {}); return res; })
        .catch(() => hit);
      return hit || net;
    })
  );
});
