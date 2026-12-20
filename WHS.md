# Golfbag handicap model
This feature is an unofficial, local calculation. It does not change the
DGV index, the profile's playing handicap, archived rounds, or the backup
format. The personal goal is a separate browser preference per profile.

## Sources
- [DGV: Handicap-Regeln auf einen Blick](https://www.golf.de/fileadmin/user_upload/Handicap-Regeln_auf_einen_Blick.pdf) (initial result table and expected nine-hole differential)
- [DGV: Handicap-Regeln](https://www.golf.de/handicap-regeln.html) (local differences, score record and eligibility)
- [R&A WHS Rule 3](https://www.randa.org/en/roh/the-rules-of-handicapping/rule-3), [Rule 5](https://www.randa.org/roh/the-rules-of-handicapping/rule-5), [Rule 6](https://www.randa.org/roh/the-rules-of-handicapping/rule-6), and [Appendix E](https://www.randa.org/en/roh/appendices/appendix-e)
- [USGA Rules of Handicapping (2024 revision)](https://www.usga.org/content/dam/usga/pdf/2024-revision/2024-Rules-of-Handicapping-USGA.pdf)

## Calculation
- Only archive records assigned to the local profile ID are eligible.
  Exact source IDs and matching numeric hole cards with compatible ratings
  remove cross-import duplicates; distinct known round IDs from the same
  provider are not collapsed. Garmin–DGV tee aliases with category labels
  in a different order match only with complete equal scores, matching tee
  ratings/hole data and no conflict between explicit rating categories.
  This filters handicap inputs only; it does not merge or delete scorecards.
- Course Handicap is computed with the rating and par of the played tee.
  For a rated nine, half the playing-day index is rounded to one decimal
  before applying the slope and rating difference. The published stroke
  indexes are ranked within that nine. Plus handicaps give strokes back
  starting at the largest stroke index. The engine uses Course Handicap,
  not tournament Playing Handicap, to cap at net double bogey.
- A full 9- or 18-hole card can contribute. X is treated as started but
  not holed out, and capped; blank holes are unknown. An unchanged DGV
  card with verified imported adjusted gross can contribute without
  reconstructing missing raw strokes. A 9-hole total must be explicitly
  for the played nine, not the extended total in the Handicap History Sheet.
- Use round-stored handicap, or a dated handicap in effect then. Never
  substitute today's handicap into a historical hole calculation. When
  the round explicitly records no established handicap, the first-score
  cap is par +5 instead of assuming a handicap.
- Use known PCC, otherwise 0 and show the assumption. For 9 holes, use a
  stored nine-hole correction or half the daily PCC. The nine's unrounded
  differential is added to the DGV published expected differential
  `(1.04 × playing-day index + 2.4) / 2`; round the combined value.
- Count the best 8 of the latest 20, or use the German initial table for
  1–19. Exact ties prefer the newest. Same-day order uses DGV round number
  when available and archive order otherwise. Exceptional reductions
  apply cumulatively to the current 20 using unrounded thresholds of
  7 and 10 strokes below the playing-day index. Soft/hard caps use the
  365-day low from the personal model, established once it has 20 scores,
  re-anchored after each processed result. Index maximum is 54.0.
- The simulator applies the same window/selection/reduction/cap functions.
  It uses rated 9- or 18-hole tees, bounds adjusted gross by the sum of
  admissible per-hole maxima, and checks achievable integer totals.
  The three-round example evolves the simulated index after each round.

## Differences from the official index
No official verification, PCC calculation from field results, DGV 26.5
increase brake or server limitation above SD 56, committee/penalty
adjustments, or reconstructing unknown dates or ratings. Suitable private
rounds count in Golfbag even if not eligible/registered with a federation.
An unchanged, qualifying DGV nine-hole card dated before 1 April 2024
retains its originally published differential if the nine-hole adjusted
gross and the imported, extended Handicap History Sheet adjusted gross
corroborate the unadjusted differential under the historical DGV formula.
Only that corroborated raw value enters the existing exceptional-score
logic; a differential that already includes an adjustment is not reused.
If the card was edited or the old value is not corroborated, the current
published method still applies. No rating is derived
by halving a full-course CR. 10–17 holes need expected-score data and are
not filled in. A missing playing-day index can prevent a nine-hole result
or an ESR calculation. DGV PDFs without scorecards remain history only.
The app shows the most recent dated DGV value actually imported, which can
be the index at the start of a round, not the current DGV server value.
Archive edits affect the personal calculation, not the official import.
Locally available history can be shorter than the official 365-day series.

Run the automated calculation tests with `node --test whs-engine.test.cjs`.

The practice scorecard applies the simulated Course Handicap per hole and
shows provisional net Stableford points for the holes entered. Only a complete
card (including explicit pickups) is projected. Filling unscored holes at net
par is an explicit action. For a standard net-double-bogey cap, the adjusted
gross equals the sum of the per-hole caps minus total net points. The quick
total-points mode is disabled where special caps break this equivalence; the
hole-by-hole mode still applies the proper cap. Practice inputs are held in
memory only; no archive, active round, or backup field is changed.

The scorecard and PDF use the same round measurement as the archive model.
During play, the adjusted total covers recorded holes only and is provisional.
An incomplete archived scorecard has no newly calculated round differential
unless an unchanged trusted imported adjusted total can be used. Raw strokes
remain unchanged and an X is not a known stroke count. The explicit
unestablished-index flag uses par + 5 even if a friendly handicap was entered
for the game. A rated complete 18-hole card can then yield an SD without an
established index; a nine-hole score still needs an index for the DGV
extension. Unknown player status is never silently treated as unestablished.

## Handicap by round type
The All rounds tile contains all unique personal scorecards, including
unclassified and incomplete cards. The other tiles use the saved round
classification (qualifying, including registered RPR, or non-qualifying).
An explicit DGV eligibility flag takes precedence, and DGV RPR is qualifying
unless expressly marked otherwise. A DGV import with no explicit evidence is
not classified by its importer-generated tournament label. Conflicting flags
at the same evidence level stay unclassified. For the personal comparison,
all rounds not identified as qualifying, including unclassified rounds, also
appear under Non-handicap-qualifying rounds without changing archive labels.
Each category applies the same
WHS window, selection, adjustments and caps independently to its own eligible
rounds, with the same archive-derived playing-day inputs. The main chart,
last-20 view and simulator still use All rounds. No data migration is needed.

Net Stableford uses an unchanged recorded DGV total where available, otherwise
the stored playing handicap and complete per-hole scores and allocation. The
playing handicap is distinct from the Course Handicap used to cap adjusted
gross. Unknown metrics are not filled from partial rounds or from today's
handicap.

### Best Score Differential / Bester Score Differential

The personal all-time leaderboard is a read-only view of the same deduplicated, eligible own archive rounds as the handicap analysis. It uses the original rounded round differential (`result.sd`), not `sd + ESR`, independently of round type and without a 20-round limit. Ties share a rank. Existing PCC assumptions and historical or nine-hole calculations stay as marked by the engine. “Played HCP (Score Differential)” describes that round, not a new Handicap Index; no scorecard or handicap calculation is changed.

## Golfbag scorecard: nine-hole layout selection
Choose 18 holes, the rated front nine, the rated back nine, or an independently
rated standalone nine. Per-side ratings are official data entered in course
management or explicitly supplied for the same OpenGC tee and rating category.
The original SI labels are displayed; allowances rank them within the played
nine. CR, Slope, par, scores and Stableford totals are for the nine played.
Displayed back-nine numbering remains 10–18. Historical cards are projected
without a bulk rewrite. Nine-hole personal bests use separate totals.
