"""Exercise first launch, sandboxing, offline restart and exit in a phone browser."""
import os, sys
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':780}})
 page=c.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
 page.goto(url)
 welcome=page.locator('#golfWelcome')
 expect(welcome.get_by_role('button',name='Meine eigene Golfwelt starten')).to_be_visible()
 expect(welcome.get_by_role('button',name='Golfbag entdecken – Demo-Modus')).to_be_visible()
 welcome.get_by_role('button',name='Meine eigene Golfwelt starten').click()
 expect(welcome).to_be_hidden()
 shortcut=page.locator('#home').get_by_role('button',name='Demo ausprobieren',exact=False)
 expect(shortcut).to_be_visible()
 page.evaluate("""()=>{data.profile={name:'Privater Test',hcp:24,id:'real-test-owner'};persist();window.localStorage.setItem('golfbag-whs-goal:real-test-owner','19')}""")
 before=page.evaluate("JSON.stringify(Object.entries(window.localStorage).filter(([k])=>!k.startsWith('golfbag-rheini-demo-v1:')).sort())")
 page.wait_for_function('navigator.serviceWorker.controller!==null')
 c.set_offline(True)
 page.locator('header .gear').click()
 expect(page.get_by_role('button',name='Golfbag entdecken – Demo-Modus')).to_be_visible()
 page.locator('nav [data-page=home]').tap()
 shortcut.tap()
 expect(page.get_by_role('button',name='Demo verlassen').first).to_be_visible()
 assert page.evaluate('data.profile.name')=='Rheini'
 expect(page.locator('#golfDemoHomeOpen')).to_have_count(0)
 assert page.evaluate('ownRounds().length')>10
 assert page.evaluate('GolfPersonal.read("missions")?.length')>0
 assert page.evaluate('GolfPersonal.read("birdiebook")?.length')>0
 assert page.evaluate('GolfPersonal.read("diary")?.entries?.length || GolfPersonal.read("diary")?.visits?.length || GolfPersonal.read("diary")?.length || Object.keys(GolfPersonal.read("diary")||{}).length')>0
 page.evaluate("data.profile.name='Rheini – Demobearbeitung';persist()")
 page.reload()
 assert page.evaluate('data.profile.name')=='Rheini – Demobearbeitung'
 page.locator('header .gear').click()
 page.locator('#settingsTiles').get_by_role('button',name='Sprache',exact=True).click()
 page.locator('#golfLanguage').select_option('en')
 expect(page.get_by_role('button',name='Exit demo').first).to_be_visible()
 page.get_by_role('button',name='Exit demo').first.click()
 expect(page.locator('.golf-demo-banner')).to_have_count(0)
 assert page.evaluate('data.profile.name')=='Privater Test'
 assert page.evaluate("JSON.stringify(Object.entries(window.localStorage).filter(([k])=>!k.startsWith('golfbag-rheini-demo-v1:')).sort())")==before
 expect(shortcut).to_be_visible()
 page.locator('header .gear').tap()
 page.locator('#settingsTiles').get_by_role('button',name='Sprache',exact=True).tap()
 page.locator('#golfLanguage').select_option('en')
 english=page.locator('#home').get_by_role('button',name='Try the demo',exact=False)
 expect(english).to_be_visible()
 english.tap()
 expect(page.get_by_role('button',name='Exit demo').first).to_be_visible()
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 assert not errors,errors
 b.close()
print('Rheini demo: first launch choices, 320 px Android, offline entry/restart/exit, DE/EN, original keys unchanged')
