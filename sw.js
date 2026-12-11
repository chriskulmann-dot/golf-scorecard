const CACHE = 'golf-experience-offline-77';
const ASSETS = ['./', './index.html', './manifest.json', './icon.png', './whs-engine.js', './whs-ui.js', './whs-form.js', './round-types.js', './whs-scorecard.js', './gps-engine.js', './gps-catalog.js', './gps-store.js', './gps-osm.js', './gps-la-estancia-do.json', './gps-ui.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(url => new Request(url, {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('golf-experience-offline-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if(new URL(req.url).searchParams.has('__connection_check')) { e.respondWith(fetch(req, {cache:'no-store'}).catch(() => new Response(null,{status:503}))); return; }
  if(req.mode === 'navigate') {
    const refresh = fetch(req, {cache:'no-cache'}).then(async r => {
      if(r.ok) { const c = await caches.open(CACHE); await c.put(req,r.clone()); }
      return r;
    }).catch(() => null);
    e.waitUntil(refresh.then(() => {}));
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      return (await c.match(req)) || (await c.match('./index.html')) || (await refresh) || Response.error();
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if(hit) return hit;
    try { const r = await fetch(req); if(r.ok) await c.put(req,r.clone()); return r; }
    catch { return Response.error(); }
  })());
});
