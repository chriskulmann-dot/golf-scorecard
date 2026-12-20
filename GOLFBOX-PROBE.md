# Rheinis Demo und Mein Golfjahr | Preview guide

## Phase 1
- Beim ersten Start: **Meine eigene Golfwelt starten** oder **Golfbag entdecken – Demo-Modus**. Später findest du die Demo unter **Einstellungen**. **Demo verlassen** kehrt zur unveränderten eigenen Golfwelt zurück. Demo-Änderungen bleiben ausschließlich in der separaten Demo-Umgebung.
- Rheini ist fiktiv. Auch Rundenergebnisse und ausdrücklich als DEMO markierte Abschläge sind Beispiele, keine offiziellen Platzratings. Porträt und Titelbild sind Illustrationen. Die Probe enthält keine Kopie eines persönlichen Backups.
- **Meine Golfwelt → Mein Golfjahr**: Jahr oder Start- und Enddatum wählen, deckungsgleichen Vorjahreszeitraum vergleichen, Reisekarte und Bestleistungen ansehen. 9- und 18-Loch-Bruttobestleistungen werden getrennt ausgewiesen. Unbekannte Besuchsdaten werden keinem Zeitraum zugeschlagen.
- PNG oder PDF lokal erstellen. Persönliches Bild nur auf Wunsch in den Export übernehmen. Es wird nichts automatisch weitergegeben.
- **English:** Open **Settings → Explore Golfbag – demo mode**, then **Exit demo** to switch back. **My Golf World → My golf year** shows a selected year or date range, prior-year comparison, travel map and local PNG/PDF downloads. Demo ratings and scores are fictitious.

Tests: 320 px Chromium, Deutsch/Englisch, direkter Einstieg und Offline-Neustart, Demo-Änderung ohne Zugriff auf die persönlichen Datensätze, Jahreswechsel/Vorjahr und PDF/PNG. Keine physischen Endgeräte getestet.

## Phase 2
**Ab aufs Grün → Spielrunde:** 18 Loch, Front Nine, Back Nine oder eigenständiger 9-Loch-Platz. Bei einem 18-Loch-Platz sind für die beiden Teilrunden getrennte offizielle Course- und Slope-Ratings nötig. Trage sie unter **Platzverwaltung → Optionale offizielle Front-/Back-Nine-Ratings** ein. Das 18-Loch-Rating wird nicht halbiert. Schlagzahlen und Stablefordpunkte zählen nur für die tatsächlich gewerteten Bahnen. Das Golfbag-Handicap bleibt eine inoffizielle Berechnung.
**English:** Select **Round layout** before starting. For a rated nine within an 18-hole course, enter the matching official ratings in Course Management. Standalone OpenGC nine-hole tees are offered only if they pass completeness checks; compare against the official scorecard before use.

## Phase 3
Unter **Einstellungen → Meine Daten und Datenschutz** liegen die vollständige Sicherung, Wiederherstellung, selektive Datenausgaben, die anonymisierte Zusammenfassung und die Sicherheitsabfrage zum Löschen persönlicher Daten. CSV/XLSX und selektive JSON-Ausgaben sind Auswertungsdateien, kein verlustfreier App-Import; dafür weiterhin die vollständige Sicherung verwenden. Die Zusammenfassung enthält nur Summen und Schlagzahlbereiche, keine Fotos, Orte, Einzeldaten, Namen, Zeitpunkte oder Freitexte. Exportiert wird lokal, GPS-Daten nur nach ausdrücklicher Auswahl.
**English:** Use **Settings → My data and privacy**. Restore from a full JSON backup, not the analytics exports or anonymous summary. See [export format reference](GOLF-PRIVACY-EXPORT.md).

## Phase 4
**Meine Daten und Datenschutz → Sichern und wiederherstellen**: Passwortgeschützte Datei lokal erstellen oder vorhandene JSON-/Golfbag-Datei prüfen. Das Passwort wird nicht gespeichert; ohne Passwort ist die verschlüsselte Datei nicht wiederherstellbar. Bei der Zusammenführung sind alle Einträge zunächst abgewählt. Konflikte werden einzeln angezeigt, unbekannte und mehrdeutige Einträge nicht automatisch übernommen. „Rückgängig“ gilt in der geöffneten Ansicht, solange seitdem keine Daten geändert wurden. Für einen Umzug zwischen unabhängig erstellten Profilen die getrennte Wiederherstellung verwenden. Die verschlüsselte Datei lässt sich derzeit nur mit dem neuen Probe-Build öffnen; bestehende JSON-Dateien bleiben zum Datenaustausch mit der Liveversion nutzbar.
**English:** Use **Create encrypted backup** or **Preview or merge a backup** in the data settings. Keep the password and a separate copy of the file. [Format and merge details](GOLF-SAFE-BACKUP.md).

## Phase 5
**Meine Golfreisen → Mein Golf-Reisetagebuch → Besuch aus Fotos erfassen**: Bis zu acht Fotos einzeln prüfen, Datum bestätigen und einen Golfplatz auswählen. Für mehr Vorschläge zunächst den OpenGC-Katalog lokal installieren. Eine Fotodatei wird nicht als Scorecard gewertet; nur nach dem Speichern entsteht ein Besuch. Bilder oder rohe Aufnahme-Positionen werden nicht abgelegt oder hochgeladen. JPEG, PNG und WebP mit EXIF werden gelesen. HEIC-Dateien und Bilder ohne passende Metadaten kannst du manuell zuordnen.
**English:** **My golf trips → My golf travel diary → Add a visit from photos**. Review and confirm each photo separately. Existing same-day visits/rounds are flagged and not duplicated by this flow.

## Phase 6
**Einstellungen → Sonnenlicht-Modus** schaltet bei Bedarf auf kontrastreiche Eingaben mit größeren Score-Tasten. Bei schmalem Bildschirm stehen die Schlagzahlen unter dem Spielernamen und die Tasten auf der rechten Seite. Standarddesign und gespeicherte Ergebnisse ändern sich nicht.
**English:** Turn **Sunlight mode** on or off in Settings. It only changes the display and remains available offline.

## Geprüft / Verified
- 184 automatisierte Fachtests, darunter Regressionstests für Scorekarten, WHS, OpenGC, Fotozuordnung und Datenexport.
- Mobilbrowser (320–390 px): Einstieg in die Demo, echte Offline-Neustarts per Service Worker, Exportdateien öffnen, 9-Loch-Mehrspieler und PDF-Vorschau, verschlüsselte Sicherung und falsches Passwort, Konfliktvorschau und Rückgängig, Duplikatschutz bei Fotobesuchen, größere Schrift und Tippen im Sonnenlicht-Modus.
- Beispiel- und Testprofile statt echter Nutzerdaten. Kein Test auf physischem iPhone oder Platz in direkter Sonne. Teil-JSON/CSV/XLSX sind keine vollständigen Wiederherstellungsdateien.

### Mein Golfjahr: Statistikdetails
Kacheln mit › öffnen die zugehörigen Details für das angezeigte Jahr oder den eigenen Zeitraum. Bestwerte öffnen die Original-Scorecard; beim Zurückgehen bleiben Jahr und Zeitraum erhalten. Ohne Daten bleibt eine Kachel inaktiv. **English:** Tiles marked › show the data for the selected period; best-result tiles open the original scorecard. Empty tiles are not clickable.
