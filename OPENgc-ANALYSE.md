# OpenGC – Probeversion, Dezember 2026

Quelle: vom Nutzer bereitgestellter vollständiger Export vom 01.12.2026 (ODbL 1.0), SHA-256 797efce93145e355acb21c14d8fcc96423013e7e6147e071a7077a9cd3208a3f.

## Audit
- 31.102 eindeutige Kurs-IDs, 30.444 Club-IDs, 182 Länderbezeichnungen (keine Prüfung auf souveräne Staaten).
- 26.062 Einträge mit 18, 4.166 mit 9 Löchern; andere Größen bis 136 Löcher.
- 9.173 mit mindestens einem Tee, 20.893 Tee-Datensätze; 5.541 davon "Course Layout"; 8.314 mit Standardwertpaar 71/113 oder 35/113 (Verdachtsfälle, keine Aussage, dass alle falsch sind).
- Vier numerisch fehlende/unplausible CR (Auditbereich 25–90), keine Slope außerhalb ganzzahlig 55–155. 17.086 Tee-Datensätze haben 18 aufsteigende, eindeutige Lochnummern, SI 1–18 je einmal, Par 3–6.
- 15.473 explizite Rating-Kategorien (Herren/Damen); 14.891 Varianten bei 2.596 Kursen bestehen konservativen Vorfilter: 18 Löcher, kein Course Layout, CR 50–90, ganzzahliger Slope 55–155, explizite Kategorie und kein verdächtiges Standardpaar. Keine offizielle Validierung.
- 6.172 Tees ohne Einheit; 5.538 ohne positive Bahnlängen. Längen nur mit expliziten Einheiten übernehmen.
- 31.097 numerisch plausible Standortkoordinaten, fünf fehlen, 3.939 ohne Ort. 68.849 Lochkoordinaten über alle Tees (können sich wiederholen); unklare Semantik. Nur Safaa Golf Club, Saudi-Arabien, hat explizite holeLayouts (9); keine automatischen Grünziele.
- Unicode-erhaltender Namensabgleich markiert 3.321 Datensätze mit gleicher normalisierter Bezeichnung im selben Land. Kein automatisches Zusammenführen (verschiedene Anlagen/Loops, generische Namen). Ein separater ASCII-Audit ergibt 1.267 Gruppen/6.301 Einträge, kollabiert jedoch insbesondere asiatische Namen; deshalb NICHT zur Deduplizierung verwendet. 624 Paare des ASCII-Audits innerhalb 1 km sind lediglich Prüfhinweise.
- Quellen: OSM 14.407; OpenGolfAPI 9.994; yardage-hub 5.310; teetime 1.321; OpenGC 52; NicerGolfJournal 18.
- COMMUNITY_VERIFIED 14.422, UNVERIFIED 16.679, ADMIN_VERIFIED 1; kein Nachweis offizieller Ratings.

## Projektabgleich
Development enthält manuell gepflegte Scores (name, tee, cr, slope, pars, idx) sowie eigene GPS-Module. Editor und Rundenstart verlangen 18 Löcher. App-Spielstand in localStorage golfExperience1; courseKey = [name,tee]; historische Scores haben eigene Platzkopien. Das OpenGC-Verzeichnis ist separat in IndexedDB, kein automatischer Merge. Nur bei expliziter Bestätigung eines zulässigen neuen Abschlags wird eine Kopie mit Herkunft angehängt; manuell bekannte/gelöschte Namen konservativ blockiert; zusätzliche abweichende Abschläge eines bereits explizit importierten OpenGC-Kurses sind einzeln möglich. Keine Änderung der vorhandenen Kurse, Archive, Reisen, Adminregeln oder GPS-Daten. Lokale Plätze: Guavaberry vorhanden, nicht im Export auffindbar; Tierra del Sol, Royal St. Kitts, La Estancia und Cedar Valley im Export ohne Tees; Mullet Bay mit einem Tee; Markkleeberg zwei; Artland und Golfpark Leipzig je vier. Kein Gleichsetzen allein nach Namensähnlichkeit.

## Betrieb
Auf diesem isolierten Entwicklungszweig: Golfplatzverwaltung > OpenGC; die Originaldatei auswählen. Verarbeitung in Web Worker, danach komprimierter separater IndexedDB-Speicher (ca. 3,58 MB GZIP; im Arbeitsspeicher ca. 49 MB JSON plus Parsing-Overhead). Suche nach Name/Club/Stadt/Land, 30 Treffer je Seite. Suchfilter Rating-Kandidaten. Bei neuen Monatsdateien bewusst erneut importieren; kataloginterner atomarer Wechsel, kein Auto-Update. App-Shell und Worker müssen einmal erfolgreich per Service Worker geladen werden; Browser können Speicher löschen. Keine Live-Veröffentlichung. Keine automatische GPS-Ableitung. Bei Browser ohne GZIP-DecompressionStream Datei vorher entpacken.
 
ODbL: separater Katalog enthält Originalquellenobjekte und vollständige Lizenznotiz, Quellen pro Kurs sichtbar, Export maschinenlesbar mit Attribution pro Datensatz. Die Datenbank ist unter ODbL 1.0 verfügbar: https://opendatacommons.org/licenses/odbl/1-0/. App-Quellcode und private Daten getrennt, separate Lizenzen. Vor Veröffentlichung auch Quellenhinweise in Scorecard/PDF und ggf. alle sonstigen abgeleiteten öffentlichen Ausgaben prüfen.

Import und komprimiertes erneutes Laden per Worker mit Originaldatei sowie ungültiger Datei im Node-Web-API-Test erfolgreich. Browser-End-to-End-Test konnte nicht laufen, da Chromium-Binary in der Testumgebung fehlt.

Test: node opengc-test.cjs /pfad/zum/opengc-courses-odbl-2026-12.json.gz (Fixture Dezember 2026).
