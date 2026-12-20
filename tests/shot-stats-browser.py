"""Chromium smoke test: from preference to round entry and archiving.

Run against the integrated checkout or a served probe build using GOLFBAG_URL.
"""
import json
import os
from contextlib import nullcontext
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(Path(__file__).resolve().parent.parent), **kw)

    def log_message(self, *a):
        pass


def test(url):
    profile = {"id": "fixture-owner", "name": "Player", "hcp": 20}
    tee = {"name": "Fixture Country Club", "tee": "Yellow", "cr": 72, "slope": 120,
           "pars": [4, 3, 5] * 6, "idx": list(range(1, 19))}
    round_ = {"ownerId": profile["id"], "player": profile["name"], "c": tee,
              "hcp": 20, "ph": 21, "date": "19.12.2026", "scores": [4] * 18,
              "flightHole": 0, "guests": []}
    old = {**round_, "date": "03.12.2026"}
    fixture = {"profile": profile, "courses": [tee], "archive": [old], "round": round_}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("GOLFBAG_CHROMIUM", "/usr/bin/chromium"),
            args=["--no-sandbox"])
        context = browser.new_context(is_mobile=True, has_touch=True, viewport={"width": 360, "height": 720},
                                      accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(4500)
        page.on("pageerror", lambda e: print(e))
        page.add_init_script(f"if (!localStorage.getItem('golfExperience1')) localStorage.setItem('golfExperience1',{json.dumps(json.dumps(fixture))});")
        page.on("dialog", lambda d: d.accept())
        page.goto(url)
        page.evaluate("document.getElementById('golfWelcome').close()")
        page.locator('nav button[data-page="round"]').click()
        assert page.locator('#roundBody .hole-mode').is_visible()
        assert not page.locator('[data-shot-hole]').count()
        page.locator('nav button[data-page="settings"]').click()
        page.locator('#golfShotPreference summary').click()
        page.locator('#golfShotPreference input').check()
        page.locator('nav button[data-page="round"]').click()
        page.locator('[data-shot-hole="1"] summary').click()
        page.locator('[data-shot-field="fairway"]').select_option("left")
        page.locator('[data-shot-field="gir"]').select_option("false")
        page.locator('[data-shot-field="putts"]').fill("0")
        page.locator('[data-shot-field="putts"]').blur()
        assert page.evaluate("data.round.shotStatsV1") == {"0": {"fairway": "left", "gir": False, "putts": 0}}
        page.locator('.hole-head [data-move="1"]').click()
        page.locator('[data-shot-hole="2"] summary').click()
        assert not page.locator('[data-shot-field="fairway"]').count()
        page.locator('[data-shot-field="sandSave"]').select_option("true")
        page.evaluate("show('settings'); document.documentElement.lang='en'")
        page.wait_for_function("document.querySelector('#golfShotPreference').textContent.includes('Enable advanced score entry')")
        if not page.locator('#golfShotPreference input').is_visible():
            page.locator('#golfShotPreference summary').click()
        page.locator('#golfShotPreference input').uncheck()
        page.locator('nav button[data-page="round"]').click()
        assert not page.locator('[data-shot-hole]').count()
        page.evaluate("finish()")
        page.evaluate("viewRound(0)")
        page.locator('.shot-stats-round summary').click()
        text = page.locator('.shot-stats-round').inner_text()
        assert "2 holes with recorded details" in text
        assert "Sand save\n100 %" in text
        assert page.evaluate("data.archive.map(r=>r.scores)") == [[4] * 18] * 2
        assert page.evaluate("data.archive[1].shotStatsV1===undefined")
        page.evaluate("openStats('performance')")
        page.locator('#golfShotStatsTile').click()
        detail=page.get_by_role('dialog')
        date=detail.locator('input[type=date]').first
        date.fill("2026-12-20")
        assert "No advanced shot data" in detail.inner_text()
        date.fill("2026-12-18")
        assert "2 holes with recorded details" in detail.inner_text()
        detail.get_by_role('button',name='Close',exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth<=360")
        page.evaluate("show('settings')")
        with page.expect_download() as dl:
            page.evaluate("backup()")
        saved=json.loads(dl.value.path().read_text())
        assert saved["archive"][0]["shotStatsV1"] == {"0": {"fairway":"left","gir":False,"putts":0}, "1":{"sandSave":True}}
        assert "shotStatsV1" not in saved["archive"][1]
        page.evaluate("data.archive=[]; persist()")
        page.locator('input[onchange="restore(this)"]').set_input_files({
            'name': 'restored.json', 'mimeType': 'application/json', 'buffer': json.dumps(saved).encode()})
        page.wait_for_function("data.archive?.[0]?.shotStatsV1?.[1]?.sandSave===true")
        if os.getenv("GOLFBAG_CHECK_OFFLINE"):
            page.wait_for_function("navigator.serviceWorker.controller!==null")
            context.set_offline(True)
            page.reload()
            page.wait_for_function("data.archive?.[0]?.shotStatsV1?.[1]?.sandSave===true")
            page.evaluate("viewRound(0)")
            assert page.locator('.shot-stats-round summary').is_visible()
        browser.close()


if __name__ == "__main__":
    url=os.environ.get("GOLFBAG_URL")
    with (nullcontext() if url else ThreadingHTTPServer(("127.0.0.1", 0), Handler)) as server:
        if not url:
            Thread(target=server.serve_forever, daemon=True).start()
            url=f"http://127.0.0.1:{server.server_port}/"
        test(url)
    print("Shot stats: default off, owner round, explicit 0/false, archive, period, mobile, English, backup passed.")
