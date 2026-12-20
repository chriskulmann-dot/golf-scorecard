"""Browser smoke test for the course-search workspace. Playwright + Chromium."""
import os,sys,json
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
 opts={}
 if os.environ.get('GOLFBAG_CHROMIUM'):
  opts=dict(executable_path=os.environ['GOLFBAG_CHROMIUM'],args=['--no-sandbox'])
 b=p.chromium.launch(**opts)
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=c.new_page();page.set_default_timeout(12000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url);page.wait_for_function('navigator.serviceWorker.controller!==null')
 snapshot="JSON.stringify([data.courses,data.archive,data.life,data.profile,data.gps])"
 initial=page.evaluate(snapshot)
 def enter():page.locator('nav button[data-page=courses]').click()
 def visible(id):expect(page.locator('#'+id)).to_be_visible()
 def hidden(*ids):
  for id in ids:expect(page.locator('#'+id)).to_be_hidden()
 enter();visible('apiGolfQuery');hidden('ogcQuery','csEditor','gpm-entry','gpsManagement','apiGolfSearch')
 assert page.locator('#courses input[type=search]:visible').count()==1
 expect(page.locator('#courses h2')).to_have_text('Platzsuche')
 assert page.locator('#courses').evaluate('n=>n.scrollWidth <= n.clientWidth+1')
 if os.environ.get('GOLFBAG_SEARCH_SCREENSHOT'):
  page.screenshot(path=os.environ['GOLFBAG_SEARCH_SCREENSHOT'])
 page.locator('#apiGolfQuery').fill('Guavaberry')
 result=page.locator('#apiGolfResults details').filter(has_text='Guavaberry')
 expect(result).to_be_visible()
 result.locator('summary').click()
 result.get_by_role('button').first.click()
 visible('csEditor');visible('editTeeLabel')
 expect(page.locator('#cn')).to_have_value('Guavaberry Golf & Country Club')
 page.locator('#csNew').click();expect(page.locator('#cn')).to_have_value('')
 page.locator('#csTools > summary').click();visible('gpm-entry');visible('gpsManagement');visible('gpm-missing-entry')
 page.locator('#gpm-entry').click()
 dialog=page.get_by_role('dialog').filter(has_text='Zentrale Golfplatzbearbeitung')
 expect(dialog).to_be_visible()
 dialog.get_by_role('button',name='Schließen').first.click()
 page.locator('#csFind').click();page.locator('#csWorld').click()
 visible('ogcQuery');hidden('apiGolfQuery','csEditor')
 expect(page.locator('#ogcQuery')).to_have_value('Guavaberry')
 initial_catalog=Path(os.environ['GOLFBAG_OPEN_GC']) if os.environ.get('GOLFBAG_OPEN_GC') else None
 if initial_catalog:
  page.locator('#ogcFile').set_input_files(initial_catalog)
  expect(page.locator('#ogcStatus')).to_contain_text('31.102',timeout=45000)
  hidden('ogcFile')
  page.locator('#ogcQuery').fill('Skyway')
  expect(page.locator('#ogcResults')).to_contain_text('Lincoln Park West')
  expect(page.locator('#ogcResults')).to_contain_text('9 Loch')
  hidden('csCatalogPages')
  page.locator('#csCatalogFilters > summary').click();visible('ogcCountry')
 page.evaluate("document.documentElement.lang='en'")
 expect(page.locator('#csFind')).to_have_text('Find courses')
 expect(page.locator('#csWorld')).to_have_text('Offline catalog')
 assert page.evaluate(snapshot)==initial
 c.set_offline(True);page.reload();enter();page.locator('#apiGolfQuery').fill('Guavaberry')
 expect(result).to_be_visible()
 if initial_catalog:
  page.locator('#csWorld').click()
  expect(page.locator('#ogcStatus')).to_contain_text('31.102',timeout=30000)
  page.locator('#ogcQuery').fill('Artland')
  expect(page.locator('#ogcResults')).to_contain_text('Artland')
 assert page.evaluate(snapshot)==initial
 assert not errors,errors
 print('Mobile 320 px: local and worldwide search, edit/create, map tools, English, offline and unchanged records verified.')
 b.close()
