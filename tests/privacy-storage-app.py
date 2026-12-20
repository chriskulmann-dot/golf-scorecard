"""Synthetic-profile E2E: actual save/merge/undo and destructive confirmation paths."""
import json, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':320,'height':750},is_mobile=True,has_touch=True)
 page=c.new_page(); page.on('dialog',lambda d:d.accept())
 page.add_init_script("window.localStorage.setItem('golfWelcomeSeen1','1')")
 page.goto(f'http://127.0.0.1:{server.server_port}/')
 page.evaluate("""()=>{data.profile={id:'fixture',name:'Synthetic Golfer',hcp:23};data.life=[];persist()}""")
 before=page.evaluate('JSON.stringify(data)')
 incoming=page.evaluate("""async()=>{const b=await GolfDataBridge.snapshot();b.profile.hcp=2;b.courses=[{...data.courses[0],name:'Synthetic New Course'}];delete b.gpsBackup;return b;}""")
 page.locator('header .gear').click()
 page.locator('#golfPrivacyTile').click()
 box=page.locator('#golfPrivacyDialog')
 box.get_by_text('Sicherung prüfen oder zusammenführen',exact=True).click()
 box.get_by_label('Sicherungsdatei auswählen (.json oder .golfbag)').set_input_files({'name':'fixture.json','mimeType':'application/json','buffer':json.dumps(incoming).encode()})
 box.get_by_role('button',name='Datei prüfen').click()
 expect(box).to_contain_text('Vorschau erstellt.')
 assert page.evaluate('JSON.stringify(data)')==before
 box.get_by_text('Abschläge und Plätze · 1',exact=True).click()
 box.locator('.gsb-item').filter(has_text='Synthetic New Course').get_by_text('Hinzufügen',exact=True).click()
 box.get_by_role('button',name='Auswahl zusammenführen').click()
 expect(box).to_contain_text('Zusammengeführt.')
 assert page.evaluate('data.profile.hcp===23&&data.courses.some(c=>c.name==="Synthetic New Course")')
 assert page.evaluate('JSON.parse(window.localStorage.getItem("golfExperience1")).courses.some(c=>c.name==="Synthetic New Course")')
 box.get_by_role('button',name='Letzte Zusammenführung rückgängig machen').click()
 assert page.evaluate('JSON.stringify(data)')==before
 box.get_by_text('Persönliche Daten auf diesem Gerät löschen',exact=True).click()
 field=box.get_by_label('Zur Bestätigung „LÖSCHEN“ eingeben')
 expect(box.get_by_role('button',name='Persönliche Daten endgültig löschen',exact=True)).to_be_disabled()
 field.fill('LÖSCHEN')
 box.get_by_role('button',name='Persönliche Daten endgültig löschen',exact=True).click()
 page.wait_for_function('!window.localStorage.getItem("golfExperience1")')
 page.wait_for_function('!data.profile')
 b.close()
print('Privacy actual app: no writes on preview, explicit merge, preserved Handicap Index, undo and typed local deletion passed')
