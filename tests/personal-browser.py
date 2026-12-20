"""Phone-sized real Chromium test, including setup, backup and offline reload."""
import json, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':780}},accept_downloads=True)
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=c.new_page()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('dialog',lambda d:d.accept())
 url=f'http://127.0.0.1:{server.server_port}/'
 page.goto(url)
 expect(page.locator('#home')).to_be_visible()
 page.evaluate("""()=>{const c={...data.courses[0],country:'Dominikanische Republik',location:'Juan Dolio'};
  const r={c,date:'2026-12-01',player:'Fixture',ownerId:'owner-fixture',hcp:25,ph:25,scores:[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4]};
  const guests={...r,ownerId:'other',scores:Array(18).fill(1)};
  localStorage.setItem('golfExperience1',JSON.stringify({...data,archive:[{...r,guests:[guests]}],life:[],profile:{name:'Fixture',id:'owner-fixture',hcp:25}}));
 }""")
 page.reload()
 page.wait_for_function('navigator.serviceWorker.controller!==null')
 initial=page.evaluate('JSON.stringify([data.courses,data.archive,data.life,data.profile,golfbagWHSData().categories])')
 def open_stats(tile):
  page.evaluate("openStats('performance')")
  page.locator('#'+tile).click()
  dialog=page.get_by_role('dialog')
  expect(dialog).to_be_visible()
  assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+2')
  return dialog
 def close(dialog): dialog.get_by_role('button',name='Schließen',exact=True).click()
 d=open_stats('golfWeaknessTile')
 expect(d.locator('.gw-grid button')).to_have_count(18)
 d.get_by_role('searchbox').fill('Juan Dolio')
 d.locator('.gw-suggestions button').click()
 d.locator('.gw-grid button').nth(2).click()
 expect(d).to_contain_text('Bahn 3 · Par 5')
 expect(d).to_contain_text('noch nicht genug')
 close(d)
 d=open_stats('golfMissionsTile')
 d.get_by_text('Mission erstellen',exact=False).click()
 d.get_by_label('Titel').fill('Unter hundert')
 d.get_by_role('button',name='Mission speichern').click()
 expect(d).to_contain_text('Unter hundert')
 expect(d).to_contain_text('Erreicht')
 d.get_by_role('button',name='Bearbeiten: Unter hundert').click()
 d.get_by_label('Titel').fill('Unter hundert, erster Meilenstein')
 d.get_by_role('button',name='Mission speichern').click()
 expect(d).to_contain_text('erster Meilenstein')
 close(d)
 saved=page.evaluate('JSON.stringify(data.golfPersonalV1)')
 assert page.evaluate('JSON.stringify([data.courses,data.archive,data.life,data.profile,golfbagWHSData().categories])')==initial
 with page.expect_download() as dl:
  page.evaluate('backup()')
 backup=json.loads(Path(dl.value.path()).read_text())
 assert backup['golfPersonalV1']['owner-fixture']['missions'][0]['title'].endswith('Meilenstein')
 backup.pop('golfPersonalV1')
 def restore(payload):
  page.evaluate('''async raw=>restore({files:[new File([raw],"backup.json",{type:"application/json"})]})''',json.dumps(payload))
 restore(backup)
 assert page.evaluate('JSON.stringify(data.golfPersonalV1)')==saved
 restore({**backup,'golfPersonalV1':{'owner-fixture':{'missions':'bad'}}})
 assert page.evaluate('JSON.stringify(data.golfPersonalV1)')==saved
 c.set_offline(True);page.reload()
 d=open_stats('golfMissionsTile')
 expect(d).to_contain_text('erster Meilenstein')
 close(d)
 page.evaluate("document.documentElement.lang='en'")
 d=open_stats('golfWeaknessTile')
 expect(d.get_by_role('heading',name='Hole-by-hole analysis')).to_be_visible()
 assert not errors,errors
 b.close()
 print('Phase 1: mobile, own rounds only, edit, backup / legacy / invalid, offline and English passed')
