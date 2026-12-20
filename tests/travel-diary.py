"""Mobile browser test, including offline reload and the existing travel/map entry points."""
import base64, json, os, sys
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
photo=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJ0AAAAASUVORK5CYII=')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
 c.add_init_script('''localStorage.setItem('golfWelcomeSeen1','1'); if(!localStorage.getItem('golfExperience1')){
  localStorage.setItem('golfExperience1',JSON.stringify({profile:{id:'owner-test',name:'Test',hcp:23},courses:[],archive:[],round:null,life:[
   {kind:'visit',ownerId:'owner-test',club:'Golfpark Leipzig',country:'Deutschland',travelVisitId:'a',travelWhen:{precision:'day',value:'2026-02-20'},date:'2026-02-20'},
   {kind:'visit',ownerId:'owner-test',club:'Golfpark Leipzig',country:'Deutschland',travelVisitId:'b',travelWhen:{precision:'year',value:'2025'},date:''}
  ]}));
 }
''')
 page=c.new_page();page.set_default_timeout(13000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url);page.wait_for_function('navigator.serviceWorker.controller')
 snap='JSON.stringify([data.courses,data.archive,data.life,data.profile])'
 baseline=page.evaluate(snap)
 def travel():
  page.evaluate("openStats('world')")
  page.locator('#golfTravelTile').click()
  page.locator('#gtDiaryOpen').click()
  return page.locator('.gtd-dialog')
 d=travel();expect(d.get_by_text('Golfpark Leipzig',exact=True)).to_have_count(2)
 d.get_by_role('button',name='Erinnerung hinzufügen').first.click()
 d.get_by_label('Erlebnisse und Erinnerungen').fill('Runde mit Mama')
 d.get_by_label('Platz insgesamt').select_option('5')
 d.get_by_label('Grüns').select_option('4')
 d.get_by_label('Greenfee').fill('55.5')
 d.get_by_label('Währung').fill('EUR')
 d.get_by_label('Lieblingsbahn').fill('2')
 d.get_by_label('Bis zu 3 Fotos').set_input_files({'name':'visit.png','mimeType':'image/png','buffer':photo})
 expect(d.locator('.gtd-photos img')).to_be_visible()
 d.get_by_role('button',name='Eintrag speichern').click()
 expect(d.get_by_text('Runde mit Mama',exact=True)).to_be_visible()
 d.locator('[data-gtd-tab=rankings]').click()
 expect(d.get_by_text('Golfpark Leipzig · ★ 5 / 5',exact=False)).to_be_visible()
 d.locator('[data-gtd-tab=wishlist]').click()
 d.get_by_role('button',name='Wunschplatz hinzufügen').click()
 d.get_by_label('Golfplatz (Suche oder eigener Eintrag)').fill('Manual Links')
 d.get_by_label('Land oder Gebiet').fill('USA')
 d.get_by_text('Kartenposition (optional)',exact=True).click()
 d.get_by_label('Breitengrad').fill('25.8')
 d.get_by_label('Längengrad').fill('-80.2')
 d.get_by_role('button',name='Wunschplatz speichern').click()
 expect(d.get_by_text('Manual Links',exact=True)).to_be_visible()
 assert d.evaluate('n=>n.scrollWidth <= n.clientWidth+1')
 assert page.evaluate(snap)==baseline
 d.get_by_role('button',name='Schließen').click()
 page.locator('#golfTravelDialog').get_by_role('button',name='Schließen').click()
 page.locator('#golfWorldTile').click()
 world=page.locator('#golfTravelDialog')
 expect(world.locator('.gw-count')).to_have_text('1 Golfplatz')
 world.locator('[data-gw-catalog-mode]').select_option('wishlist')
 expect(world.locator('.gw-wish-marker')).to_be_visible()
 assert world.locator('.gw-flag').first.evaluate('n=>getComputedStyle(n).display==="none"')
 world.locator('.gw-wish-marker').click()
 expect(world.locator('.gw-pin-choices')).to_contain_text('★ Manual Links')
 world.locator('[data-gw-catalog-mode]').select_option('personal')
 expect(world.locator('.gw-count')).to_have_text('1 Golfplatz')
 c.set_offline(True);page.reload();d=travel()
 expect(d.get_by_text('Runde mit Mama',exact=True)).to_be_visible()
 d.get_by_role('button',name='Eintrag bearbeiten').click()
 expect(d.locator('.gtd-photos img')).to_be_visible()
 d.get_by_role('button',name='Abbrechen').click()
 d.get_by_role('button',name='Schließen').click()
 page.locator('#golfTravelDialog').get_by_role('button',name='Schließen').click()
 page.evaluate("document.documentElement.lang='en'")
 d=travel();expect(d.get_by_role('heading',name='My Golf Travel Diary')).to_be_visible()
 assert page.evaluate(snap)==baseline
 assert not errors, errors
 browser.close()
print('Travel diary: 320px, photo, historical and wish separation, map modes, offline reload, English, immutable existing data')
