"""Mobile component browser test for golf-formats.js through its real UI."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("GOLFBAG_CHROMIUM") or shutil.which("chromium"),args=["--no-sandbox"])
    context=browser.new_context(viewport={"width":320,"height":750},has_touch=True,is_mobile=True)
    context.route("http://localhost/formats",lambda r:r.fulfill(content_type="text/html",body="""<!doctype html>
      <html lang="de"><meta name="viewport" content="width=device-width,initial-scale=1">
      <body><main id="demo"></main></body></html>"""))
    page=context.new_page()
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto("http://localhost/formats")
    page.add_script_tag(path=ROOT/"golf-formats.js")
    page.add_style_tag(path=ROOT/"golf-formats.css")
    page.evaluate("""() => {
      window.mount=()=>GolfFormats.mount(document.querySelector('#demo'),{
        getEntries:()=>JSON.parse(localStorage.getItem('testGolfFormats')||'[]'),
        saveEntries:e=>localStorage.setItem('testGolfFormats',JSON.stringify(e)),
        searchCourses:q=>q.toLowerCase().includes('west')?[{name:'West Course',location:'Leipzig',country:'Deutschland'}]:[]
      });mount();
    }""")
    page.get_by_role("button",name="+ Wettbewerb anlegen").click()
    page.get_by_label("Name des Wettbewerbs").fill("Match mit Alex")
    page.get_by_label("Golfplatz").fill("West")
    page.get_by_role("button",name="West Course · Leipzig · Deutschland").click()
    page.get_by_label("Lochzahl").select_option("9")
    page.get_by_label("Liganame (optional)").fill("Winterliga")
    page.get_by_role("group",name="Spieler 1",exact=True).get_by_label("Name").fill("Chris")
    page.get_by_role("group",name="Spieler 2",exact=True).get_by_label("Name").fill("Alex")
    for hole in range(5):
      page.get_by_label("Bahnergebnis",exact=True).select_option("a")
      if hole<4:page.get_by_role("button",name="Nächste Bahn").click()
    expect(page.get_by_text("Chris · 5 & 4")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Wettbewerb speichern").click()
    expect(page.get_by_text("Privater Wettbewerb gespeichert.")).to_be_visible()
    page.get_by_text("Private Liga · Tabelle").click()
    expect(page.get_by_text("1. Chris · 3 Punkte · 1 gespielt")).to_be_visible()
    context.set_offline(True)
    page.evaluate("document.documentElement.lang='en';mount()")
    page.get_by_text("Match mit Alex ·").click()
    expect(page.get_by_text("Chris · 5 & 4")).to_be_visible()
    page.get_by_role("button",name="Edit result").click()
    expect(page.get_by_label("Course",exact=False)).to_have_value("West Course")
    assert page.evaluate("JSON.parse(localStorage.getItem('testGolfFormats')).length")==1
    assert not errors,errors
    browser.close()
print("Private formats UI: Android-width, DE/EN, live course suggestion, match end, private table and offline edit passed.")
