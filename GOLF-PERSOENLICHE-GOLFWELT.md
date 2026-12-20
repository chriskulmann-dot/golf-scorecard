# Persönliche Golfwelt (Live) / Personal golf world (live)

Der GPS-Caddie und der OpenGC-Katalog bleiben in der Probeversion. Profil, Scorekarten, Handicap-Rechnung,
Reisezähler und OpenGC-Katalog behalten ihre jeweiligen Datenquellen. Persönliche
Zusatzdaten sind pro Profil unter `golfPersonalV1` in der regulären Datensicherung
enthalten. Ältere Sicherungen ohne diesen Bereich lassen ihn beim Wiederherstellen
unverändert. Ungültige neue Zusatzdaten werden vor dem Wiederherstellen abgelehnt.

## Phase 1: Meine Spielstatistik / My playing statistics

- **Meine Schwachstellen / My weak spots**: Eigene Archivkarten auswerten. Platz,
  Layout und Abschlag auswählen; Bahn auf der Übersicht oder in der Rangliste antippen.
  Fehlende Schläge oder Par-Werte bleiben unbekannt. X („aufgehoben“) wird separat
  gezählt und nicht als tatsächlicher Schlagwert gewertet. Die Form vergleicht nur
  gleich große Blöcke datierter Einzelergebnisse derselben Bahn.
- **Meine Golfmissionen / My golf missions**: Ziel auswählen oder eigenes Ziel
  anlegen. Automatische Ziele greifen auf Runden, Golfpass, Handicap-Historie und
  Traumrunde zu; freie Ziele haben einen eigenen Fortschrittszähler. Rekordziele
  beziehen sich auf vollständige 18-Loch-Ergebnisse. Eine Mission verändert keine
  Golfplatz- oder Rundendaten.

Backup: **Einstellungen → Datensicherung**. Die Module sind nach einmaligem Laden
mit aktivem Offline-Cache ohne Verbindung verwendbar.

## English

From **My Golf World → My playing statistics**, open **My weak spots** or
**My golf missions**. Compare recorded hole outcomes by course, layout and tee.
Unknown scores are not zeros; picked-up holes are separate from gross strokes.
Goal progress can include historical rounds, visits, dream rounds and handicap
history, depending on the goal. Personal add-ons can be restored using the usual
**Settings → Backup** and never write to the scoring or handicap engine.

## Phase 2: Birdiebook und Reisetagebuch / Birdie book and travel diary

- **Meine Spielstatistik → Mein Birdiebook**: Golfplatz/Layout suchen, Bahn
  auswählen und Notizen, Strategie oder Fotos speichern. Verfügbare historische
  Ergebnisse öffnen. GPS-Bahndaten sind nur in der Probeversion verknüpft. Persönliche Notizen verändern nie den
  zentralen Platzeintrag. Die Fotoauflösung wird für lokale Sicherungen reduziert.
- **Meine Golfwelt → Meine Golfreisen → Mein Golf-Reisetagebuch**: Vorhandenen
  Besuch auswählen und Fotos, Bewertung, Greenfee, Lieblingsbahn und Erlebnisse
  ergänzen. Wunschplätze sind eine getrennte Weltkartenebene und zählen nicht
  als besucht oder gespielt. Ein Wunsch ohne sichere Position erscheint nur in
  der Liste, nicht als erfundene Kartenmarkierung.

Open **My playing statistics → My birdie book** for local, layout-specific hole
notes and images. In **My golf trips → My Golf Travel Diary**, add memories to
existing visits and manage wishlist courses without changing travel totals.

## Phase 3: Schläger und Schlagstatistik / Clubs and shot statistics

- **Meine Spielstatistik → Mein Golfbag**: Eigene Schläger, Richtwerte und
  tatsächlich erfasste Distanzen verwalten. „Typisch“ ist der Median. Maße
  werden zwischen Metern und Yards umgerechnet, nicht neu gespeichert.
- **Einstellungen → Erweiterte Scoreeingabe**: Freiwillige Lochangaben
  aktivieren. Runde unverändert spielen; zusätzliche Werte separat pro Bahn
  und nur für das eigene Profil speichern. Die Schlagstatistik in
  **Meine Spielstatistik** nach Platz und Zeitraum filtern. Leere Felder und
  alte Karten zählen nicht als Null oder Nein.

In **My playing statistics**, open **My golf bag** or **My shot statistics**.
Enable advanced score entry in **Settings**. You can turn it back off at any time
without deleting previously recorded data.

## Nur Probeversion: GPS-Caddie / Preview only: GPS caddie

In der GPS-Entfernung des GPS-Testbereichs im Live-GPS-Modus am Ball starten,
am nächsten Ball beenden, Schläger auswählen und den Schlag gezielt speichern.
Nur Distanz, Genauigkeit und Zeitpunkt werden gespeichert, keine GPS-Positionen.
Simulationen können keine persönlichen Schläge speichern. Empfehlungen sind
optional und benötigen eine zugeordnete Grünmitte, eine genaue aktuelle Position
und mindestens fünf konsistente, hinreichend genaue GPS-Schläge. Sie beziehen
sich auf Gesamtdistanz, nicht Carry; Wetter und Höhe fließen nicht ein.

In live GPS mode, measure start and finish, then explicitly save the result to a
club. Simulation never records a personal shot. The optional recommendation is
a total-distance estimate. The browser verification uses emulated geolocation,
not a field measurement on a real course.

## Phase 5: Private Spielformen / Private formats

Über **Ab aufs Grün → Weitere Spielformen** stehen getrennte Wettkampf-Scorecards
für Brutto-Matchplay, Vierball-Zählspiel, Scramble, Texas Scramble und private
Brutto-Turniere bereit. Eine private Liga bündelt gespeicherte Wettbewerbe
derselben Spielform. Für Texas Scramble werden die gewählten Abschläge je
Teammitglied dokumentiert; die Mindestzahl ist eine lokale Turnierregel.
Die Liga nutzt eigene, angezeigte Punkte. Es gibt keine offizielle Turnier-
Meldung, keine automatische Stechloch-Wertung und keine Netto-Teamvorgabe.
Private Ergebnisse sind nicht Teil der persönlichen Handicap-Rechnung.

Open **Start a round → Other formats** for private gross competitions and a
local league table. Rules are explained in the format view. Existing everyday
scorecards, scores and personal handicap computations are unchanged.

## Verifikation

Automatisierte Logiktests mit `node --test *.test.cjs`. Browser-Funktionstests
in `tests/` verwenden Testprofile und ein kleines mobiles Chromium-Fenster.
Darunter: Backup und ältere Sicherung, Offline-Neustart, historische Daten,
Sprachwechsel, getrennte Wunschkarte, GPS-Simulation und private Rangliste.
GPS wurde mit emulierten Browserpositionen geprüft. Ein Gerätetest auf dem Platz
und ein echter iPhone-Test bleiben offen.
