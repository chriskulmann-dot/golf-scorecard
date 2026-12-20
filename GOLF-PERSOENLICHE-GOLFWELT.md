# Persönliche Golfwelt (Probeversion) / Personal golf world (preview)

Keine Veröffentlichung in der Liveversion. Profil, Scorekarten, Handicap-Rechnung,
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
  Ergebnisse und GPS-Bahndaten öffnen. Persönliche Notizen verändern nie den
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
