"""Playwright module test against the Golfbag app, using an isolated storage adapter."""
import json
import os
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

os.chdir(Path(__file__).resolve().parent.parent)
class Local(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
srv=ThreadingHTTPServer(('127.0.0.1',0),Local)
Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/'

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('GOLFBAG_CHROMIUM') or '/usr/bin/chromium',args=['--no-sandbox'])
 c=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':760}})
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
 page=c.new_page()
 page.goto(url)
 page.add_script_tag(path='golf-safe-backup.js')
 page.add_style_tag(path='golf-safe-backup.css')
 page.evaluate("""() => {
  const host=document.createElement('div');host.id='backup-fixture';document.body.prepend(host);
  window.base={profile:{id:'p01',name:'Synthetic Golfer'},courses:[{name:'Test Golf Club',tee:'Gelb',pars:Array(9).fill(4),idx:[1,2,3,4,5,6,7,8,9],cr:36,slope:114,architect:'Local kept'}],archive:[],privateUnknown:'kept'};
  window.current=JSON.parse(JSON.stringify(base));
  GolfSafeBackup.mount(host,{
    getSnapshot:async()=>JSON.parse(JSON.stringify(current)),
    applyMerge:async(next,expected)=>{if(!GolfSafeBackup.same(current,expected))return false;window.current=next;return true;},
    validateImport:()=>true,
    lang:()=>document.documentElement.lang
  });
  window.confirm=()=>true;
 }""")
 host=page.locator('#backup-fixture')
 host.get_by_text('Verschlüsselte Sicherung erstellen',exact=True).click()
 host.get_by_label('Neues Passwort (mindestens 12 Zeichen)',exact=True).fill('Example passphrase 2026!')
 host.get_by_label('Passwort wiederholen',exact=True).fill('Example passphrase 2026!')
 with page.expect_download() as d:
  host.get_by_role('button',name='Verschlüsselt exportieren').click()
 path=d.value.path()
 payload=json.loads(path.read_text())
 assert payload['format']=='golfbag-encrypted-backup'
 assert 'Synthetic Golfer' not in path.read_text()
 host.get_by_text('Sicherung prüfen oder zusammenführen',exact=True).click()
 c.set_offline(True)
 host.get_by_label('Sicherungsdatei auswählen (.json oder .golfbag)').set_input_files(path)
 pw=host.get_by_label('Passwort der Sicherung (nur für verschlüsselte Dateien)')
 pw.fill('Wrong password')
 host.get_by_role('button',name='Datei prüfen').click()
 expect(host).to_contain_text('Sicherung nicht lesbar.')
 pw.fill('Example passphrase 2026!')
 host.get_by_role('button',name='Datei prüfen').click()
 expect(host).to_contain_text('Vorschau erstellt.')
 assert page.evaluate('GolfSafeBackup.same(base,current)')
 incoming=page.evaluate("""() => ({ ...base,courses:[{...base.courses[0],architect:'Incoming replace'},{...base.courses[0],name:'New Course'}] })""")
 host.get_by_label('Sicherungsdatei auswählen (.json oder .golfbag)').set_input_files({'name':'plain.json','mimeType':'application/json','buffer':json.dumps(incoming).encode()})
 host.get_by_role('button',name='Datei prüfen').click()
 host.get_by_text('Abschläge und Plätze · 2',exact=True).click()
 expect(host.get_by_role('button',name='Auswahl zusammenführen')).to_be_disabled()
 conflict=host.locator('.gsb-item').filter(has_text='Test Golf Club')
 conflict.get_by_text('Eintrag ansehen',exact=True).click()
 expect(conflict).to_contain_text('Local kept')
 expect(conflict).to_contain_text('Incoming replace')
 host.locator('.gsb-item').filter(has_text='New Course').get_by_text('Hinzufügen',exact=True).click()
 host.get_by_role('button',name='Auswahl zusammenführen').click()
 expect(host).to_contain_text('Zusammengeführt.')
 assert page.evaluate('current.courses[0].architect=="Local kept" && current.courses[1].name=="New Course"')
 host.get_by_role('button',name='Letzte Zusammenführung rückgängig machen').click()
 assert page.evaluate('GolfSafeBackup.same(base,current)')
 assert host.evaluate('n=>n.scrollWidth<=n.clientWidth+1')
 print('320 px Chromium: encrypted download, rejected wrong password, offline open, preview, explicit merge, and undo passed')
 browser.close()
