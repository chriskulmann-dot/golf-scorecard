const CACHE = 'golf-experience-offline-133-fairway-preview';
const ASSETS = ['./golf-fairway.js','./golf-fairway.css','./golf-image-frames.js','./golf-image-frames.css','./', './index.html','./golf-guest.css','./golf-guest.js','./golf-demo.js','./golf-sun.js','./golf-sun.css','./golf-tabular.js','./golf-data-export.js','./golf-data-bridge.js','./golf-privacy.js','./golf-privacy.css','./golf-safe-backup.js','./golf-safe-backup.css','./golf-year.js','./golf-year.css','./golf-demo.css','./golf-demo-seed.js','./golf-demo-photos.js', './manifest.json', './icon.png', './whs-engine.js', './golf-achievement-sort.js', './whs-ui.js', './hcp-trend.js', './hcp-trend.css', './golf-travel-stats.js', './golf-travel-visit.js', './golf-travel.js','./golf-photo-visit.js', './golf-travel.css', './golf-world-map.css', './golf-world-map.js', './golf-world-pins.js', './world-course-locations.json', './golf-place-admin.js', './golf-place-admin.css', './golf-played-courses.js', './golf-played-courses.css', './golf-travel-maps.js', './golf-travel-map-sources.html', './whs-form.js', './dgv-card.js', './dgv-card-ui.js', './dgv-card-assets.js', './dgv-card.css', './round-types.js', './whs-scorecard.js', './gps-engine.js', './gps-catalog.js', './gps-store.js', './gps-osm.js', './gps-la-estancia-do.json', './gps-ui.js', './golf-clubs-caddie.js', './opengc-core.js', './opengc-worker.js','./opengc-worker.js?demo=1', './opengc-ui.js', './golf-course-search.js', './golf-course-search.css', './golf-personal.js', './golf-personal.css', './golf-weakness.js', './golf-weakness.css', './golf-missions.js', './golf-missions.css', './golf-birdiebook.js', './golf-birdiebook.css', './golf-travel-diary.js', './golf-travel-diary.css', './golf-shot-stats.js', './golf-shot-stats.css', './golf-personal-clubs.js', './golf-personal-clubs.css', './golf-formats.js', './golf-formats.css'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(url => new Request(url, {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('golf-experience-offline-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const DGV_INBOX='golfbag-dgv-share-v1',DGV_TOOLS='golfbag-dgv-tools-v1';
const dgvScope=new URL(self.registration.scope);
const dgvPath=name=>new URL(name,dgvScope).pathname;
async function receiveDgv(req){
  const dest=new URL(dgvScope);
  try{
    const len=Number(req.headers.get('content-length'));
    if(len>20_100_000)throw Error('size');
    const data=await req.formData(),files=data.getAll('scorecard');
    if(files.length!==1||!(files[0] instanceof File)||!files[0].size||files[0].size>20_000_000)throw Error('file');
    const file=files[0],bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
    const type=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?'image/png':
      bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':
      String.fromCharCode(...bytes.slice(0,5))==='%PDF-'?'application/pdf':null;
    if(!type)throw Error('type');
    const inbox=await caches.open(DGV_INBOX),now=Date.now();
    for(const key of await inbox.keys()){
      const stamp=Number(new URL(key.url).searchParams.get('t'));
      if(!stamp||now-stamp>3600000)await inbox.delete(key);
    }
    const id=now+'-'+crypto.randomUUID();
    const key=new URL('__dgv_inbox/'+id,dgvScope);key.searchParams.set('t',String(now));
    await inbox.put(key,new Response(file,{headers:{'Content-Type':type,'X-Filename':encodeURIComponent(file.name.slice(0,180))}}));
    dest.searchParams.set('dgv-file',id);
  }catch{dest.searchParams.set('dgv-file','error');}
  return Response.redirect(dest.href,303);
}
self.addEventListener('fetch', e => {
  const req = e.request;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(req.method==='POST'&&url.pathname===dgvPath('__dgv_share')){e.respondWith(receiveDgv(req));return;}
  if(req.method!=='GET')return;
  if(url.pathname.startsWith(dgvPath('__dgv_tools/'))){
    e.respondWith(caches.open(DGV_TOOLS).then(c=>c.match(req)).then(hit=>hit||new Response(null,{status:503})));return;
  }
  if(url.pathname.startsWith(dgvPath('__dgv_inbox/'))){e.respondWith(new Response(null,{status:404}));return;}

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
