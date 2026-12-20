"""Mobile Playwright: open Golfjahr from Meine Golfwelt, inspect periods and share exports offline."""
import json, os, sys
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
course={"name":"Test Links","country":"Germany","tee":"White","cr":71.1,"slope":118,"pars":[4]*18,"idx":list(range(1,19))}
rounds=[{"c":course,"ownerId":"year-test","player":"Test","ph":24,"hcp":22,"date":date,"scores":[shots]*18} for date,shots in [('2025-02-20',5),('2026-03-20',4)]]
state={"profile":{"id":"year-test","name":"Test","hcp":22},"courses":[course],"archive":rounds,"round":None,"life":[],"arubaScorecard20261206":True}
with sync_playwright() as p:
 opts=dict(executable_path=os.environ['GOLFBAG_CHROMIUM'],args=['--no-sandbox']) if os.environ.get('GOLFBAG_CHROMIUM') else {}
 b=p.chromium.launch(**opts)
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}},accept_downloads=True)
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1'); if(!localStorage.getItem('golfExperience1'))localStorage.setItem('golfExperience1',"+json.dumps(json.dumps(state))+");")
 page=c.new_page();page.set_default_timeout(16000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url)
 page.wait_for_function('navigator.serviceWorker.controller!==null')
 data_before=page.evaluate("localStorage.getItem('golfExperience1')")
 def enter():
  page.get_by_role('button',name='Meine Golfwelt',exact=False).filter(has_text='Meine Golfwelt').first.click()
  page.locator('#golfYearTile').click()
  return page.get_by_role('dialog').filter(has_text='Mein Golfjahr')
 d=enter();expect(d).to_be_visible()
 expect(d.get_by_text('Vergleich zum Vorjahr')).to_be_visible()
 year=d.get_by_label('Zeitraum auswählen')
 year.select_option('2025')
 expect(d.get_by_role('heading',name='2025 · Mein Golfjahr')).to_be_visible()
 year.select_option('custom')
 d.get_by_label('Von',exact=True).fill('2026-03-01')
 d.get_by_label('Bis',exact=True).fill('2026-03-31')
 d.get_by_role('button',name='Zeitraum anzeigen').click()
 expect(d.locator('.gy-grid').nth(1).get_by_text('72',exact=True)).to_be_visible()
 assert d.locator('.gy-map path[data-region=DE]').get_attribute('fill')=='#88d6c7'
 assert d.locator('.gy-root').evaluate('n=>n.scrollWidth <= n.clientWidth+1')
 for ext,label,signature in [('png','Bild herunterladen',b'\x89PNG'),('pdf','PDF herunterladen',b'%PDF')]:
  with page.expect_download() as dw: d.get_by_role('button',name=label).click()
  download=dw.value
  assert download.suggested_filename.endswith('.'+ext)
  assert Path(download.path()).read_bytes().startswith(signature)
  if ext=='pdf' and os.environ.get('GOLFBAG_YEAR_TEST_PDF'):
   download.save_as(os.environ['GOLFBAG_YEAR_TEST_PDF'])
 d.get_by_role('button',name='Schließen').click()
 page.evaluate("document.documentElement.lang='en'")
 expect(page.locator('#golfYearTile')).to_contain_text('My golf year')
 page.locator('#golfYearTile').click()
 expect(page.get_by_text('Previous-year comparison')).to_be_visible()
 c.set_offline(True);page.reload()
 d=enter();expect(d.locator('.gy-map')).to_be_visible()
 assert page.evaluate("localStorage.getItem('golfExperience1')")==data_before
 assert not errors,errors
 print('Golfjahr: app entry, German and English, historic year, custom interval, prior year, map, PNG/PDF, offline reload and unchanged data verified (320 px Chromium).')
 b.close()
