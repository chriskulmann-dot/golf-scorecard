"""Narrow Chromium browser integration test for clubs/caddie against the Probe app.
Isolated adapter avoids needing the app shell integration to run this test."""
import json
import os
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

os.chdir(Path(__file__).resolve().parent.parent)
class LocalServer(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),LocalServer)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('GOLFBAG_CHROMIUM') or '/usr/bin/chromium',args=['--no-sandbox'])
 context=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':730}},permissions=['geolocation'],geolocation={'latitude':51.25,'longitude':12.37,'accuracy':3})
 context.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=context.new_page()
 page.set_default_timeout(8000)
 page.goto(url)
 page.wait_for_function('navigator.serviceWorker.controller')
 context.set_offline(True)
 page.reload()
 page.evaluate("data.profile={id:'owner-test',name:'Mobile Fixture',hcp:18}; persist(); openStats('performance')")
 page.locator('#golfClubsTile').click()
 block=page.get_by_role('dialog')
 page.get_by_role('button',name='Schläger hinzufügen').click()
 block.get_by_label('Hersteller (optional)').fill('Testmarke')
 block.get_by_label('Modell oder Bezeichnung').fill('Testschläger')
 block.get_by_label('Loft in ° (optional)').fill('10,5')
 block.get_by_label('Eigener Richtwert (m)').fill('220')
 block.get_by_role('button',name='Speichern',exact=True).click()
 expect(block).to_contain_text('Testschläger')
 assert block.evaluate('n=>n.scrollWidth<=n.clientWidth+1')
 block.get_by_role('button',name='Schlag eintragen').click()
 block.get_by_label('Schlagweite (m)').fill('217,5')
 block.get_by_role('button',name='Speichern',exact=True).click()
 expect(block).to_contain_text('217,5 m')
 block.get_by_role('button',name='Einheit: m').click()
 expect(block.locator('.gpc-metrics')).to_contain_text('237,9 yd')
 block.get_by_role('button',name='Schließen',exact=True).click()
 page.evaluate("document.documentElement.lang='en'; show('courses');")
 page.locator('#csManage').click()
 page.locator('#csTools > summary').click()
 page.locator('#gpsManagement > summary').click()
 page.locator('#gpsCourse').select_option('golfpark-leipzig')
 page.evaluate("""async () => {
   await GolfbagGPSStore.save(old=>({...old,'golfpark-leipzig':{manual:{1:{middle:[51.254,12.37]}}}}));
 }""")
 page.locator('#gpsOpenSimulation').click()
 expect(page.locator('#gpsShotMeasure')).to_be_hidden()
 page.get_by_role('button',name='Live GPS',exact=True).click()
 expect(page.locator('#gpsShotMeasure')).to_be_visible()
 page.locator('#gpsShotMeasure').click()
 expect(page.locator('#gpsShotMeasure')).to_have_text('Ball is here')
 context.set_geolocation({'latitude':51.252,'longitude':12.37,'accuracy':3})
 page.locator('#gpsShotMeasure').click()
 expect(page.locator('#gpsShotResult')).to_contain_text('Last shot: about 222 m')
 form=page.locator('.gpc-caddie')
 form.get_by_label('Club used for measured shot').select_option(label='Testmarke Testschläger')
 form.get_by_role('button',name='Save shot to club').click()
 expect(form).to_contain_text('Shot saved.')
 assert page.evaluate("GolfPersonal.read('clubs')[0].shots.length") == 2
 assert page.evaluate("GolfPersonal.read('clubs')[0].shots.find(s=>s.source==='gps').meters >221")
 page.evaluate("""() => {
   const c=GolfPersonal.read('clubs')[0];
   GolfPersonal.save('clubs',[{...c,shots:[...c.shots,...Array.from({length:4},(_,i)=>
    GolfPersonalClubs.gpsShot({distance:224+i%2,startAccuracy:3,endAccuracy:3},Date.now()-1000*(i+1),'fixture-gps-'+i))]}]);
 }""")
 form.locator('summary').click()
 expect(form).to_contain_text('No reliable suggestion')
 page.get_by_role('button',name='Start location',exact=True).click()
 expect(form).to_contain_text('typically about 224 m')
 expect(form).to_contain_text('not carry')
 page.get_by_role('button',name='GPS simulation',exact=True).click()
 expect(form).to_be_hidden()
 assert page.evaluate("GolfPersonal.read('clubs')[0].shots.length")==6
 assert not page.evaluate("GolfPersonal.read('clubs')[0].shots.some(s=>'point' in s||'coordinates' in s)")
 print('320px Android view: add club, manual distances, unit conversion, English, live GPS start/end, assign shot, no simulation writes')
 browser.close()
