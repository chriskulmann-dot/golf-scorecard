"""Check independent photo frames from the real home screen, touch and offline."""
import os, re, sys
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
os.chdir(sys.argv[1] if len(sys.argv) > 1 else '.')
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    ctx=browser.new_context(**{**p.devices['Pixel 7'],'viewport':{'width':320,'height':740}})
    page=ctx.new_page()
    cdp=ctx.new_cdp_session(page)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url)
    page.get_by_role('button',name='Meine eigene Golfwelt starten').tap()
    page.evaluate("""()=>{data.profile={id:'photo-test',name:'Test',hcp:24};
      const c=document.createElement('canvas');c.width=180;c.height=85;
      c.getContext('2d').fillRect(0,0,30,80);data.avatarPhoto=c.toDataURL('image/png');data.heroPhoto=data.avatarPhoto;
      persist();profileUI();homeRender();}""")
    old=page.evaluate("JSON.parse(localStorage.getItem('golfExperience1'))")
    avatar=page.locator('header .golf-avatar-frame')
    hero=page.locator('.hero-image-button')
    picker=page.locator('#golfImageFrameDialog')
    def editor(image):
        image.tap()
        page.get_by_role('button',name='Größe & Ausschnitt einstellen',exact=True).tap()
    def set_value(label,value):
        picker.get_by_role('slider',name=label).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));}',value)
    def touch_drag(dx,dy):
        frame=picker.locator('.golf-frame-viewport')
        frame.scroll_into_view_if_needed()
        box=frame.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx,'y':y+dy}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    def touch_save():
        save=picker.get_by_role('button',name='Speichern',exact=True)
        save.scroll_into_view_if_needed()
        box=save.bounding_box()
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        expect(picker).to_be_hidden()
    assert avatar.bounding_box()['width']==54
    editor(avatar)
    set_value('Breite',76)
    set_value('Höhe',42)
    picker.get_by_role('button',name='Speichern').tap()
    assert avatar.bounding_box()['width']==76 and avatar.bounding_box()['height']==42
    editor(avatar)
    set_value('Zoom',150)
    touch_drag(13,8)
    preview=picker.locator('.golf-frame-viewport')
    expect(preview).to_have_attribute('style',re.compile(r'--golf-photo-position: (?!50% 50%)'))
    touch_save()
    pos=avatar.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')
    assert pos!='50% 50%' and not pos.startswith('50% ') and not pos.endswith(' 50%'),pos
    editor(hero)
    set_value('Breite',73)
    set_value('Höhe',197)
    set_value('Zoom',125)
    touch_drag(-21,-17)
    touch_save()
    assert hero.bounding_box()['height']==197
    assert round(hero.bounding_box()['width']/page.locator('#home .hero').bounding_box()['width']*100)==73
    assert avatar.bounding_box()['height']==42
    after=page.evaluate("JSON.parse(localStorage.getItem('golfExperience1'))")
    frames=after.pop('imageFrames')
    assert frames['avatar']['zoom']==150 and frames['cover']['zoom']==125
    assert [frames['avatar'][k] for k in ['width','height']]==[76,42]
    assert [frames['cover'][k] for k in ['width','height']]==[73,197]
    assert all(0<=v<=100 and v!=50 for f in frames.values() for k,v in f.items() if k in ['x','y'])
    cover_pos=hero.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')
    assert cover_pos!=pos and cover_pos!='50% 50%'
    assert old==after
    assert hero.locator('img').evaluate("e=>getComputedStyle(e).objectFit")=='cover'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    editor(hero)
    set_value('Höhe',300)
    picker.get_by_role('button',name='Abbrechen').tap()
    assert hero.bounding_box()['height']==197
    page.wait_for_function('navigator.serviceWorker.controller!==null')
    ctx.set_offline(True);page.reload()
    assert hero.bounding_box()['height']==197 and avatar.bounding_box()['width']==76
    assert avatar.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')==pos
    assert hero.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')==cover_pos
    editor(hero);picker.get_by_role('button',name='Standardgröße').tap()
    picker.get_by_role('button',name='Speichern').tap()
    assert hero.get_attribute('data-custom-image-frame') is None
    assert hero.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')==cover_pos
    editor(hero)
    picker.get_by_role('button',name='Ausschnitt zentrieren').tap()
    picker.get_by_role('button',name='Speichern',exact=True).tap()
    assert hero.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')=='50% 50%'
    assert avatar.locator('img').evaluate('e=>getComputedStyle(e).objectPosition')==pos
    assert avatar.bounding_box()['width']==76
    page.locator('header .gear').tap()
    page.locator('#settingsTiles').get_by_role('button',name='Sprache',exact=True).tap()
    page.locator('#golfLanguage').select_option('en')
    expect(hero).to_have_attribute('aria-label','Edit cover image')
    hero.tap()
    page.get_by_role('button',name='Adjust size & crop',exact=True).tap()
    expect(picker.get_by_role('slider',name='Width')).to_be_visible()
    assert not errors,errors
    browser.close()
print('Profile and title: touch pan on both axes, zoom, independent settings and resets, offline reload, English, photos unchanged')
