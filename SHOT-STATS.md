# Persönliche Schlagstatistik / Personal shot statistics

**DE:** Unter **Einstellungen → Schlagstatistik** lässt sich die erweiterte Scoreeingabe freiwillig einschalten. Im Bahnmodus deiner eigenen Runde erscheint dann ein aufklappbarer Bereich **Schlagstatistik**. Die normale Schlagzahl wird weiterhin wie gewohnt eingegeben. „Keine Angabe“ zählt nicht als Null oder als Fehlschlag. Fairway-Daten werden nur auf Bahnen ab Par 4 ausgewertet. Markiere bei Up & Down und Sand Save nur tatsächliche Versuche, unabhängig vom Erfolg. Die Scorecard im Archiv zeigt die Auswertung der Runde, die Spielstatistik fasst erfasste Runden nach Platz und Zeitraum zusammen. Das Ausschalten löscht keine Daten und verändert kein Handicap.

**EN:** Go to **Settings → Shot tracking** to opt in. In hole mode on your own round, expand **Shot tracking** to add details. Record the regular score as before. “Not recorded” is not a zero or a miss. Fairway figures count only on par-4-or-longer holes. Record actual attempts for up-and-downs and sand saves, whether successful or not. Archived scorecards show the round summary; playing statistics aggregate across rounds with course and date filters. Turning tracking off neither deletes your details nor affects your handicap.

## Integration

- Bundle `golf-shot-stats.js`, `golf-shot-stats.css` in the probe service worker's asset list. The narrow `index.html` diff wires assets, hole renderer, and backup validation. Since the restore function is a single-line function edited by other phases, merge its guard semantically instead of applying the whole line over those edits.
- Create the optional Shot Statistics action in **Meine Spielstatistik**. In its host call `GolfShotStats.mountStats(host,{rounds,placeFor})`: `rounds=ownRounds()`; derive `placeFor(r)` from `golfPlayedRoster(rounds.map(r=>({r})),ownLife()).courseByRound` so duplicate clubs follow normal play statistics.
- Existing app backup includes `profile.shotStatsEnabled` and round-local `shotStatsV1` transparently. The validator accepts legacy backups missing both fields and rejects malformed new fields before replacement. Tracking does not use separate remote or local databases.
- Never attach private statistics to shared course metadata or infer them from a guest scorecard.

## Tests

- `node --test golf-shot-stats.test.cjs`
- `GOLFBAG_CHROMIUM=/path/to/chromium python tests/shot-stats-browser.py`
- Set `GOLFBAG_CHECK_OFFLINE=1` when the integrated service worker pre-caches the module and stylesheet to exercise offline reload. To check a provisioned probe build, set `GOLFBAG_URL` (use a disposable browser profile).
