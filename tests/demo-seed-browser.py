"""Render the synthetic seed through app entry points without touching user storage."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
import shutil
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get("GOLFBAG_CHROMIUM") or shutil.which("chromium"),args=["--no-sandbox"])
    ct=b.new_context(**{**pw.devices["Pixel 7"],"viewport":{"width":320,"height":780}})
    ct.add_init_script("localStorage.setItem('golfWelcomeSeen1','1')")
    pg=ct.new_page()
    errors=[];pg.on("pageerror",lambda e:errors.append(str(e)))
    pg.goto(f"http://127.0.0.1:{server.server_port}/")
    pg.add_script_tag(url="/golf-demo-photos.js")
    pg.add_script_tag(url="/golf-demo-seed.js")
    prior=pg.evaluate("localStorage.getItem('golfExperience1')")
    pg.evaluate("""()=>{data=GolfDemoSeed.create();
      GolfDemoSeed.finish(data,{placeKey:GolfPersonal.courseKey,whs:GolfbagWHS,dreams:golfMissionDreams()});
      options();loadCourse();profileUI();renderHeroPhoto();renderArchive();
    }""")
    expect(pg.locator("#profileHeader")).to_contain_text("Rheini")
    expect(pg.locator("#heroPhoto")).to_be_visible()
    assert pg.locator("#heroPhoto").evaluate("img=>img.naturalWidth>300")
    assert pg.evaluate("golfbagWHSData().rounds.length")>=35
    assert pg.evaluate("golfMissionDreams().some(g=>g.name==='GolfPark Leipzig'&&g.qualified)")
    assert pg.evaluate("GolfPersonal.records().roster.allCourses.size")>=20
    assert pg.evaluate("GolfPersonal.validate(data.golfPersonalV1)")
    assert pg.evaluate("localStorage.getItem('golfExperience1')")==prior
    def open_tile(name):
        pg.evaluate("openStats('performance')")
        pg.locator("#"+name).click()
        dialog=pg.get_by_role("dialog")
        expect(dialog).to_be_visible()
        return dialog
    def close(dialog):
        dialog.get_by_role("button",name="Schließen",exact=True).click()
    d=open_tile("golfMissionsTile")
    expect(d).to_contain_text("Unter 100 Schläge")
    expect(d).to_contain_text("Traumrunde Leipzig vervollständigen")
    close(d)
    d=open_tile("golfWeaknessTile")
    d.get_by_role("searchbox").fill("Leipzig")
    d.locator(".gw-suggestions button").first.click()
    expect(d.locator(".gw-grid button")).to_have_count(18)
    close(d)
    d=open_tile("golfBirdiebookTile")
    d.get_by_role("searchbox").fill("Leipzig")
    d.locator(".bb-suggestions button").first.click()
    expect(d.locator("textarea").first).to_have_value("Demo: Erst einmal sicher ins Spiel kommen.")
    expect(d.locator(".bb-photos img")).to_be_visible()
    close(d)
    d=open_tile("golfClubsTile")
    expect(d).to_contain_text("Demo Driver")
    close(d)
    d=open_tile("golfShotStatsTile")
    expect(d).to_contain_text("Putts")
    close(d)
    assert not errors,errors
    b.close()
server.shutdown()
print("Rheini demo seed: real 320px app cards, portrait/cover, WHS, roster, Dream Round, missions, weak spots, populated Birdiebook, bag and shot stats.")
