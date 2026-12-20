"""Characterize the Live cache update using an existing local 87-stroke round."""
import os, sys
from collections import Counter
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

new, old = map(os.path.abspath, sys.argv[1:3])
active = [old]
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs): super().__init__(*args,directory=active[0],**kwargs)
 def log_message(self,*args): pass
 def end_headers(self):
  self.send_header('Cache-Control','no-cache')
  super().end_headers()
server = ThreadingHTTPServer(('127.0.0.1',0), Handler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('GOLFBAG_CHROMIUM') or '/usr/bin/chromium',args=['--no-sandbox'])
 c=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=c.new_page()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 network=Counter()
 page.on('request',lambda r:network.update([r.url]))
 url=f'http://127.0.0.1:{server.server_port}/'
 page.goto(url);page.wait_for_function('navigator.serviceWorker.controller')
 page.wait_for_function("caches.keys().then(k=>k.includes('golf-experience-offline-101'))")
 assert page.evaluate("typeof GolfPersonal === 'undefined'")
 page.evaluate("""() => {
   const course=data.courses.find(c=>c.name==='La Estancia Golf Resort'&&c.tee==='Advanced');
   data.profile={id:'owner-upgrade',name:'Fixture',hcp:25.4};
   const round={c:course,ownerId:data.profile.id,player:'Fixture',date:'16.12.2026',hcp:25.4,ph:26,scores:[...Array(15).fill(5),4,4,4]};
   data.archive=[round];
   persist();
 }""")
 store="localStorage.getItem('golfExperience1')"
 before=page.evaluate(store)
 comparison="JSON.stringify([data.archive,data.courses,data.life,data.profile,golfbagWHSData()])"
 prior=page.evaluate(comparison)
 active[0]=new
 page.evaluate("""async()=>{
   const registration=await navigator.serviceWorker.getRegistration();
   const changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
   await registration.update();await changed;
 }""")
 page.wait_for_function("caches.keys().then(k=>k.includes('golf-experience-offline-102')&&!k.includes('golf-experience-offline-101'))")
 c.set_offline(True);page.reload()
 assert page.evaluate(store)==before
 assert page.evaluate(comparison)==prior
 assert page.evaluate("typeof GolfbagGPS === 'undefined'&&typeof GolfbagOpenGCCatalog === 'undefined'")
 page.evaluate("openStats('performance')")
 page.locator('#golfMissionsTile').click()
 modal=page.get_by_role('dialog')
 modal.get_by_role('button',name='Mission erstellen',exact=False).click()
 modal.get_by_label('Titel').fill('Unter 90')
 modal.get_by_label('Zielwert').fill('90')
 modal.get_by_role('button',name='Mission speichern').click()
 expect(modal).to_contain_text('Erreicht')
 expect(modal).to_contain_text('87')
 assert page.evaluate(comparison)==prior
 assert not any('/gps-ui.js' in u or '/opengc-worker.js' in u for u in network)
 assert not errors,errors
 browser.close()
 print('101 → 102 cache update: exact legacy data and WHS unchanged, 87-shot mission awarded offline; no GPS or OpenGC')
