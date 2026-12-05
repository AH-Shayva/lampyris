const CACHE = 'lampyris-v1'
// skipWaiting, maj immédiate
self.addEventListener('install', (e) => { self.skipWaiting() })
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', (e) => {
  const d = e.data
  if (!d || d.type !== 'precache' || !Array.isArray(d.urls)) return
  // même origine, 200 max
  const urls = d.urls.filter((u) => typeof u === 'string' && u.startsWith(location.origin)).slice(0, 200)
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))))
})
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  // page, réseau puis cache
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(CACHE).then((x) => x.put('./', c)); return res }).catch(() => caches.match('./', { ignoreVary: true }).then((m) => m || Response.error())))
    return
  }
  // fichiers, cache puis maj en fond
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(r, { ignoreVary: true })
    const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res }).catch(() => hit || Response.error())
    return hit || net
  }))
})
