from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import json,os
root=Path(os.environ.get('GOLF_REPO','.'))
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
def tee(n,id,cr,slope):
 return dict(id=id,name=id,units='yards',cr=cr,slope=slope,numbers=list(range(1,n+1)),pars=[4]*n,idx=list(range(1,n+1)),lengths=[340]*n,variants=[dict(audience='men',cr=cr,slope=slope,eligible=False)])
db=dict(schema='golfbag-opengc-v1',exportedAt='2026-12-01T00:00:00.000Z',license=dict(notice='ODbL fixture'),credits=[dict(license='ODbL-1.0',label='Synthetic only',attributionUrl='https://www.opengc.net/')],courses=[
 dict(id='ronly',clubId='ronly',name='Fixture True Nine',club='Fixture True Nine',country='Germany',city='Test Location',holes=9,credit=0,tees=[tee(9,'Valid Rated Tee',35.5,115),tee(9,'Full Rating Must Not Import',71,118),tee(8,'Missing Hole Must Not Import',36,112)]),
])
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root)) as server:
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  ctx=b.new_context(viewport={'width':320,'height':640},is_mobile=True,has_touch=True)
  ctx.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
  p=ctx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)));dialogs=[];p.on('dialog',lambda d:(dialogs.append(d.message),d.accept()))
  p.goto('http://127.0.0.1:'+str(server.server_port)+'/');p.set_default_timeout(5500)
  p.evaluate("show('courses')");p.locator('#csWorld').click()
  expect(p.locator('#opengcCatalog')).to_be_visible()
  if p.locator('#csCatalogTools').get_attribute('open') is None:p.locator('#csCatalogTools > summary').click()
  p.locator('#ogcFile').set_input_files({'name':'fixture.json','mimeType':'application/json','buffer':json.dumps(db).encode()})
  expect(p.locator('#ogcStatus')).to_contain_text('1 Einträge')
  p.locator('#ogcQuery').fill('Fixture True Nine')
  e=p.locator('#ogcResults .ogc-result').first;e.locator('summary').click()
  assert e.get_by_role('checkbox').count()==1
  before=p.evaluate('JSON.stringify(data.courses)')
  e.get_by_role('checkbox').check()
  e.get_by_role('button',name='Ausgewählte Abschläge speichern').click()
  card=p.evaluate('data.courses.at(-1)')
  assert card['holeCount']==9 and len(card['pars'])==9 and card['cr']==35.5 and card['slope']==115 and card['openGC']['attribution']['label']=='Synthetic only'
  assert p.evaluate('JSON.stringify(data.courses.slice(0,-1))')==before
  assert 'coords' not in card and 'gps' not in card and not errs,errs
  print('OpenGC app: catalog import with old eligible:false, lone validated nine-hole tee saved, missing holes and eighteen-hole rating rejected, attribution intact, no unrelated course changes.')
