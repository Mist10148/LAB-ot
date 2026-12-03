# Bug-Fix Log

Every bug found in the December 2026 audit, what it did, and how it was fixed. IDs (`B-xx` for code, `C-xx` for lesson content) are grouped by area, so numbers are not consecutive; code IDs are used in the regression tests (search the test files for the ID). Severity: **High** affects correctness, safety or data integrity in a real classroom; **Medium** gives wrong feedback or a broken flow; **Low** is cosmetic or an edge case.

> Related: [PHASE-TASKS](PHASE-TASKS.md) · [TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md)

## 1. Core learning pipeline

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-01 | High | Rule engine | A colour check passed on a reading the app itself marked unreliable. An empty cup on white paper matched "yellow"; unreacted extract matched "pink-red", so cup A passed with nothing added. | `color_in` returns *uncertain* whenever the reading is uncertain. |
| B-02 | High | Colour reader | Real (dilute) extract in a clear cup is much lighter than the chart, so most readings were beyond ΔE 25 or matched the wrong band. Colourless samples got a "nearest" band. | CIEDE2000 with lightness weight kL = 2 for liquids; samples with chroma < 8 are *uncertain* (`too_pale`). |
| B-03 | High | Lesson player | If the camera saw 3 of 5 clear cups, "We have it" and "Add virtual" were hidden and the count check could never pass. | Manual confirmation tops the count up to the lesson quantity; the button stays while the count is short (`withManual`). |
| B-04 | Medium | Rule engine | Pressing Check before the detector warmed up gave "I can't see the bottle", a scored failed attempt, and could flag the group as stuck. | `present`/`count` return *uncertain* while the detector is loading or stale (manual and virtual items are unaffected). |
| B-05 | Medium | Rule engine | Substitutes were taken in file order, not best first, and one item could fill two roles (one bottle as container and funnel). | Substitutes sorted by quality; each inventory item is claimed once. |
| B-06 | Low | Lesson player | Check never updated `previousColors`, so a `color_changed` check compared against stale data; camera colours lost their `source`. | Check records the replaced reading and tags the source. |
| B-07 | Medium | Assessment | `wipe-spills` is shown on two steps without an acknowledgement check, so every group lost about 8 of 25 safety points and the Safety star. | Only notes gated by an `ack` check count toward safety. |
| B-08 | Medium | Lesson player | IndexedDB write failures (storage full, private mode) became unhandled rejections, blocked scoring, and left Start stuck on "busy". | Errors are caught; a banner explains the problem; Start resets. |
| B-09 | Medium | Lesson player | A double tap on Finish logged `session_completed` twice (double points) and the summary could open before the score was saved ("session not found"). | Re-entry guard on `next()`; the completed session is saved before navigating. |
| B-10 | Low | Lesson player | Duplicate "manual material" merge code in the page and the hook could drift. | One shared helper, `withManual`. |
| B-11 | Medium | Predictions | A prediction that matched what the group really observed (e.g. "blue" for a soap that reads blue) was shown as wrong. | Right = expected answer **or** the observed colour family. |
| B-12 | Low | Observe table | Predictions were found by the `pred-<label>` naming convention, so builder lessons showed none. | Mapped through the step's `result.regions` + `compareWith`. |
| B-13 | Medium | Detector | A model load still in flight on unmount created a worker that was never terminated; frames sent before a reset leaked old boxes into the next step. | Disposed flag before creating the worker; results older than the last reset are dropped. |
| B-14 | Medium | Finder | Stop during camera start-up left detection running; the detector started even when the camera was denied; a new scan brought back items the group removed. | Scan token; `camera.start()` reports success; a new scan clears earlier detections. |

