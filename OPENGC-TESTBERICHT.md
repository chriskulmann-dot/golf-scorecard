# OpenGC-Integration: Prüfbericht zur Probeversion
**Katalogstand 1. Dezember 2026 · Prüfung 20. Dezember 2026**

## Was sich geändert hat

- **Platzsuche:** Name, Club, Ort und Land (Deutsch und Englisch), Länderflaggen, Filter für Rating-Kandidaten. Hinweise auf bereits geführte Plätze und persönliche Historie. Keine automatische Zuordnung.
- **Abschläge:** Einzeln oder als Auswahl kopierbar, erst nach Bestätigung des Abgleichs mit der offiziellen Scorekarte. Konflikte mit lokal gepflegten oder gelöschten Abschlägen blockieren die ganze Auswahl. Unklare Rating-Kategorien, fehlende/ungültige Daten und verdächtige Standardwerte werden nicht freigegeben. 9-Loch-Datensätze bleiben ausdrücklich Vorschau und werden nicht künstlich auf 18 Löcher aufgefüllt.
- **Weltkarte:** Umschaltbar zwischen persönlichen Plätzen und OpenGC. 31.097 plausible Platzstandorte als zoomabhängige Gruppen; fünf Einträge bleiben ohne Punkt. Das Verzeichnis verändert weder Reisestatistik noch GPS-Vermessungen und liefert keine Grünziele.
- **Offline und Speicher:** Komprimierter, separater IndexedDB-Katalog. Laden erst beim Öffnen der Suche oder der OpenGC-Kartenebene. Filterung im Worker; nur sichtbare Treffer werden in die Oberfläche übertragen. Aufklappen lädt nur die Details des ausgewählten Platzes.
- **Herkunft:** [OpenGC](https://www.opengc.net/courses), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) und vorhandene Anbieterhinweise bei Suchtreffern, übernommenen Scorekarten und auf der PDF-Ausgabe. Kein persönlicher Spielstand im Katalogexport. Monatliche Aufbereitung dokumentiert und als lokales Skript vorbereitet; keine automatische Aktualisierung ohne bewussten Import.

## Tests und Messwerte

| Prüfung | Ergebnis |
| --- | --- |
| 119 automatisierte Regressions- und Datentests | bestanden |
| Originalexport und aufbereiteter GZIP-Katalog | je 31.102 Einträge in Chromium und WebKit |
| Fehlgeschlagener Dateiimport | bisheriger Katalog und persönliche Daten unverändert |
| Browserprozess geschlossen und ohne Netz wieder geöffnet | Suche in Chromium und WebKit verfügbar |
| Weltkartenebene offline | 31.097 gültige Punkte, im Chromium-Test 45 sichtbare Gruppen beim Startzoom |
| Zwei Abschläge gemeinsam übernommen; bestehende Daten vor/nach Import verglichen | beide neuen Abschläge gespeichert, bestehende unverändert; Konflikt blockiert |
| 9-Loch-Vorschau, deutsche Ländersuche, englische Oberfläche | geprüft |
| Archiv-Scorekarte und PDF | Herkunft sichtbar; im erzeugten PDF gerenderte Fußzeile geprüft |
| Rohdaten-Audit | 2.596 Plätze mit insgesamt 14.891 vorgefilterten Kandidaten; 3.321 namensgleiche Einträge, keine automatische Zusammenführung |

**Messwerte dieser Testumgebung, keine Zeiten für echte Handys:** Chromium: Originaldatei ca. 3,8 s und aufbereitete Datei ca. 2,3–2,8 s. Offline-Katalog nach Browserneustart ca. 1,1 s (vorher 2,7 s in derselben Umgebung). WebKit: Originaldatei ca. 3,9 s, aufbereitet ca. 2,3 s, offline ca. 2,1 s. Suche ca. 0,19–0,22 s inklusive Eingabepause und Rendering. Katalog im Browserspeicher ca. 3,58 MB komprimiert. Kein belastbarer Spitzen-RAM-Wert für Mobilgeräte erhoben.

## Offen / bewusst nicht freigegeben

- Die Browserprüfung lief mit Pixel-7- und iPhone-13-Profilen (Chromium bzw. WebKit). Echter Android-/iPhone-Homescreen-Start im Flugmodus, Speicherverhalten unter iOS und native PDF-Freigabe sind noch auf physischen Geräten zu prüfen. Für WebKit wurde der lokale Webserver für den Offline-Test tatsächlich abgeschaltet.
- Plausible Ratings sind keine offiziell verifizierten Ratings. 9-Loch-Ratings werden erst unterstützt, wenn die App sie ohne Auffüllen nativ übernehmen kann.
- Keine Freigabe unklarer Koordinaten für die Entfernungsmessung. Kein Publizieren in der Liveversion.

### Reproduzieren

`node --test *.test.cjs` · `node opengc-test.cjs /pfad/zum/opengc-courses-odbl-2026-12.json.gz` · `python tests/opengc-browser.py . --fixtures /pfad/zu/beiden/dateien --engine chromium` (oder `webkit`; Python Playwright mit dem jeweiligen Browser erforderlich).
