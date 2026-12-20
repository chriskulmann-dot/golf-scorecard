"""Browser smoke test. Optionally serve old build before checking the updated cache."""
import os,sys,json
from urllib.parse import urlparse,parse_qs
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
root=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.')
old=os.path.abspath(sys.argv[2]) if len(sys.argv)>2 else None
active=[old or root]
class Quiet(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=active[0],**kwargs)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
 opts={}
 if os.environ.get('GOLFBAG_CHROMIUM'):
  opts=dict(executable_path=os.environ['GOLFBAG_CHROMIUM'],args=['--no-sandbox'])
 browser=p.chromium.launch(**opts)
 c=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=c.new_page();page.set_default_timeout(12000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url);page.wait_for_function('navigator.serviceWorker.controller!==null')
 before="JSON.stringify([data.courses,data.archive,data.life,data.profile,data.placeRules])"
 baseline=page.evaluate(before)
 if old:
  page.evaluate("persist()")
  stored=page.evaluate("localStorage.getItem('golfExperience1')")
  active[0]=root
  page.evaluate("(async()=>{const r=await navigator.serviceWorker.getRegistration();const changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));await r.update();await changed;})()")
  page.wait_for_function("caches.keys().then(k=>k.includes('golf-experience-offline-101')&&!k.includes('golf-experience-offline-100'))")
  page.reload()
  assert page.evaluate("localStorage.getItem('golfExperience1')")==stored
 assert page.evaluate(before)==baseline
 c.route('https://golfbag-api.chriskulmann.workers.dev/**',lambda route:route.fulfill(json={'courses':[{'id':1,'club_name':'Fixture Links','course_name':'Fixture Links','location':{'city':'Berlin','country':'Germany'}}]}) if parse_qs(urlparse(route.request.url).query).get('q')==['Fixture'] else route.abort())
 enter=lambda:page.locator('nav button[data-page=courses]').click()
 def visible(id):expect(page.locator('#'+id)).to_be_visible()
 def hidden(*ids):
  for id in ids:expect(page.locator('#'+id)).to_be_hidden()
 enter()
 visible('apiGolfQuery');hidden('apiGolfSearch','csEditor','gpm-entry');assert page.locator('#opengcCatalog,#gpsManagement').count()==0
 assert page.locator('#courses').evaluate('n=>n.scrollWidth <= n.clientWidth+1')
 page.locator('#apiGolfQuery').fill('Guavaberry')
 result=page.locator('#apiGolfResults details').filter(has_text='Guavaberry')
 expect(result).to_be_visible()
 result.locator('summary').click();result.get_by_role('button').first.click()
 visible('csEditor');visible('editTeeLabel')
 expect(page.locator('#cn')).to_have_value('Guavaberry Golf & Country Club')
 page.locator('#csNew').click();expect(page.locator('#cn')).to_have_value('')
 page.locator('#csTools > summary').click();visible('gpm-entry');visible('gpm-missing-entry')
 page.locator('#gpm-entry').click()
 dialog=page.get_by_role('dialog').filter(has_text='Zentrale Golfplatzbearbeitung')
 expect(dialog).to_be_visible();dialog.get_by_role('button',name='Schließen').first.click()
 page.locator('#csFind').click();page.locator('#csWorld').click();visible('apiGolfSearch');hidden('localGolfSearch','csEditor')
 expect(page.locator('#apiGolfQuery')).to_have_value('Guavaberry')
 page.locator('#apiGolfQuery').fill('Fixture');page.locator('#apiGolfSearch').click()
 expect(page.locator('#apiGolfResults')).to_contain_text('Fixture Links')
 page.locator('#csMine').click()
 expect(page.locator('#apiGolfStatus')).to_contain_text('Kein gespeicherter Platz')
 page.evaluate("document.documentElement.lang='en'")
 expect(page.locator('#csFind')).to_have_text('Search')
 expect(page.locator('#csWorld')).to_have_text('Worldwide online')
 assert page.evaluate(before)==baseline
 c.set_offline(True);page.reload();enter()
 page.locator('#apiGolfQuery').fill('Guavaberry');expect(result).to_be_visible()
 assert page.evaluate(before)==baseline and not errors,errors
 print('320 px; old-cache upgrade without data changes; search with mocked online response; editor, map tools, English, offline: passed')