## 2. Content accuracy

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| C-01 | High | Red cabbage | Cups A and B accepted "violet", the colour of unreacted extract, so they passed with nothing added. | Acid cups accept only red / pink-red. |
| C-02 | Medium | Red cabbage | Cup A got 10 drops of calamansi, cup B 1 teaspoon of vinegar: not a fair comparison, and 10 drops may only reach violet. | 1 teaspoon each. |
| C-03 | Medium | Red cabbage | Baking soda (about pH 8.3) was expected to turn blue-green. | Expected result and explanation: blue. |
| C-04 | Medium | Red cabbage | Cup E used dish liquid (about pH 7–9, barely changes colour) but expected green, and accepted yellow (pH 13+, bleach territory). | Laundry soap (about pH 10, blue-green); accepts blue to green only; kit guide and prep step updated. |
| C-05 | Low | Red cabbage | pH bands overlapped at 7 ("6-7" and "7-9"). | Non-overlapping bands from common charts: 1-2, 3-4, 5-6, 7, 8, 9-10, 11-12, 13-14. |
| C-06 | Low | Balloon | The competency text said physical changes are always reversible (breaking glass is not). | Rephrased around evidence of a new substance. |
| C-07 | Low | Balloon | The observe step asks "warm or cold?" but nothing explained it. | Result and AI concepts: the bottle feels cool, the reaction takes in heat. |
| C-08 | Low | Balloon | "A new gas is a sign of a chemical reaction" (boiling also makes bubbles). | "A new substance", contrasted with boiling. |
| C-09 | Medium | Materials | Baking soda was a substitute for an effervescent tablet (alone it does not fizz in water), so an experiment was shown as Ready but would not work. | Removed. |
| C-10 | High | Materials | Bare foil was a substitute for wire in the electromagnet (it shorts the cell, which gets hot). | Removed. |
| C-11 | Low | Materials | An orange was labelled "Calamansi or lemon". | Renamed "Citrus (calamansi, lemon, orange)". |
| C-12 | Medium | Catalog | The validator said catalog and lesson must agree but never checked; red cabbage required calamansi and soap in the lesson but not in the Finder. | Validator checks grades and required materials; both are optional (each cup can be filled virtually). |
| B-15 | High | Safety | The detector has no bleach class, so the bleach check always relied on a self-report, even when a bottle was in view. | When the camera sees a lookalike (a bottle), the confirmation tells the group to read that bottle's label first. |

## 3. Backend, sync and security

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-29 | High | `join_class` | The failed attempt was logged and then an exception rolled it back: the join-code guessing limit never fired. A new anonymous sign-in also reset the per-user count. | Wrong codes return null (no rollback); per-network limit added. |
| B-30 | High | Scores | The score guard ran only on update: a group could insert a completed session with forged stars that counted toward the class goal. | Guard on insert too; `score_source`; star goals count only server/teacher scores. |
| B-31 | High | Sync | One rejected row (deleted assignment, a class the group left, a shared device) failed the whole batch and dead-lettered everyone's rows. | Failed batches retried per session; FK errors retried without the assignment; only the joined class's rows are sent. |
| B-32 | Medium | Sync | Every first visit created an anonymous account just to sync (rate limits per school IP). | Sync never signs in; only joined groups sync. |
| B-33 | Medium | Realtime | Re-subscribing to the same class (StrictMode, switching back) threw inside an effect and crashed the dashboard. | Unique channel topic per subscription. |
| B-34 | Medium | Auth | A failed token refresh (offline) showed a signed-in group as signed out. | Keep the current session on failure. |
| B-35 | Medium | Dashboard | Events were capped at 1000 rows; switching class showed (and exported) the old class; live updates during the first fetch were lost; PostgREST errors showed "error". | Paged reads; state reset per class; merge; readable messages. |
| B-36 | Medium | Classroom | After leaving a class, cached assignments still limited modes and set a stale assignment id. | Cache cleared when the token's class changes (trusted offline before auth loads); refresh on focus. |
| B-37 | Medium | Teacher | Opening/closing joining and deleting an assignment failed silently; goal errors were swallowed. | Errors shown. |
| B-38 | Low | Teacher | Raw English server errors in FIL/HIL; "Auto" used a theme key; language names and "G7" hard-coded. | Error codes mapped to translated messages; proper keys. |
| B-39 | High | CSV | Group names starting with `=`, `+`, `-`, `@` ran as formulas in Excel/Sheets. | Escaped with a leading apostrophe; CR quoted. |
| B-40 | Medium | Builder | Importing a lesson whose `custom-` id already existed overwrote it silently. | Renamed on import. |
| B-41 | Medium | Print | Custom lessons never appeared on the print page (list built at import time); back/forward ignored. | Built on render; URL is the source of truth. |
| B-42 | Medium | Teacher | The assignment form offered device-only custom lessons that students can't open. | Only bundled lessons. |
| B-43 | Medium | Virtual | On AR-capable phones a tap in the 3D view "placed" the tray, so AR hit-testing never moved it; in AR the first tap placed and poured. `VITE_FEATURE_WEBXR` did nothing. | Placement only in an AR session, first tap only places; flag honoured. |
| B-44 | Low | Voice | A second push-to-talk threw InvalidStateError. | Caught and reported as a normal end. |
| B-45 | Medium | Deploy | A missing model file returned index.html with 200, which the service worker would cache as the model. | `/models`, `/ort`, `/assets` excluded from the SPA fallback; model cache accepts only 200. |
| B-46 | Low | Security | The secret scan missed new-format Supabase secret keys (`sb_secret_…`). | Pattern added. |
| B-47 | Low | Tests | The pgTAP file used an event type the database rejects, and inserted sessions without ids. | Fixed, plus four new assertions. |
| B-48 | Low | Goals | Class-goal dates were compared in UTC (8 hours off). | Asia/Manila. |
| B-49 | Medium | Docs | PHASE-TASKS ticked P6-11 (timeline), P7-14 (most-asked questions) and P7-15 (competency coverage), but they were not built. | Built (see the teacher dashboard). |

