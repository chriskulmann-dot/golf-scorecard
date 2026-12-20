"""Offline photo recognition from actual travel/diary entry paths using a real local OpenGC import."""
import os, sys, json, struct
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path.split('?')[0] in ['/','/index.html','/sw.js']:
   sw=self.path.split('?')[0]=='/sw.js'
   text=Path('sw.js' if sw else 'index.html').read_text()
   if sw and "'./golf-photo-visit.js'" not in text:
    text=text.replace('const ASSETS = [',"const ASSETS = ['./golf-photo-visit.js',")
   if not sw and 'src="golf-photo-visit.js"' not in text:
    text+='\n<script src="golf-photo-visit.js"></script>'
   b=text.encode()
   self.send_response(200);self.send_header('Content-Type','text/javascript' if sw else 'text/html');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b);return
  super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
def camera_jpeg():
 b=bytearray(230);b[:2]=b'II'
 def pt(i,fmt,*v):struct.pack_into('<'+fmt,b,i,*v)
 def entry(i,tag,typ,count,val):
  pt(i,'HHI',tag,typ,count)
  if isinstance(val,int):pt(i+8,'I',val)
  else:b[i+8:i+8+len(val)]=val
 pt(2,'HI',42,8);pt(8,'H',2);entry(10,0x8769,4,1,40);entry(22,0x8825,4,1,62)
 pt(40,'H',1);entry(42,0x9003,2,20,124);b[124:144]=b'2026:02:20 10:15:00\0'
 pt(62,'H',4);entry(64,1,2,2,b'N\0');entry(76,2,5,3,150);entry(88,3,2,2,b'W\0');entry(100,4,5,3,180)
 pt(150,'IIIIII',25,1,48,1,0,1);pt(180,'IIIIII',80,1,12,1,0,1)
 return b'\xff\xd8\xff\xe1'+struct.pack('>H',8+len(b))+b'Exif\0\0'+b+b'\xff\xd9'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 ctx=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
 ctx.add_init_script('''localStorage.setItem('golfWelcomeSeen1','1');
 if(!localStorage.getItem('golfExperience1'))localStorage.setItem('golfExperience1',JSON.stringify({profile:{id:'fixture',name:'Tester',hcp:28},courses:[],archive:[],round:null,life:[{kind:'visit',ownerId:'fixture',club:'Fixture Golf A',country:'USA',travelVisitId:'a',travelWhen:{precision:'day',value:'2026-02-20'},date:'2026-02-20'}]}));''')
 page=ctx.new_page();page.set_default_timeout(12000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url);page.wait_for_function('navigator.serviceWorker.controller!==null')
 page.locator('nav button[data-page=courses]').click();page.locator('#csWorld').click();page.locator('#csCatalogTools > summary').click()
 def row(k,lat):
  return dict(id=k,name='Fixture Golf '+k,country='United States',city='Miami',holes=18,latitude=lat,longitude=-80.2,attribution={'label':'Fixture OpenGC export','license':'ODbL-1.0'})
 raw=dict(data=[row('A',25.801),row('B',25.806),row('Far',40)],total=3,offset=0,nextOffset=None,license={'notice':'OpenGC fixture'},exported_at='2026-12-01')
 page.locator('#ogcFile').set_input_files({'name':'catalogue.json','mimeType':'application/json','buffer':json.dumps(raw).encode()})
 expect(page.locator('#ogcStatus')).to_contain_text('3')
 ctx.set_offline(True)
 page.reload()
 snapshot=lambda:page.evaluate('JSON.stringify([data.courses,data.archive,data.profile,data.round])')
 base=snapshot()
 page.evaluate("openStats('world')")
 page.locator('#golfTravelTile').click();page.locator('#gtDiaryOpen').click()
 page.locator('.gtd-dialog').get_by_role('button',name='Besuch aus Fotos erfassen').click()
 box=page.locator('#gtVisitPhotoBox')
 expect(box).to_have_attribute('open','')
 files=[{'name':'gps.jpg','mimeType':'image/jpeg','buffer':camera_jpeg()},{'name':'manual.png','mimeType':'image/png','buffer':b'no EXIF'}]
 page.locator('#gtVisitPhoto').set_input_files(files)
 expect(box.get_by_role('button',name='Fixture Golf A',exact=False)).to_contain_text('Bereits an diesem Datum')
 expect(box.get_by_role('button',name='Fixture Golf B',exact=False)).to_be_visible()
 expect(box.get_by_role('button',name='Fixture Golf Far',exact=False)).to_have_count(0)
 assert page.evaluate('data.life.length')==1
 box.get_by_role('button',name='Fixture Golf A',exact=False).click()
 expect(page.locator('#gtVisitDay')).to_have_value('2026-02-20')
 page.locator('#gtSaveVisit').click()
 expect(page.locator('#gtVisitForm [role=alert]')).to_contain_text('Nichts wurde doppelt gespeichert')
 assert page.evaluate('data.life.length')==1
 box.get_by_role('button',name='Fixture Golf B',exact=False).click()
 page.locator('#gtSaveVisit').click()
 expect(box.get_by_role('status')).to_contain_text('Keine Aufnahmezeit')
 assert page.evaluate('data.life.at(-1).travelPhotoCourseSource')=='OpenGC'
 assert page.evaluate('data.life.at(-1).club')=='Fixture Golf B'
 assert page.evaluate('data.life.at(-1).kind')=='visit'
 page.locator('#gtVisitName').fill('Manual Golf')
 page.locator('#gtVisitCountry').select_option('US')
 page.locator('#gtSaveVisit').click()
 expect(page.locator('.gt-visit-status')).to_contain_text('Besuch gespeichert')
 assert page.evaluate('data.life.length')==3
 assert snapshot()==base
 assert page.evaluate('JSON.stringify(data.life).includes("GPS")')==False
 assert page.evaluate('JSON.stringify(data.life).includes("gps.jpg")')==False
 assert not errors,errors
 browser.close()
print('Photo visits: real local OpenGC import, offline 320px, known date/candidates, no auto-save, duplicate prevention, multiple items, manual fallback, immutable scorecards and catalog')
