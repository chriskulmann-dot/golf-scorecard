import json,os,sys,time
from threading import Thread
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),Quiet);Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':360,'height':740}})
 pg=c.new_page();pg.set_default_timeout(9000); errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.add_init_script("window.localStorage.setItem('golfWelcomeSeen1','1');performance.setResourceTimingBufferSize(300);window.tasks=[];new PerformanceObserver(x=>x.getEntries().forEach(e=>tasks.push(Math.round(e.duration)))).observe({type:'longtask',buffered:true});")
 pg.goto(f'http://127.0.0.1:{srv.server_port}/')
 pg.evaluate("""(n)=>{
  const country=['Deutschland','Spanien','USA','Kanada','Dominikanische Republik','Curaçao'];
  const courses=Array.from({length:82},(_,i)=>({name:'Fixture Golf '+i,tee:'White',cr:72,slope:118,
  pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1),architect:'Fixture Architect '+i,...(i%2?{country:country[i%country.length]}:{})}));
  data.profile={id:'fixture',name:'Fixture',hcp:25}; data.courses=courses;
  const date=i=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10);
  data.archive=Array.from({length:n},(_,i)=>({c:courses[i%11],ownerId:'fixture',player:'Fixture',date:date(i),hcp:25,
   ph:25,scores:Array.from({length:18},(_,j)=>4+((i+j)%4))}));
  data.life=[...courses.slice(0,80).map((x,i)=>({kind:'visit',club:x.name,ownerId:'fixture',player:'Fixture',date:date(i-610),country:country[i%country.length]})),
   ...Array.from({length:63},(_,i)=>({kind:'Birdie',club:courses[i%11].name,ownerId:'fixture',player:'Fixture',date:date(i-500),country:country[i%country.length],hole:3}))];
  localStorage.setItem('golfExperience1',JSON.stringify({...data,heroPhoto:undefined}));localStorage.setItem('golfBackupMeta1','{}');
 }""",int(sys.argv[2]) if len(sys.argv)>2 else 44)
 pg.reload()
 pg.wait_for_function('navigator.serviceWorker.controller')
 cdp=c.new_cdp_session(pg)
 cdp.send('Emulation.setCPUThrottlingRate', {'rate':4})
 before=pg.evaluate("localStorage.getItem('golfExperience1')")
 c.set_offline(True)
 t=time.monotonic()
 pg.get_by_role('button',name='Meine Golfwelt',exact=False).filter(has_text='Meine Golfwelt').first.tap()
 print('home→stats',round(time.monotonic()-t,2),pg.evaluate('tasks'),flush=True)
 for label in ['[data-stat="11"]','#golfMissionsTile','#golfWeaknessTile','#golfBirdiebookTile','#golfShotStatsTile','#golfClubsTile','#golfYearTile','[data-stat="5"]']:
  t=time.monotonic()
  pg.locator('#statBody '+label).tap()
  if label=='#golfBirdiebookTile':
   expect(pg.locator('dialog[open] .golf-birdiebook')).to_be_visible()
   pg.locator('dialog[open] .golf-birdiebook input[type=search]').fill('Fixture Golf 12')
   expect(pg.locator('dialog[open] .bb-suggestions')).to_contain_text('Fixture Golf 12')
  print(label,round(time.monotonic()-t,2),pg.evaluate("({dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>[d.className,d.getBoundingClientRect().toJSON()]),page:document.querySelector('main > section:not([hidden])')?.id,long:tasks.slice(-7)})"),flush=True)
  d=pg.locator('dialog[open]')
  if d.count(): d.get_by_role('button',name='Schließen',exact=True).first.tap()
  else: pg.locator('#closeStatDetail').tap()
 assert not errors, errors
 assert pg.evaluate("localStorage.getItem('golfExperience1')")==before
 print('Mobile stats, standalone journal and other tabs respond with a realistic archive; stored data unchanged.',flush=True)
 b.close()