## 4. AI Lab Guide

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-16 | Medium | Prompt / panel | The prompt had no output-format rule and replies were shown as raw text: `**acid**`, `* item` and line breaks appeared literally, and read-aloud read the symbols. | Per-rung output contract in the prompt; safe light-Markdown renderer; plain text for read-aloud. |
| B-17 | Medium | Panel | One 30-second timer covered image capture and the whole stream, so a slow but working reply was cut and replaced by a hint. | Idle timer reset on every chunk; text that arrived is kept. |
| B-18 | Medium | Safety filter | "Don’t taste it" (curly apostrophe) and hyphenated FIL/HIL negations were treated as unsafe advice and replaced. | Negations normalised before matching. |
| B-19 | Medium | Client | An empty reply (safety stop, token budget) left an empty bubble. | Empty replies fall back to prepared hints. |
| B-20 | Low | Panel | Closing the panel mid-request left an empty bubble; the list never scrolled to new messages. | Placeholder removed; auto-scroll. |
| B-21 | Medium | Client | 401/403 ("join a class first") showed a generic error. | Mapped to a "join your teacher's class" message. |
| B-22 | Medium | Gemini adapter | Thinking tokens came out of the 400-token budget (120 for the second opinion), so replies could end empty and the second opinion never parsed; safety finishes were ignored. | `thinkingConfig` (default budget 0), errors on blocked/empty finishes, second opinion budget 160 and abortable. |
| B-23 | Low | Panel | Read-aloud, voice input and saved hints used the app language even when the teacher set the AI language. | They follow the reply language. |
| B-24 | Medium | Hint ladder | Every question, including the "Is this safe?" chip, counted as a hint: after two questions the AI jumped to full explanations and the Independent star was lost. | Only questions asked while a check is failing count; others are logged at level 0. |

## 5. Experiment Finder

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-50 | Medium | Tiers | With nothing on the table, two-item experiments showed as "Almost ready" (and the empty state never appeared). | "Almost" needs at least one real item; otherwise the virtual tier. |
| B-51 | Medium | Quantities | One cup made red cabbage "Ready" although it needs five. | Catalog quantities; partial counts; hand-ticked items count as enough. |
| B-52 | Low | Tiers | A 0.5 "workable" substitute counted as Ready. | Ready needs a substitute of quality ≥ 0.7. |
| B-53 | Medium | Roles | One item could fill several roles (a bottle as the bottle and the funnel). | Each item is claimed by one role. |
| B-54 | Low | Grade fit | No "same grade band" rule: grade 8 got 0.4 for a 7–10 experiment; the strict grade filter was never used. | Band rule (0.7); strict filter when the group is in a class. |
| B-55 | Low | Sorting | Rounding plus a bonus made the comparator inconsistent for near-ties. | Plain chain of comparisons ending with the id. |
| B-56 | Medium | Custom lessons | Builder lessons never appeared in the Finder. | Entries built from the lesson. |
| B-57 | Low | Docs | The Finder doc used fields (`roles`, `bottle_cut`) that the data does not have. | Updated. |

## 6. Challenge Mode (gamification)

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-25 | Medium | Points | Points could be farmed: every tap on a prediction (10), every "Read colours" (5 per cup) and a double Finish (25) counted again. | Each action counts once (`pointsKey`); repeat taps on the same prediction are not logged. |
| B-26 | Medium | Medals | Medals counted sessions: one lesson repeated five times gave Gold. | Medals count different lessons. |
| B-27 | Medium | Bug hunts | Replaying a solved hunt gave +20 again and always showed "+20". | Points once per hunt; a replay says "Solved before: great practice". |
| B-28 | Medium | Groups | All groups sharing a phone shared one progress (medals, points, quests). | Progress per group (name and class); bug hunts and games carry the group. |
| B-58 | Low | Bug hunts | The last bug's explanation was never shown (the solved screen replaced it). | The solved screen recaps every fix. |
| B-59 | Low | Bug hunts | Moving from one hunt to another kept the old state. | Fresh component state per route. |
| B-60 | Low | Missions | Unit headings read "Missions 1". | "Unit 1" key in three languages. |
| B-61 | Low | Docs | ASSESSMENT had a duplicate heading and said each fixed *bug* gives 20 points (the code counts hunts). | Fixed. |
