import argparse,time,json,tempfile,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
p=argparse.ArgumentParser();p.add_argument('repo');p.add_argument('--engine',default='chromium');p.add_argument('--url');p.add_argument('--fixtures',required=True);a=p.parse_args()
os.chdir(a.repo)
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);Thread(target=server.serve_forever,daemon=True).start()
url=a.url or f'http://127.0.0.1:{server.server_port}/'
fixture=Path(a.fixtures)
def out(name,**values):print(name,json.dumps(values),flush=True)
def snap(page): return page.evaluate("JSON.stringify([data.archive,data.courses,data.life,data.profile,data.gps])")
def open_catalog(page):
 if not page.locator('#courses').is_visible():
  page.locator('nav button[data-page=courses]').click()
 if page.locator('#csFind').get_attribute('aria-pressed')!='true':
  page.locator('#csFind').click()
 page.locator('#csWorld').click()
 host=page.locator('#opengcCatalog')
 host.wait_for()
 return host
def open_catalog_tools(page):
 if page.locator('#csCatalogTools').get_attribute('open') is None:
  page.locator('#csCatalogTools > summary').click()
def await_ready(page): expect(page.locator('#ogcStatus')).to_contain_text(re.compile(r'31[.,\s]?102'),timeout=90000)
def query(page,word,expected):
 start=time.perf_counter()
 page.locator('#ogcQuery').fill(word)
 expect(page.locator('#ogcResults .ogc-result').first).to_contain_text(expected,timeout=10000)
 return round((time.perf_counter()-start)*1000)
with sync_playwright() as w, tempfile.TemporaryDirectory() as prof:
 launch=getattr(w,a.engine).launch_persistent_context
 opts=dict(w.devices['Pixel 7' if a.engine=='chromium' else 'iPhone 13'])
 opts.pop('default_browser_type',None)
 if a.engine=='chromium' and os.environ.get('GOLFBAG_CHROMIUM'):opts.update(executable_path=os.environ['GOLFBAG_CHROMIUM'],args=['--no-sandbox','--enable-precise-memory-info'])
 ctx=launch(prof,**opts);page=ctx.pages[0];errors=[]
 page.on('pageerror',lambda x:errors.append(str(x)))
 ctx.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page.goto(url,wait_until='domcontentloaded')
 page.wait_for_function('navigator.serviceWorker.controller !== null',timeout=25000)
 host=open_catalog(page)
 before=snap(page)
 for f in ['opengc-courses-odbl-2026-12.json.gz','Golfbag_OpenGC_Offline_2026-12.json.gz']:
  start=time.perf_counter()
  open_catalog_tools(page)
  page.locator('#ogcFile').set_input_files(fixture/f)
  expect(page.locator('#ogcFile')).to_be_enabled(timeout=90000)
  await_ready(page)
  elapsed=round(1000*(time.perf_counter()-start))
  n=query(page,'Markkleeberg','Markkleeberg')
  m=query(page,'Tierra del Sol','Tierra del Sol')
  assert snap(page)==before
  out('import',file=f,ms=elapsed,search_ms=[n,m],js_heap=page.evaluate('performance.memory?.usedJSHeapSize || null'),storage=page.evaluate("navigator.storage?.estimate?.().catch(()=>null)"))
 page.locator('#ogcResults .ogc-result > summary').first.click()
 expect(page.locator('#ogcResults')).to_contain_text('ODbL')
 assert not errors,errors
 bad={'name':'bad.gz','mimeType':'application/gzip','buffer':b'invalid fixture'}
 open_catalog_tools(page)
 page.locator('#ogcFile').set_input_files(bad)
 expect(page.locator('#ogcFile')).to_be_enabled(timeout=30000)
 expect(page.locator('#ogcStatus')).to_contain_text(re.compile(r'unverändert|previous',re.I))
 query(page,'Markkleeberg','Markkleeberg')
 assert snap(page)==before
 out('malformed-import-preserves-catalog',engine=a.engine)
 ctx.close()
 ctx=launch(prof,**opts)
 if a.engine=='webkit' and not a.url: server.shutdown();server.server_close()
 else: ctx.set_offline(True)
 start=time.perf_counter()
 page=ctx.pages[0];page.goto(url,wait_until='domcontentloaded');open_catalog(page);await_ready(page)
 elapsed=round(1000*(time.perf_counter()-start));ms=query(page,'Artland','Artland')
 assert snap(page)==before
 out('restart-offline',engine=a.engine,ms=elapsed,search_ms=ms)
 if Path('golf-world-map.js').read_text().find('data-gw-catalog-mode')>=0:
  page.get_by_role('button',name=re.compile('^Home$|^Startseite$')).first.click()
  page.locator('.home-grid button').filter(has_text='Meine Golfwelt').click()
  page.locator('#golfWorldTile').click()
  page.locator('[data-map=world]').click()
  mode=page.locator('[data-gw-catalog-mode]')
  expect(mode).to_have_value('personal')
  start=time.perf_counter()
  mode.select_option('catalog')
  expect(page.locator('#golfTravelDialog')).to_contain_text('Platzlagen · keine Grünziele',timeout=30000)
  page.locator('.gw-catalog-layer > *').first.wait_for(state='attached')
  out('world-catalog-offline',engine=a.engine,ms=round((time.perf_counter()-start)*1000),markers=page.locator('.gw-catalog-layer > *').count(),text=page.locator('.gw-tip').all_text_contents())
  assert page.locator('.gw-catalog-layer > *').count() in range(1,601)
  mode.select_option('personal')
  expect(page.locator('.gw-catalog-layer > *')).to_have_count(0)
  assert snap(page)==before
 if Path('opengc-ui.js').read_text().find('Ausgewählte Abschläge speichern')>=0:
  page.locator('#golfTravelDialog').evaluate("(el)=>el.open&&el.close()")
  open_catalog(page)
  page.locator('#ogcQuery').fill('Artland'); page.wait_for_timeout(350)
  query(page,'Artland','Artland'); page.wait_for_timeout(250)
  course=page.locator('#ogcResults .ogc-result').first
  dialogs=[]
  page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()))
  def save(indices):
   course.locator(':scope > summary').click()
   boxes=course.get_by_role('checkbox')
   expect(boxes.first).to_be_visible()
   for idx in indices:
    ck=boxes.nth(idx)
    ck.evaluate("el=>el.scrollIntoView({block:'center'})")
    ck.check()
   course.get_by_role('button',name='Ausgewählte Abschläge speichern').click()
  base_courses=page.evaluate('JSON.stringify(data.courses)')
  save([0,1])
  saved=page.evaluate('data.courses')
  assert saved[:-2]==json.loads(base_courses)
  assert all(c['openGC']['attribution'] for c in saved[-2:])
  save([0])
  assert page.evaluate('data.courses')==saved
  assert 'Duplikat' in dialogs[-1]
  assert json.loads(snap(page))[0]==json.loads(before)[0]
  out('multitee-and-duplicate',engine=a.engine,tees=[c['tee'] for c in saved[-2:]])
 ctx.close()
