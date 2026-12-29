// 有網路就拿最新版；沒網路或太慢就用上次存的，所以離線也能開
const C = 'health-diary-1', FILES = ['./', 'app.js', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('health-diary-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  const net = fetch(e.request).then(async r => { if (r.ok) await (await caches.open(C)).put(key, r.clone()); return r; });
  e.respondWith((async () => {
    const old = await (await caches.open(C)).match(key);
    if (!old) return net;
    return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 2500))]);
  })());
  e.waitUntil(net.catch(() => {}));
});
