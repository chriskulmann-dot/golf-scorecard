from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import re
import os
root=Path(os.environ.get('GOLF_REPO','.'))
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root)) as server:
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  ctx=b.new_context(viewport={'width':320,'height':640},device_scale_factor=2,is_mobile=True,has_touch=True,accept_downloads=True)
  p=ctx.new_page(); errs=[]
  p.set_default_timeout(6500)
  ctx.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
  p.on('pageerror',lambda e:errs.append(str(e)))
  dialogs=[];p.on('dialog',lambda d:(dialogs.append(d.message),d.accept()))
  p.goto('http://127.0.0.1:'+str(server.server_port)+'/')
  p.wait_for_function('navigator.serviceWorker.controller !== null',timeout=18000)
  p.evaluate("""()=>{
     const pars=[4,4,4,4,4,4,4,4,4,5,3,4,5,3,4,4,4,4],idx=[1,3,5,7,9,11,13,15,17,2,4,6,8,10,12,14,16,18];
     data.profile={id:'fixture',name:'Test User',hcp:18};
     data.archive=[];data.round=null;
     data.courses=[{name:'Fixture 18', tee:'White',country:'Germany',cr:72,slope:113,pars,idx,frontNine:{rating:36,slope:113},backNine:{rating:36,slope:113}},
       {name:'Fixture 9', tee:'Green',country:'Germany',cr:36,slope:113,pars:pars.slice(0,9),idx:idx.slice(0,9),holeCount:9},
       {name:'Fixture unrated halves',tee:'Red',country:'Germany',cr:71,slope:115,pars,idx}];
     options();profileUI();show('setup');document.querySelector('dialog')?.close?.();
  }""")
  if errs: raise AssertionError(errs)
  def choose(name):
   val=p.locator('#flightCourse option').evaluate_all('(options, name)=>options.find(o=>o.textContent===name).value',name)
   p.locator('#flightCourse').select_option(val)
  choose('Fixture 18');p.locator('#roundLayout').select_option('back')
  p.locator('#flightCount').select_option('2')
  p.locator('#fn0').fill('Guest');p.locator('#fh0').fill('18')
  p.locator('#setup button[onclick="start()"]').click()
  if errs: raise AssertionError(errs)
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 10')
  assert p.evaluate('data.round.scores.length===9&&data.round.guests[0].scores.length===9&&data.round.ph===9&&data.round.c.pars[0]===5')
  for i in range(9):
   for field in p.locator('.hole-score-input').all(): field.fill('4');field.press('Tab')
   if i<8:p.locator('.hole-mode > .hole-nav [data-move="1"]').click()
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 18')
  assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
  ctx.set_offline(True);p.reload();p.wait_for_function('navigator.serviceWorker.controller !== null',timeout=12000)
  p.evaluate('show("round")')
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 18')
  assert p.evaluate('data.round.ch===9&&data.round.ph===9&&data.round.guests[0].ph===9&&totals(data.round)[1]===27')
  ctx.set_offline(False)
  p.locator('#holeFinish').click()
  assert p.evaluate('rangeTotals(data.round,0,9).score===36 && rangeTotals(data.round,0,9).net===27')
  p.locator('#finishRound').click()
  p.evaluate('viewRound(0)')
  assert p.locator('#archiveViewBody > table tbody > tr').count()==9
  expect(p.locator('#archiveViewBody > table tbody > tr').first).to_contain_text('10')
  p.locator('#archiveViewBody .pdf-row').filter(has_text='Gesamter Flight').locator('button').click()
  p.get_by_role('button',name='Anzeigen').click()
  assert p.locator('.pdf-full-preview img').count()==2
  p.locator('.pdf-full-preview button').first.click()
  p.evaluate('reopen(0)')
  assert p.locator('#archiveEditBody tbody tr').count()==9
  p.evaluate('saveArchiveEdit()')
  assert p.evaluate('data.archive[0].scores.length===9&&data.archive[0].nineSide==="back"&&data.archive[0].ph===9&&totals(data.archive[0])[1]===27')
  p.evaluate('show("stats")');expect(p.locator('#statBody')).to_contain_text('Bestwerte · 9 Loch')
  p.evaluate('show("setup")');p.locator('#flightCount').select_option('1');choose('Fixture 9')
  assert p.locator('#roundLayout').input_value()=='standalone'
  p.locator('#setup button[onclick="start()"]').click()
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 1 / 9')
  p.evaluate('data.round=null;show("setup")');choose('Fixture unrated halves')
  assert p.locator('#roundLayout option[value=front]').evaluate('(el)=>el.disabled'),p.locator('#roundLayout').evaluate('(el)=>el.outerHTML')
  assert p.locator('#roundLayout option[value=back]').evaluate('(el)=>el.disabled')
  choose('Fixture 18');p.locator('#roundLayout').select_option('front')
  p.locator('#setup button[onclick="start()"]').click()
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 1 / 9')
  p.evaluate('data.round=null;show("setup")');choose('Fixture 18');p.locator('#roundLayout').select_option('full')
  p.locator('#setup button[onclick="start()"]').click()
  expect(p.locator('.hole-head strong')).to_contain_text('Bahn 1 / 18')
  assert p.evaluate('data.round.scores.length===18&&data.round.ph===18')
  assert not errs,errs
  print('Mobile browser: back nine multiplayer 9/9 finish, raw 36 / net 27, archive edit, 2-page PDF preview, separated stats, standalone/front/full and unavailable halves verified.')
