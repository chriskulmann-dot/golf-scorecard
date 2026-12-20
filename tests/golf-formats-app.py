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

 def formats(en=False):
  page.evaluate("show('setup')")
  name='Other formats' if en else 'Weitere Spielformen'
  page.get_by_text(name,exact=True).click()
  page.locator('#golfFormatsEntry').click()
  return page.get_by_role('dialog')
 d=formats()
 d.get_by_role("button",name="+ Wettbewerb anlegen").click()
 d.get_by_label("Name des Wettbewerbs").fill("Match mit Alex")
 d.get_by_label("Golfplatz",exact=True).fill("Guavaberry")
 d.get_by_role("button",name="Guavaberry",exact=False).first.click()
 d.get_by_label("Lochzahl").select_option("9")
 d.get_by_label("Liganame (optional)").fill("Winterliga")
 d.get_by_role("group",name="Spieler 1",exact=True).get_by_label("Name").fill("Chris")
 d.get_by_role("group",name="Spieler 2",exact=True).get_by_label("Name").fill("Alex")
 for hole in range(5):
  d.get_by_label("Bahnergebnis",exact=True).select_option("a")
  if hole<4: d.get_by_role("button",name="Nächste Bahn").click()
 expect(d.get_by_text("Chris · 5 & 4")).to_be_visible()
 d.get_by_role("button",name="Wettbewerb speichern").click()
 expect(d.get_by_text("Privater Wettbewerb gespeichert.")).to_be_visible()
 d.get_by_text("Private Liga · Tabelle").click()
 expect(d.get_by_text("1. Chris · 3 Punkte · 1 gespielt")).to_be_visible()
 assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+2')
 close(d)
 with page.expect_download() as dl: page.evaluate('backup()')
 backup=json.loads(Path(dl.value.path()).read_text())
 assert len(backup['golfPersonalV1']['owner-fixture']['formats'])==1
 assert page.evaluate('JSON.stringify([data.courses,data.archive,data.life,data.profile,golfbagWHSData().categories])')==initial
 c.set_offline(True);page.reload()
 page.evaluate("document.documentElement.lang='en'")
 d=formats(True)
 expect(d.get_by_text("Match mit Alex ·")).to_be_visible()
 d.get_by_text("Match mit Alex ·").click()
 expect(d.get_by_text("Chris · 5 & 4")).to_be_visible()
 d.get_by_role("button",name="Edit result").click()
 expect(d.get_by_label("Golf course",exact=True)).to_have_value("Guavaberry Golf & Country Club")
 assert not errors,errors
 b.close()
 print('Phase 5: app entry, live search, 5 & 4, league ranking, backup, WHS invariance and offline passed')
