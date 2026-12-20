"""Mobile entry point, all metric details, re-used scorecards and period continuity."""
import json, os, sys
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else str(Path(__file__).resolve().parent.parent))
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
serv=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=serv.serve_forever,daemon=True).start()
course=lambda name,country,arc:{"name":name,"country":country,"architect":arc,"tee":"White","cr":72,"slope":113,"pars":[4]*18,"idx":list(range(1,19))}
a=course('Fixture Links','Germany','Fixture Architect A')
b=course('Fixture Dunes','Spain','Fixture Architect B')
r=lambda c,date,scores,owner='year-detail':{"ownerId":owner,"player":"Fixture","c":c,"date":date,"scores":scores,"ph":20,"hcp":20}
life=lambda club,country,date,id:{"kind":"visit","ownerId":"year-detail","club":club,"country":country,"date":date,"travelVisitId":id}
fixture={"profile":{"id":"year-detail","name":"Fixture","hcp":20},"archive":[r(a,'2025-02-20',[5]*18),r(a,'2026-02-20',[4]*18),r(b,'2026-03-20',[3,2,1]+[4]*15),r(b,'2026-03-21',[2]*18,'guest'),r(a,'2026-05-10',[5]*18)],
"courses":[a,b],"life":[life('Fixture Visit','France','2026-03-19','in'),life('Outside Place','Portugal','2026-04-19','out')],"golfPersonalV1":{"year-detail":{"missions":[
 {"id":"m1","kind":"custom","title":"Fixture done","created":"2026-01-01","manual":1,"target":1,"completed":"2026-03-20"},
 {"id":"m2","kind":"custom","title":"Fixture open","created":"2026-01-01","manual":0,"target":1,"completed":""},
 {"id":"m3","kind":"custom","title":"Fixture later","created":"2026-04-19","manual":0,"target":1,"completed":""}
]}},"round":None}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':760}})
 c.add_init_script("localStorage.setItem('golfWelcomeSeen1','1'); if(!localStorage.getItem('golfExperience1'))localStorage.setItem('golfExperience1',"+json.dumps(json.dumps(fixture))+");")
 page=c.new_page();page.set_default_timeout(9000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(f'http://127.0.0.1:{serv.server_port}/')
 page.wait_for_function('navigator.serviceWorker.controller')
 before=page.evaluate("localStorage.getItem('golfExperience1')")
 c.set_offline(True); page.reload()
 page.evaluate("openStats('world')")
 page.locator('#golfYearTile').click()
 dialog=page.locator('dialog[aria-labelledby=golfYearTileHeading]')
 assert dialog.locator('header h2').evaluate("e=>getComputedStyle(e).color")== 'rgb(16, 46, 63)'
 year=dialog.get_by_label('Zeitraum auswählen')
 year.select_option('custom')
 dialog.get_by_label('Von',exact=True).fill('2026-03-01');dialog.get_by_label('Bis',exact=True).fill('2026-03-31')
 dialog.get_by_role('button',name='Zeitraum anzeigen').click()
 def press(key):
  card=dialog.locator(f'button[data-gy-metric="{key}"]')
  expect(card.locator('.gy-arrow')).to_be_visible();card.click()
  return dialog.locator('.gy-breakdown')
 def back(): dialog.get_by_role('button',name='‹ Zurück zur Übersicht').click()
 for key,needle in [('rounds','Fixture Dunes'),('holes','18 / 18'),('strokes','66'),('played','1 Runde'),('visited','Fixture Visit'),('countries','🇪🇸'),('newCourses','20.03.2026'),('newCountries','Fixture Dunes'),('architects','Fixture Architect B'),('award:Birdie','Bahn 1'),('award:Eagle','Bahn 2'),('award:Par','Bahn 4'),('award:Hole-in-One','Bahn 3'),('missions','Fixture open')]:
  d=press(key);expect(d).to_contain_text(needle)
  expect(d).not_to_contain_text('Outside Place')
  expect(d).not_to_contain_text('Fixture later')
  if key=='missions':expect(d).to_contain_text('Fixture done')
  assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+2'),key
  back()
 expect(dialog.locator('article[data-gy-metric="award:Bogey"]')).to_be_visible()
 expect(dialog.locator('article[data-gy-metric="gross9"]')).to_be_visible()
 dialog.locator('button[data-gy-metric=gross18]').click()
 expect(page.locator('#archiveView h2')).to_have_text('Fixture Dunes')
 page.locator('#archiveBack').click()
 expect(dialog.get_by_label('Von',exact=True)).to_have_value('2026-03-01')
 d=press('rounds')
 d.get_by_role('button',name='Scorecard öffnen').click()
 expect(page.locator('#archiveView h2')).to_have_text('Fixture Dunes')
 page.locator('#archiveBack').click()
 expect(dialog.locator('.gy-breakdown')).to_contain_text('Fixture Dunes')
 dialog.get_by_label('Zeitraum auswählen').select_option('2025')
 expect(dialog.locator('.gy-breakdown')).to_contain_text('Fixture Links')
 expect(dialog.locator('.gy-breakdown')).not_to_contain_text('Fixture Dunes')
 back()
 dialog.get_by_role('button',name='Schließen').click()
 page.evaluate("document.documentElement.lang='en'")
 page.locator('#golfYearTile').click();dialog.get_by_label('Select period').select_option('2026')
 dialog.locator('button[data-gy-metric=rounds]').click()
 expect(dialog.get_by_role('heading',name='Rounds',exact=True)).to_be_visible()
 assert page.evaluate("localStorage.getItem('golfExperience1')")==before
 assert not errors,errors
 b.close()
 print('Golfjahr details passed: all metric groups, empty cards, EN/DE, original archive navigation, date continuity, mobile offline and unchanged data.')
