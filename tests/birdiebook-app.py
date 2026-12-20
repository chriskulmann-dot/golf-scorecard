"""Phone-sized real Chromium test, including setup, backup and offline reload."""
import base64, json, os, sys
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

 d=open_stats('golfBirdiebookTile')
 d.get_by_role('searchbox').fill('Guavaberry')
 d.locator('.bb-suggestions button').first.click()
 expect(d).to_contain_text('Persönliche Bestleistung')
 d.get_by_text('Archivierte Scorekarten',exact=True).click()
 d.get_by_role('button',name='Bestleistung ansehen').click()
 expect(page.locator('#archiveView')).to_be_visible()
 d=open_stats('golfBirdiebookTile')
 d.get_by_role('searchbox').fill('Guavaberry')
 d.locator('.bb-suggestions button').first.click()
 d.locator('textarea').first.fill('Links vom Bunker bleiben')
 photo=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJ0AAAAASUVORK5CYII=')
 d.locator('input[type=file]').set_input_files({'name':'hole.png','mimeType':'image/png','buffer':photo})
 expect(d.locator('.bb-photos img')).to_be_visible()
 d.get_by_role('button',name='Bahnnotizen speichern').click()
 expect(d.locator('.bb-status')).to_have_text('Gespeichert.')
 d.get_by_label('Bahn wählen').select_option('2')
 expect(d.locator('textarea').first).to_have_value('')
 close(d)
 with page.expect_download() as dl: page.evaluate('backup()')
 backup=json.loads(Path(dl.value.path()).read_text())
 assert backup['golfPersonalV1']['owner-fixture']['birdiebook'][0]['photos'][0].startswith('data:image/jpeg')
 assert page.evaluate('JSON.stringify([data.courses,data.archive,data.life,data.profile,golfbagWHSData().categories])')==initial
 c.set_offline(True);page.reload()
 d=open_stats('golfBirdiebookTile')
 d.get_by_role('searchbox').fill('Guavaberry')
 d.locator('.bb-suggestions button').first.click()
 expect(d.locator('textarea').first).to_have_value('Links vom Bunker bleiben')
 expect(d.locator('.bb-photos img')).to_be_visible()
 assert not errors,errors
 b.close()
 print('Phase 2: Birdiebook actual app entry, archive, photo, layout isolation, backup and offline passed')
