"""Mobile component browser test using the real WHS and Birdiebook scripts."""
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import os
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
IMG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==")

def run():
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("GOLFBAG_CHROMIUM") or shutil.which("chromium"),args=["--no-sandbox"])
            context = browser.new_context(viewport={"width":320,"height":760},has_touch=True,is_mobile=True)
            page = context.new_page()
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.set_content("""<!doctype html><html lang="de"><meta name="viewport" content="width=device-width">
                <link rel="stylesheet" href="/golf-birdiebook.css"><main id="fixture"></main></html>""")
            page.add_script_tag(url="/golf-birdiebook.js")
            page.evaluate("""() => {
                const c={name:'Golfclub am Meer',country:'Curaçao',location:'Willemstad',pars:Array(9).fill(4)};
                const r={c,date:'2025-03-07',scores:[5,4,6,4,7,5,3,4,6]};
                const mount=()=>GolfBirdiebook.mount(document.querySelector('#fixture'),{
                    getEntries:()=>JSON.parse(localStorage.getItem('bb-fixture')||'[]'),
                    saveEntries: entries=>localStorage.setItem('bb-fixture',JSON.stringify(entries)),
                    getCourses:()=>[c],getRounds:()=>[r],
                    openScorecard: round=>window.scorecardOpened=round.date,
                    openGps: (course,hole)=>window.gpsOpened=[course.name,hole]
                });
                window.remountBirdiebook=mount; window.bb=mount();
            }""")
            page.get_by_placeholder("Golfplatz, Ort oder Land").fill("curacao")
            page.get_by_role("button",name="Golfclub am Meer · 9 Loch · Curaçao").click()
            expect(page.get_by_text("Persönliche Bestleistung")).to_be_visible()
            expect(page.locator(".bb-metrics strong").first).to_have_text("5")
            page.get_by_text("Archivierte Scorekarten").click()
            page.get_by_role("button",name="Bestleistung ansehen").click()
            assert page.evaluate("window.scorecardOpened")=="2025-03-07"
            page.get_by_role("button",name="GPS für diese Bahn öffnen").click()
            assert page.evaluate("window.gpsOpened")==["Golfclub am Meer",1]
            page.get_by_label("Spielstrategie").fill("Links vorlegen")
            page.get_by_label("Eigenes Foto hinzufügen").set_input_files({"name":"pin.png","mimeType":"image/png","buffer":IMG})
            expect(page.get_by_text("Foto zum Entwurf hinzugefügt.")).to_be_visible()
            page.get_by_role("button",name="Bahnnotizen speichern").click()
            expect(page.get_by_text("Gespeichert.")).to_be_visible()
            page.get_by_label("Bahn wählen").select_option("2")
            expect(page.get_by_label("Spielstrategie")).to_have_value("")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            context.set_offline(True)
            page.evaluate("document.documentElement.lang='en'; window.remountBirdiebook()")
            page.get_by_placeholder("Course, city or country").fill("Willemstad")
            page.get_by_role("button",name="Golfclub am Meer · 9 holes · Curaçao").click()
            expect(page.get_by_label("Game plan")).to_have_value("Links vorlegen")
            expect(page.get_by_alt_text("Your hole photo 1")).to_be_visible()
            page.get_by_role("button",name="Remove photo").click()
            page.get_by_role("button",name="Save hole notes").click()
            expect(page.get_by_text("Saved.")).to_be_visible()
            assert page.evaluate("JSON.parse(localStorage.getItem('bb-fixture'))[0].photos.length")==0
            browser.close()
    finally:
        server.shutdown()
    print("Birdiebook: mobile German + English, search, hole state, history callbacks, photo save/removal and offline remount passed.")

if __name__ == "__main__":
    run()
