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
In der Probeversion: **Platzsuche → OpenGC – Golfplätze weltweit (offline)**. Den vollständigen Originalexport oder einen aufbereiteten Golfbag-Katalog einmal als JSON/GZIP auswählen. Kein automatischer Download. Danach läuft die Suche ohne Internet und die Weltkarte lässt sich zwischen persönlichen Plätzen und allen verfügbaren OpenGC-Platzlagen umschalten. Katalogstandorte zählen nicht zur Reisestatistik und sind keine GPS-Ziele.

Die Katalogdaten werden getrennt vom Spielstand im Browser gespeichert (IndexedDB). Erst beim Öffnen von Suche oder Kartenebene lädt der Worker den Katalog; die Hauptseite erhält nur die Trefferseite bzw. die kompakten Standortdaten. Pro Seite 30 Treffer, Abschlag-Details erst beim Aufklappen. Suche nach Platz, Club, Ort oder Land (deutsche und englische Ländernamen). Bereits geführte Namen und Historieneinträge werden mit Hinweis markiert, nicht automatisch zugeordnet.

Neun-Loch-, Standort- und unplausible Rating-Datensätze bleiben in der Vorschau. Nur strukturell plausible 18-Loch-Kandidaten mit expliziter Rating-Kategorie lassen sich nach Abgleich mit der offiziellen Scorekarte einzeln oder als Auswahl kopieren. Namensgleichheit ist nur ein Prüfhinweis. Konflikte mit bestehenden oder gelöschten lokalen Abschlägen blockieren die gesamte Auswahl ohne Schreibvorgang. Keine automatische Änderung von Club-, Runden- oder GPS-Daten.

Katalog beim Monatswechsel bewusst erneut importieren; der bisherige Katalog bleibt auch bei abgebrochenem oder ungültigem Upload erhalten. App-Shell und Worker müssen zuerst einmal erfolgreich mit Internet geladen werden. Offline-Speicher kann vom Betriebssystem freigegeben werden; darum Quelldatei aufheben. Bei älteren Browsern ohne GZIP-Unterstützung die Datei vor dem Import als JSON entpacken.

ODbL: separater Katalog enthält Originalquellenobjekte und vollständige Lizenznotiz, Quellen pro Kurs sichtbar, Export maschinenlesbar mit Attribution pro Datensatz. Die Datenbank ist unter ODbL 1.0 verfügbar: https://opendatacommons.org/licenses/odbl/1-0/. App-Quellcode und private Daten getrennt, separate Lizenzen. Scorekarten, Archiv und PDF zeigen die Herkunft für übernommene OpenGC-Datensätze.

Den aktuellen Browser-Teststand und die Grenzen der Prüfung dokumentiert [OPENGC-TESTBERICHT.md](OPENGC-TESTBERICHT.md).

Test: node opengc-test.cjs /pfad/zum/opengc-courses-odbl-2026-12.json.gz (Fixture Dezember 2026).

## Monatliche Aktualisierung (nur Probe)
1. Vollständigen, lizenzierten Export von OpenGC beziehen; keine privaten Sicherungen, persönlichen GPS-Daten oder App-Archive verwenden.
2. Lokal `node opengc-prepare.cjs QUELLEXPORT.json.gz Golfbag_OpenGC_YYYY-MM.json.gz VORMONAT.json.gz` ausführen (Vorversion beim ersten Lauf weglassen, Quelldateinamen ersetzen). Ausgabe enthält Zeitstempel, Anzahl, Quellenzahl und Prüfsummen. Das Skript schreibt ausschließlich eine neue Datei, bewahrt Quellennachweise und Anmerkungen, verweigert gleiche/ältere Versionen bei Vergleich und überschreibt keine vorhandene Datei.
3. Änderungen am Bestand, auffällige Abgänge und Quellen vor Freigabe prüfen. Original und normalisierte Fassung in der Probe importieren, Suchen, Offline-Neustart und unveränderte private Daten prüfen. Vorherige Datei für Rücknahme aufbewahren. Keine automatische Veröffentlichung, kein automatisches Überschreiben von Kursen.
4. Falls die aufbereitete Datenbank verteilt wird, separate kostenlose, maschinenlesbare Version samt Quellen- und Lizenzhinweisen anbieten; keine Nutzerdaten beigeben. Siehe [ODbL 1.0 §§ 4.2–4.6](https://opendatacommons.org/licenses/odbl/1-0/).

Übernommene Abschläge behalten den OpenGC-Quellennachweis je Kurs in der Spiel- und Archivansicht und im PDF-Fuß jeder Seite. Der Hinweis bezieht sich auf die Platzdaten, nicht auf private Spielergebnisse oder offiziell bestätigte Ratings. Lizenz und [OpenGC-Datenbank](https://www.opengc.net/courses) sind im PDF auch als ausgeschriebene Adressen verfügbar.
