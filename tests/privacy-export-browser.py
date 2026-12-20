"""Local/preview Chromium test; never uses actual personal data."""
import csv
from contextlib import nullcontext
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO, StringIO
import json
import os
from pathlib import Path
from threading import Thread
import zipfile

from playwright.sync_api import sync_playwright
from openpyxl import load_workbook


def run(url):
    tee = {'name': '=FAKE PERSONAL NAME', 'country': 'Fixture Country', 'tee': 'Gelb',
           'cr': 70.2, 'slope': 121, 'pars': [4]*18, 'idx': list(range(1, 19))}
    own = {'ownerId': 'fixture-owner', 'player': 'Fixture Owner', 'c': tee, 'scores': [5]*18,
           'ph': 22, 'hcp': 20, 'date': '16.12.2026', 'shotStatsV1': {'0': {'gir': False, 'putts': 0}}}
    guest = {**own, 'ownerId': 'not-my-profile', 'player': 'Private Companion'}
    fixture = {'profile': {'id': 'fixture-owner', 'name': 'Fixture Owner', 'hcp': 20},
               'courses': [tee], 'archive': [{**own, 'guests': [guest]}], 'life': [], 'heroPhoto': 'photo-secret'}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('GOLFBAG_CHROMIUM', '/usr/bin/chromium'),
                                    args=['--no-sandbox'])
        ctx = browser.new_context(is_mobile=True, has_touch=True, viewport={'width': 360, 'height': 720}, accept_downloads=True)
        page = ctx.new_page()
        page.set_default_timeout(9000)
        page.add_init_script("localStorage.setItem('golfWelcomeSeen1','1');"
                             f"if(!localStorage.getItem('golfExperience1')) localStorage.setItem('golfExperience1',{json.dumps(json.dumps(fixture))});")
        page.goto(url)
        page.wait_for_selector('#golfPrivacyTile', state='attached')
        offline = os.getenv('GOLFBAG_CHECK_OFFLINE')
        if offline:
            page.wait_for_function('navigator.serviceWorker.controller!==null')
            ctx.set_offline(True)
            page.reload()
        page.locator('nav [data-page="settings"]').click()
        page.locator('#golfPrivacyTile').click()
        dialog = page.locator('#golfPrivacyDialog')
        saved = page.evaluate("localStorage.getItem('golfExperience1')")
        dialog.get_by_text('Daten auswählen und exportieren', exact=True).click()

        def download(button):
            with page.expect_download() as action:
                dialog.get_by_role('button', name=button, exact=True).click()
            return action.value.suggested_filename, action.value.path().read_bytes()

        path, raw = download('CSV exportieren')
        assert path.endswith('.csv')
        rows = list(csv.DictReader(StringIO(raw.decode('utf-8-sig')), delimiter=';'))
        assert len(rows) == 18 and rows[0]['course'] == "'=FAKE PERSONAL NAME"
        assert 'Private Companion' not in raw.decode()

        page.locator('[data-export-area="shotStats"]').check()
        path, raw = download('CSV exportieren')
        assert path.endswith('.zip')
        with zipfile.ZipFile(BytesIO(raw)) as z:
            assert set(z.namelist()) == {'scorecards.csv', 'shot_stats.csv'}
            assert z.testzip() is None

        path, raw = download('Excel exportieren (.xlsx)')
        wb = load_workbook(BytesIO(raw))
        assert wb.sheetnames == ['Scorecards', 'Shot tracking']
        assert wb['Scorecards']['C2'].value == '=FAKE PERSONAL NAME'
        assert wb['Scorecards']['C2'].data_type == 's'
        assert wb['Shot tracking']['G2'].value is False and wb['Shot tracking']['H2'].value == 0

        dialog.get_by_text('Datensparsam teilen', exact=True).click()
        path, raw = download('Anonymisierte Zusammenfassung speichern')
        anonymous = json.loads(raw)
        assert anonymous['my_rounds'] == 1
        for secret in ['Personal', 'PERSONAL', '2026', 'fixture-owner', 'photo-secret', 'Companion']:
            assert secret not in raw.decode()
        assert saved == page.evaluate("localStorage.getItem('golfExperience1')")

        dialog.get_by_role('button', name='Schließen', exact=True).click()
        page.evaluate("document.documentElement.lang='en'")
        page.wait_for_function("document.getElementById('golfPrivacyTile').textContent.includes('privacy')")
        page.locator('#golfPrivacyTile').click()
        assert dialog.get_by_text('Privacy and backups', exact=True).is_visible()
        browser.close()


if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent.parent)
    url = os.getenv('GOLFBAG_URL')
    with (nullcontext() if url else ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)) as server:
        if not url:
            Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/'
        run(url)
    print('Privacy UI, selectable CSV/ZIP, genuine XLSX, anonymized summary, no writes and English passed.')
