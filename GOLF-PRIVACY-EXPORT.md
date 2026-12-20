# Datenschutz und Datensicherung / Privacy and backups

**DE:** Öffne in der Probeversion **Einstellungen → Datenschutz und Datensicherung**. Die vollständige Sicherung funktioniert weiterhin mit dem bisherigen JSON-Format. Eine vollständige, unverschlüsselte Sicherung kann personenbezogene Angaben, Mitspieler, Fotos und GPS-Koordinaten enthalten. Sichere sie nur an einem privaten Ort. Ein separat geladener OpenGC-Katalog wird nicht in die persönliche Sicherung kopiert.

Unter **Daten auswählen und exportieren** kreuzt du die gewünschten Bereiche an. Standortdaten sind standardmäßig aus und erfordern eine zusätzliche Bestätigung. Eine CSV-Datei wird bei genau einer Tabelle geladen; bei mehreren Tabellen enthält eine ZIP-Datei je Tabelle eine CSV. Excel erstellt eine lokale XLSX-Arbeitsmappe mit separaten Tabellen. Die anonymisierte Zusammenfassung enthält nur Gesamtzahlen und grobe 18-Loch-Schlagzahlbereiche, keine Original-Scorekarten, Namen, Profile, Platznamen, Daten, Fotos, Notizen oder Koordinaten. Auch ungewöhnliche Summen oder Punktmuster können wiedererkennbar sein. Prüfe die Datei, bevor du sie teilst. Es wird nichts automatisch geteilt.

**EN:** Go to **Settings → Privacy and backups**. The existing complete JSON backup remains the way to restore your data. An unencrypted full backup may contain personal details, companions, photos and GPS coordinates, so keep it private. The separately downloaded OpenGC catalogue is not copied into the personal backup.

Under **Select and export data**, choose the data areas. Exact location data is off by default and requires additional confirmation. A single table downloads as CSV; multiple tables download as a ZIP containing one CSV per table. Excel produces a local XLSX workbook with separate sheets. The anonymized summary has only total counts and broad 18-hole gross score bands. It omits original scorecards, names, profiles, course names, dates, photos, notes and coordinates. Even unusual totals or score patterns may still be recognizable. Review the file before sharing it. Nothing is shared automatically.

## Format

- Headers are stable English machine names. ISO calendar days are YYYY-MM-DD; month/year-only visit dates retain their precision. UTC timestamps in measurement exports are ISO 8601.
- CSV is UTF-8 with BOM, CRLF, and quoted text. German locale uses semicolon separators and a decimal comma; English locale uses commas and decimal points. Text that could be parsed as a spreadsheet formula gains a leading apostrophe as protection. In XLSX, user strings are typed as plain inline strings, never formulas; numeric and boolean cells retain their native type. See [Microsoft's SpreadsheetML workbook structure](https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/structure-of-a-spreadsheetml-document).
- Per-hole scorecards and optional shot-tracking tables share a generated round ID within the same export. Clubs and club-distance records similarly share a generated club ID. These are export-local keys, not account or import IDs.
- Unknown, open and not-collected values are empty. A recorded zero remains zero. An explicit pickup is marked X, not approximated by a raw score. Some 9-hole layouts have only the observed nine holes. Golfbag’s official, manually entered, and derived handicap histories are separate record types. The SD and adjusted gross on scorecard rows are round values, not per-hole values.
- GPS contains only explicitly selected saved personal observations. Public downloaded map geometry and transient browser locations are not mixed in. Exported points may include exact coordinates, time, accuracy and measurement source. OpenGC source credits remain on selected course/scorecard rows that carry that source.
- `golfbag-selective-v1` JSON is an archive of selected categories and may include the fields and files recorded within them. It intentionally does **not** resemble a full app backup. `golfbag-anonymized-summary-v1` has synthetic field names and aggregate counts only. Neither format, nor CSV/XLSX, is accepted as a replacement backup. Lossless restoration currently uses the complete JSON backup; selective reimport needs separate conflict and source handling.

## Developer wiring

Bundle `golf-tabular.js`, `golf-data-export.js`, `golf-privacy.js`, and `golf-privacy.css` and add them to the preview service worker asset list. Load the JS in the given order after the base app, then call:

```js
GolfPrivacyCenter.bindApp({
  // Optional, app-specific deletion adapter; by default no delete action is shown.
  deleteLocal: async () => { /* delete the app's local personal data, then return true */ },
  // Optional phase-4 controls. Advanced actions remain unavailable until wired.
  mountBackupExtras: host => { /* append merge/encrypted backup controls */ }
});
```

`backupFull` and `restoreFull` default to the existing functions. Full local deletion must remain app-origin scoped and use the typed confirmation plus explicit confirmation dialog. Previously created files, other devices and the other deployment origin are separate.

- `node --test golf-data-export.test.cjs`
- `GOLFBAG_CHROMIUM=/path/to/chromium python tests/privacy-export-browser.py` requires Playwright and openpyxl. Optional `GOLFBAG_CHECK_OFFLINE=1` verifies offline using the new service worker asset list; `GOLFBAG_URL` changes the test origin.
