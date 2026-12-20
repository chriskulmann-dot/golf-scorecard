"""Exercise real optional sunlight instructions, desktop and narrow mobile."""
import os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
os.chdir(sys.argv[1] if len(sys.argv)>1 else '.')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':320,'height':740},has_touch=True,is_mobile=True)
 page=c.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("window.localStorage.setItem('golfWelcomeSeen1','1')")
 page.goto(f'http://127.0.0.1:{server.server_port}/')
 page.locator('header .gear').click()
 toggle=page.locator('#golfSunlightToggle')
 expect(toggle).to_have_attribute('aria-pressed','false')
 toggle.click()
 expect(toggle).to_have_attribute('aria-pressed','true')
 page.add_style_tag(content='html{font-size:150%!important}')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
 page.locator('#settingsTiles button').filter(has_text='Meine Daten').click()
 dialog=page.locator('#golfPrivacyDialog')
 expect(dialog).to_be_visible()
 assert dialog.evaluate('d=>d.getBoundingClientRect().width<=innerWidth-2 && d.scrollWidth<=d.clientWidth+2')
 dialog.get_by_role('button',name='Schließen').click()
 page.evaluate("""()=>{data.profile={id:'sun-fixture',name:'Sonnentester',hcp:24};const c=data.courses[0];data.round={c,player:'Sonnentester',date:'2026-12-20',ownerId:'sun-fixture',hcp:24,ph:24,scores:Array(18).fill('')};show('round');}""")
 plus=page.locator('#round .hole-controls [data-score=plus]').first
 expect(plus).to_be_visible()
 r=plus.bounding_box();assert r['height']>=48 and r['width']>=48,r
 plus.tap()
 assert page.evaluate('typeof data.round.scores[0]==="number"')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

 page.wait_for_function('navigator.serviceWorker.controller')
 c.set_offline(True);page.reload()
 assert page.evaluate('document.documentElement.classList.contains("golf-sunlight")')
 page.locator('header .gear').click()
 toggle.click()
 expect(toggle).to_have_attribute('aria-pressed','false')
 assert not errors,errors
 b.close()
print('Sunlight mode: settings toggle, larger text at 320 px, dialog bounds, offline persistence and standard mode')
