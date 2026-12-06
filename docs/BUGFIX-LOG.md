# Bug-Fix Log

Every bug found in the December 2026 audits (§1–6 first audit, §7 second audit, §8 third audit, §9 fourth audit during the bench overhaul, §10 fifth audit with real physics, §11 sixth audit before the sandbox work), what it did, and how it was fixed. IDs (`B-xx` for code, `C-xx` for lesson content) are grouped by area, so numbers are not consecutive; code IDs are used in the regression tests (search the test files for the ID). Severity: **High** affects correctness, safety or data integrity in a real classroom; **Medium** gives wrong feedback or a broken flow; **Low** is cosmetic or an edge case.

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
| B-38 | Low | Teacher | Raw English server errors in FIL; "Auto" used a theme key; language names and "G7" hard-coded. | Error codes mapped to translated messages; proper keys. |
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
| B-18 | Medium | Safety filter | "Don’t taste it" (curly apostrophe) and hyphenated FIL negations were treated as unsafe advice and replaced. | Negations normalised before matching. |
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
| B-60 | Low | Missions | Unit headings read "Missions 1". | "Unit 1" key in every language. |
| B-61 | Low | Docs | ASSESSMENT had a duplicate heading and said each fixed *bug* gives 20 points (the code counts hunts). | Fixed. |

## 7. Second audit (revision 2, 3 December 2026)

A second pass over the whole app while reframing it for the revised proposal. Every fix below has a regression test unless marked *(data)*.

### 7.1 Scoring and data integrity

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-62 | High | Scoring | IndexedDB returns a session's events in id order, not time order, so "first attempt", self-corrections and "prediction before the step" depended on random UUIDs. | `scoreSession` sorts by device time (`session_completed` last on ties). |
| B-63 | High | Scoring | Prediction and reflection correctness came from the client's `payload.correct`, so a tampered event could claim full marks. | Correctness is recomputed from the lesson's answer key on the client and the server. |
| B-64 | Medium | Scoring | A claimed `self_correction` counted even without a failed check before it, and several could count for one step. | Only steps whose events show a failed check followed by a pass count, once each. |
| B-65 | Medium | Scoring | Events written after `session_completed` still changed the score. | Events after the first completion are ignored. |
| B-66 | High | Database | A group could keep inserting events into a session the server had already scored. | RLS denies inserts once `score_source` is `server` or `teacher` (migration `20261207…`). |
| B-67 | Medium | Class goal | `class_goal_progress` counted completed lessons from client-scored sessions, so a forged session could fill the lantern. | Only server- or teacher-scored sessions count. |
| B-68 | Medium | Edge Function | `score-session` read at most 1000 events (the PostgREST page), so long sessions were scored on part of their log. | Events are read page by page. |
| B-69 | Low | Sync | The server score was requested while some of the session's rows were still in the outbox. | Requested only for completed sessions with no pending rows. |
| B-70 | Low | Summary | The summary rounded the total differently from the teacher view. | Both show one decimal from the same total. |

### 7.2 AI Lab Guide

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-71 | Medium | Hints | The logged hint level was guessed from the number of questions, not the rung the reply used: strict mode charged a level-2 penalty for a rung-1 hint. | The real rung is logged. |
| B-72 | Medium | Edge Function | A client could claim three hints to get the stronger (costlier) model on every question. | Escalation only when the group's recent `ai_usage` backs the claim, capped per hour (`LLM_ESCALATIONS_PER_GROUP_PER_HOUR`). |
| B-73 | High | Rate limit | The join-code rate limit trusted the first `X-Forwarded-For` hop, which the client can write. | `cf-connecting-ip`, then `x-real-ip`, then the last hop (migration `20261208…`). |
| B-74 | Low | Second opinion | After the 20 s timeout the button stayed on "Asking…". | A timeout flag shows the error. |
| B-75 | Low | Voice | Read-aloud and the microphone kept going after the panel closed. | Stopped on close and unmount. |
| B-76 | Low | Accessibility | Screen readers announced every streamed chunk; push-to-talk needed a held pointer. | One `aria-live` announcement per finished reply; the mic toggles with Enter or Space. |

### 7.3 Colour reading

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-77 | High | Observations | An *uncertain* reading was logged as an observation and completed observe steps: an empty cup read as "pH 9–10" earned full marks. | Uncertain readings are not logged, do not pass, and show "? camera unsure". |
| B-78 | Medium | White card | A tinted card or coloured light, or a card clipped in one channel, was used as white; gains were unbounded. | `white_tinted` / `white_clipped` with a message; gains capped at 2.5. |
| B-79 | Medium | Classification | Pale water could read as "violet, acidic" (the misconception the lesson warns about) because violet and purple are very close. | Readings within 3 ΔE of two neighbouring bands show both, with the merged pH range. |
| B-80 | Low | Print | The reference mat's title and grey patches sat inside the strip the camera samples as white. | Moved outside the white strip. |

### 7.4 Content, app and Challenge Mode

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| C-13 | Medium | Red cabbage | Prediction feedback and the score used different rules: "You were right" could appear for a prediction the score marked wrong. | One shared `predictionCorrect` (answer key or the observed colour family). |
| C-14 | Medium | Red cabbage | The soap prediction's answer key and Virtual Mode expect blue-green, but the option was labelled plain "Green". | Option relabelled "Blue-green / green". *(data)* |
| C-15 | Low | Colour Detective | Tomato juice (pH about 4) was in the neutral purple family. | Pink/red acid family. *(data)* |
| C-16 | Medium | Safety | The red-cabbage lesson had no eye-splash note at the soap step and no wash-hands note, though the module doc listed both. | Both added; the eye note must be acknowledged. *(data)* |
| C-17 | Medium | Sources | Hazard pairs cited R84, which is a DepEd activity sheet, not a safety source. | Each pair cites its health-agency source (R85–R87). *(data)* |
| B-81 | Low | Material picker | The "material" and "food" categories showed raw i18n keys. | Headings added; a test covers every category. |
| B-82 | Medium | Offline | ONNX Runtime files and the model were cached under fixed URLs, so an update could pair a new app with old runtime or weights. | Versioned `/ort/<version>/` and `?v=<model hash>`; cache entries expire. |
| B-83 | Medium | Accessibility | Virtual pouring needed a drag. | "Pour into Cup X" buttons. |
| B-84 | Medium | Challenge Mode | The lesson summary ignored the weekly quest bonus, so its "level up" disagreed with the level card. | Shared `withQuestBonus` on both sides. |
| B-85 | Medium | Quests | Choosing a quest that was already finished paid out at once. | Only work after the moment it was chosen counts. |
| B-86 | Low | Quests | The self-fix quest keyed self-corrections differently from points. | Same key (`payload.stepId ?? stepId`). |
| B-87 | Low | Class lantern | Offline the lantern counted points against a star target. | One unit (stars) everywhere. |
| B-88 | Low | Database | `minigame_played` was missing from `events_type_check`; `role_passed`, `prediction_result` and `badge_earned` were never used. | Check updated (migration `20261209…`); unused types removed. |
| B-89 | Low | Language | After Hiligaynon was removed, the almanac still said "three languages" and lesson comments said "FIL/HIL". | Updated. |
| B-90 | Medium | Accessibility | On phones the teacher dashboard's "Load demo data" and "Export CSV" buttons hid their text (`hidden sm:inline`) and had no `aria-label`, so screen readers announced unnamed buttons. jsdom's axe check could not see it (no Tailwind CSS there); found while scripting the README screenshots. | `aria-label` and `title` on both. |
| B-91 | Low | Tests | The camera journey timed out on the phone viewport under parallel load (the detector warm-up), so the e2e suite failed intermittently. | 60 s budget for that journey; new journeys scope pressed-state buttons to `main` so the EN/FIL switch is never toggled. |

## 8. Third audit (revision 3, 5 December 2026)

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-92 | High | Finder | One substitute counted for a whole quantity: a single plastic bottle made red-cabbage-ph (five clear containers) "Ready", and the lesson's own count check then failed it. | A substitute covers the role only when there are enough of it; otherwise it is *partial*, weighted by quality and count. |
| B-93 | Medium | Sync | Every upload error counted toward the 8-attempt limit, including "Failed to fetch" and 5xx. An hour of captive-portal Wi-Fi dead-lettered every queued session, and the teacher dashboard silently missed that work until someone pressed Retry in Settings. | Only real PostgREST/Postgres rejections use up attempts; outages retry after a minute. Dead rows get another round when the device comes back online. |
| B-94 | Medium | Teacher dashboard | Class sessions were read with `.limit(200)` and events for only the first 200 session ids, so later in the term the score CSV used for grading silently dropped older sessions. | Sessions and events are read page by page (`allPages`), event queries are split into chunks of 200 ids, and paging uses a stable order. |
| B-95 | Medium | Voice | When recognition failed to start (a previous one still running), `onEnd` turned "Listening" off and then the panel turned it back on. The mic stayed red, the keyboard toggle called a do-nothing stop, and closing the panel could no longer stop the recognition that was still running (undoing B-75). | "Listening" turns on before starting; `listen` returns `null` when it can't start, and the panel keeps the previous stop function. |
| B-96 | Medium | Lesson player | The circuit board was loaded with a plain `lazy()`. After a deploy (the service worker auto-updates and drops old chunks), a group reaching the circuit step got the error screen instead of the board. | Loaded through `lazyRetry` like the virtual bench, so a missing chunk reloads the page once. |
| B-97 | Low | Lesson player | The lesson player ignored `camera.start()`'s result: with camera permission denied it still downloaded both detector models, started ONNX Runtime and ran a 100 ms loop that did nothing (B-14 fixed this in the Finder only). The camera's own Start button then started the camera without the detector. | One `startCameraAndDetector` helper: the detector loads only after the camera runs, and the Start button uses it too. |
| B-98 | Medium | Accessibility | On phones the player's "Ask LAB-ot" button hid its text (`hidden sm:inline`) with no `aria-label` (the B-90 pattern on a student control). The AI panel's read-aloud, retry and report buttons were about 24 px and the sheet's close button about 36 px, under the 44 px minimum. | `aria-label` on the button; `min-h-11 min-w-11` on the small controls; decorative icons `aria-hidden`. |
| B-99 | Medium | Lesson builder | The app waits at most 800 ms for IndexedDB before the first render, and adding custom lessons to the registry did not re-render anything. On a slow phone, resuming a custom-lesson session showed "Session not found" and the lesson list left custom lessons out until the user navigated. | `useLessonsVersion()` (a `useSyncExternalStore` on the registry): the player, the lesson list and the lesson start page re-render when custom lessons arrive. |
| B-100 | Medium | AI safety filter | Negated advice is removed before matching, together with the next two words. "Huwag mahiyang tikman ang solusyon" ("don't be shy to taste the solution") lost "huwag mahiyang tikman", so the taste rule never saw it; "don't be afraid to taste it" slipped through the same way. | A negation followed by a word that reverses it (be, feel, hesitate, forget, mahiya…, matakot…, kalimut…) is kept and checked. |
| B-101 | Low | Lesson player | `color_changed` compared against the reading of the previous Check, not the colour before the change. If the first Check read pink but failed on another rule, the second Check also read pink against a baseline of pink, and the step could never pass. No bundled lesson uses the check yet; builder lessons can. | `applyReadings` takes each region's baseline once per step (`colorBaselineStep`), for camera and virtual readings alike. |
| B-102 | Medium | Virtual bench | In improvised mode on a colour step with a virtually filled material, the lesson camera and the bench both show. Turning on the bench's camera overlay (or an AR failure falling back to it) opened a second rear-camera stream next to the running detector, which fails with NotReadableError on many Android phones. | The overlay toggle is hidden and the overlay stays off while the lesson camera runs (`cameraAvailable`). |
| B-103 | Medium | Virtual bench | React Three Fiber fires `onClick` even after the pointer moved, so turning the 3D view with a drag that ended over a cup also poured into it. | A click counts only when the pointer moved 6 px or less (`e.delta`). |
| B-104 | Medium | Virtual bench | Cup labels used drei `<Html>`, which mounts a React root per cup and unmounted it during render whenever the bench left the screen ("Attempted to synchronously unmount a root…", and a `removeChild` crash on fast switches). DOM labels also never appear inside an immersive WebXR session. | Labels are canvas-texture sprites (`Label3D`): no extra React roots, visible in AR, one small texture each, disposed on unmount. |

## 9. Fourth audit (bench overhaul, December 2026)

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-105 | High | Virtual bench | React Three Fiber calls `forceContextLoss()` when its canvas unmounts, which fires `webglcontextlost`. The bench treated that as a GPU failure, so tapping "2D", leaving a bench step or re-creating the renderer (an antialias change) switched every later bench to 2D with "3D isn't available on this device" and hid the 2D/3D toggle for the rest of the session. | `watchContextLoss` ignores losses from a canvas that left the page or a bench that unmounted, and the listener is removed with the canvas. |
| B-106 | High | Graphics | drei's `PerformanceMonitor` measures frame rate from rendered frames only. With on-demand rendering (every preset), two frames ten seconds apart read as 0.2 fps, so Auto stepped High → Medium → Low on fast phones after ordinary pauses, and the Low step (antialias off) re-created the canvas. | The monitor runs only while frames are continuous (AR, a held bottle, an always-on frame loop). |
| B-107 | Medium | 2D bench | The drawing keeps its aspect ratio inside the bench box (letterboxed), but pointer positions were scaled to the whole box. On a wide screen the bottle moved at about half the finger's speed; on phones it sat off the finger vertically. The tap-versus-drag slop was measured in drawing units, not pixels. | Pointer positions go through the SVG's screen matrix (with a letterbox-aware fallback); the slop uses screen pixels. |
| B-108 | Medium | 3D bench | A dragged bottle tipped away from the cup it poured into (the turn's sign was reversed), so the stream started at the far side of the bottle and cut back through it. Right over a cup the tip direction became a zero vector and the turn stopped being a rotation. | `tiltQuaternion` tips the mouth towards the target and keeps the last direction when the bottle is right over it. |
| B-109 | Low | 3D bench | The liquid's colour fade never played: the material was also given the colour as a prop, which React Three Fiber applies at once, so the per-frame fade had nothing left to do (the 2D bench faded over 700 ms). | The material takes the first colour only and the frame loop fades to each new one. |
| B-110 | Medium | AR | `XRDomOverlay` mounts its div in a separate React root after the bench's effects run, so the `beforexrselect` blocker was attached to `null` and never ran. Overlay touches also became XR selects: tapping "Move tray" re-placed the tray on the next frame, so it looked broken (and undid the B-43 protection). A session ending with a finger down left the gesture tracker thinking a finger was still on the screen. | A callback ref attaches the blocker when the overlay div exists; the tracker is cancelled when the session changes. |
| B-111 | Medium | 3D bench | Two ways 3D broke harder than it had to. Cup labels used `CanvasRenderingContext2D.roundRect`, which iOS 15 lacks although it has WebGL 2: the TypeError sent the bench to 2D for the session. A 3D chunk that failed to load reloaded the whole page in the middle of a lesson, although the bench has its own 2D fallback. | Labels draw rounded corners with `arcTo`; the 3D chunk uses `lazyRetry(…, { reload: false })`, so a failure goes to the error boundary and the 2D bench. |
| B-112 | Low | Gestures | When a third finger landed, the pinch restarted from the fingers' new positions, and when one finger of the pair lifted the pinch followed a different pair from the old start: the tray jumped in size and turn. The camera overlay also re-based on every new finger, from inside a state updater. | `GestureTracker` follows the pair by pointer id and carries the running transform across a change of pair; it exposes `count`, and both the AR tray and the camera overlay re-base only on the first or second finger. |
| B-113 | Low | Circuit board | With an LED, cells and an open switch (or a missing wire), the board said the LED "needs more voltage" although the loop was simply open. An LED-only loop could never meet the "open" goal, which only looked at bulbs. | The solver reports `needsMore` only when the loop would carry current with the LED replaced by a wire; the "open" goal counts LEDs too. |
| B-114 | Medium | Sync | The service worker replays failed session uploads later (Background Sync), possibly after the page's own outbox had already sent a newer row. The full upsert then put `current_step_id`, `flag` and `updated_at` back to older values, so the teacher's live dashboard showed an old step. Queued requests were also kept for 24 h although their access token lasts about an hour. | Trigger `ignore_stale_session` (migration `20261210…`) keeps the stored row when a group's upload is older; queued uploads are kept for 60 minutes. pgTAP tests cover both cases. |
| B-115 | Medium | Release | HOW-TO-RUN's Python option used `python -m http.server`, which takes MIME types from the Windows registry; on school PCs where `.js` is mapped to text/plain the app showed a blank page, and deep links 404'd. A `TEAM_NAME` made only of disallowed characters produced `release/.zip`, and zip entries had a zero (invalid) date. | The zip includes `serve.py` (fixed JavaScript/wasm types, app routes fall back to `index.html`); the name falls back to `LAB-ot`; entries carry the packaging date and time. |
| B-116 | Low | Lesson player | Three small flow problems. "Check my step" set and cleared its busy state in the same task, so "Checking…" never showed and a double tap could check twice. `/print?lesson=` with an unknown or colour-less lesson showed an empty card with disabled buttons and no explanation. Turning on the camera overlay kept an earlier orbit, so the setup started tilted over the feed. | The check yields one frame behind a busy guard; the print page says the lesson has no mat; the orbit view returns to the bench's own camera and target when the overlay starts or stops (not with `OrbitControls.reset()`, which restored a pre-prop target and shifted the view). |
| B-117 | Low | Lesson builder | Clearing a material's quantity to type a new one wrote 0 into the draft at once, so the box showed "0" (or "05" after typing 5). Saving caught it, but editing felt broken. | `QuantityInput` keeps the typed text, saves valid whole numbers as they are typed and puts back a value between 1 and the maximum on blur. |
| B-118 | Low | Virtual bench | In Buttons only mode, tapping a cup in the 2D drawing still poured, while the 3D bench ignored scene taps in that mode. The source radiogroup had no arrow-key support and a tab stop per bottle, unlike the WAI-ARIA radio group pattern. | 2D cup taps pour only in Direct mode; the radiogroup has one tab stop and Arrow/Home/End keys move and choose. |
| B-119 | Low | Performance | With Paper Mode off (the default), its page and the marker-sheet chunk (about 66 kB) were still built and precached by the service worker, because the lazy imports sat behind a runtime flag the bundler could not see through. | The imports are guarded by the raw `import.meta.env.VITE_FEATURE_PAPER_MODE` comparison, so the bundler drops them: the precache went from 68 to 64 entries. |
| B-120 | Medium | Virtual bench | The lesson player decided virtual colours itself: the liquid set the colour wherever it was poured, so calamansi poured into a cup with no red-cabbage extract still turned it pink-red, and pours replaced each other with no mixing or volume. In the balloon lesson the bottle was offered as something to pour, and the balloon inflated when the step was completed whether or not vinegar was in the bottle. | One reaction engine (`features/rules/reactions.ts`, P8-28) decides every pour from the lesson's data: colour needs the indicator, contents and volumes are tracked and saved with the session, a full cup refuses the pour, and the balloon fills only when the engine's reaction says so. |
| B-121 | Medium | Camera overlay | Over the camera feed, the gesture layer captured every pointer as soon as it went down, so the pointerup went to the overlay box instead of the 3D canvas: tapping a cup in the scene never poured (the buttons below still worked). | The overlay captures a pointer only once it has moved past the tap slop; taps reach the scene, drags and pinches still move the setup. |
| B-122 | Low | Tests | End-to-end runs failed at random as the bench grew: the shared `open` helper waited three seconds for the first-launch privacy notice, which could appear later on a busy machine and block the next click, and eight parallel browsers rendering WebGL in software (plus the detector's multi-threaded WebAssembly) starved each other. | `open` accepts the notice in local storage before the app loads (the notice keeps its own test); local runs use three workers; 3D, AR and mat tests have a 90 s budget. Two full runs in a row: 81 of 81. |
| B-123 | High | CI e2e | 18 tests that need the 3D canvas or the camera overlay failed on `main` at all three sizes. The CI runner (2 cores for a private repository) looks like a low-end phone to the Auto bench view, so Auto chose 2D and the tests never saw a canvas; tests that clicked "3D" first passed. | Tests that need the 3D bench set it in their start-up settings (`open(page, path, { bench3d: true })`, used by `startVirtual`) instead of relying on Auto; Auto itself is right to pick 2D on such a device. |
| B-124 | Medium | Camera overlay | The mat tracker kept the last pose when it was switched off, so after "Place by hand" and then "Use the printed mat" (or reopening the overlay) the tray jumped to where the mat had been while the status line still said it was looking. | A new tracking run starts with no pose and fresh filters; the tray anchors only once the mat is found again (a pose is still kept while the mat is briefly lost). |
| B-125 | Low | 2D bench | The 2D liquid colour started fading the moment a pour landed and ignored the reaction's `delayMs`, while 3D waited for it: the two benches disagreed on every delayed reaction (the starch test's slow fade made it obvious). | The 2D gradient stops also take the reaction delay as a CSS `transition-delay`; a unit test checks both values. |
| B-126 | Medium | 3D bench | In Buttons only mode a tap on a source chose it on the 2D bench but did nothing on the 3D bench, so the two benches behaved differently in the same mode. | The 3D scene takes taps that choose a source (and stand a tipped vessel up) in every mode except View only, as 2D does; dragging and tap-to-pour stay Direct-only. |
| B-127 | Low | Bench (reduced motion) | BENCH-ART promised a static badge instead of bubbles with reduced motion, but bubbles and fizz simply disappeared, so a fizzing reaction looked like nothing had happened. | Both benches show a still picture of a few bubbles for a fizzing vessel when animations are off; a unit test covers 2D. |
| B-128 | Low | Bench collisions | BENCH-ART said items push apart on the tray, but the push-apart (`separate`) was only called by its own test: a dragged bottle passed straight through the cups. | Job D's knock model replaces the claim: a fast pass wobbles or tips a vessel (`motion.ts`), and `separate` keeps a tipped vessel's lying body on the tray and off its neighbours. |
| B-129 | Low | AI client | The second opinion on a colour check turned a 401/403 into a generic "http" failure, while the tutor and the Finder pick reported "unauthorized": the panel showed the wrong reason and offered Try again. | All three calls share one refusal mapping (401/403 → unauthorized, 429 → rate_limited or solo_limit). |
| B-130 | Low | Read aloud | The step text was read in the app's language even when the teacher's assignment fixed the AI language to Filipino, so replies and prepared hints were in Filipino but the step audio was English. | The step card reads in the same language as the replies (the assignment's AI language, else the app's). |
| B-131 | Medium | AI auth | On a device that never joined a class, every Ask created an anonymous account and then got 403 "join a class first" (unless the demo flag was on), with no extra limits when the flag was on and a fresh anonymous account resetting the per-user count. | Solo mode: such devices are solo callers with per-device, per-network (salted hash) and optional service caps, never the escalation model; `AI_SOLO_MODE=off` restores class-only AI. |
| B-132 | Low | AI image cap | `LLM_MAX_IMAGE_PX` was documented as a server setting but only the client enforced it; the server checked the base64 length only. | The server reads the JPEG's frame header and refuses images larger than `LLM_MAX_IMAGE_PX` (default 1024) on the longest side. |
| B-133 | Low | AI Paper Mode | The paper-setup request added an abort listener to the incoming request and never removed it. | The listener is removed when the provider call ends. |
| B-134 | Low | Tests | On a busy 2-core CI runner the camera overlay test waited only the default 5 s for the fake camera's first frame and failed twice in a row on a pull request, though it passed on main just before. | The camera polls in `ar.e2e.ts` wait up to 20 s. |

## 10. Fifth audit (physics and model detail, December 2026)

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-136 | Low | Build | `scene3d.tsx` imports `maath` for damping, but the package arrived only as a dependency of drei; a drei update that dropped or moved it would break the 3D bench build. | `maath` is a direct dependency at drei's version. |
| B-137 | Medium | PWA | The service worker precached every JavaScript chunk, so any large lazy chunk (such as a physics engine) would be downloaded by every phone on install, including the ones that never use it. | Chunks named `physics-*` are left out of the precache and cached on first use instead (`lab-ot-physics`, CacheFirst). |
| C-18 | Low | Docs | The docs disagreed with the code and with each other: 12 gallery snapshots (there are 15 since the motion section), visual checks "not in CI" (they run in `visual.yml`), and the fallback table in ARCHITECTURE §7 listed level 2 last. | Counts, the CI note and the row order are corrected. |
| C-19 | Low | Submission | The project description (and its PDF) still said seven lessons and 26 experiments after the starch test was added (eight and 27), and the repo-link PDF, README and CONTRIBUTING cloned `Mist10148/sinag-lab`, the repository's old name. | Counts updated, links point to `Mist10148/LAB-ot`, both PDFs regenerated. |
| B-141 | Low | Bench | A vessel knocked over towards a neighbour was drawn half overlapping it: the push-apart moved both circles half the overlap, but only the lying body's new place was used. | `separate` takes a set of pinned ids; `lyingSpot` pins the neighbours so the body moves the whole way clear. Regression test in `motion.test.ts`. |
| B-138 | Medium | Bench 3D | After "Stand it up" a cup's liquid was missing in 3D until the next pour: the liquid mesh unmounts while the cup lies empty, and the new mesh only rebuilt its surface when the level changed, which it didn't (the engine restores the same volume). | The liquid mesh rebuilds its surface whenever it mounts, and frees its last geometry when it unmounts. |
| B-139 | Medium | Bench | The last reaction replayed whenever a bench mounted again: after switching 2D/3D, or coming back from a step without a bench, the old pour stream, bubbles or balloon inflation played again although nothing was poured. | The bench host passes an event on only if it is newer than the last one when that view mounted. Regression test in `Bench.test.tsx`. |
| B-140 | Medium | Bench 3D | GPU memory grew during a lesson: each item's glass materials, and the balloon's geometries, were never freed (React Three Fiber frees only what it creates itself). Every step with new sources and every camera-overlay toggle left a set behind. | `useGlassMaterials` frees its materials when they change or unmount; the balloon frees its starting and last geometry. |
| B-142 | Medium | Bench 3D | If the canvas remounted mid-drag (Auto stepping the quality down while a bottle was held changes the antialias key), the old scene never said the drag ended: orbit controls stayed off and a pending dwell pour could still fire. | `PourDrag.cancel()` drops a drag without pouring; the 3D scene cancels and reports the end when it unmounts mid-drag. |
| B-143 | Low | Bench | The 3D bench kept a drag going into the next step (only the 2D bench reset it), and the wobble/tip timings of the last step were never cleared. The 2D bench's reset called `end()`, which could pour into a cup of the new step. | Both benches cancel the drag when the step changes; `useBenchPour` clears its motion records per step. |
| B-144 | Low | Bench | A refused pour (full or tipped cup) still highlighted the cup as the one poured into last, next to the "is full" notice. | Only a pour that happened sets the highlight. |
| B-135 | Low | Bench 3D | The 3D scene worked out its own segment count (16/32/48) and ignored the resolved quality's (12/24/32), so the Custom "Sharpness" setting never changed the models and three docs gave three different counts. | One table, `DETAIL_SEGMENTS` (Low-poly 16, Mid-poly 32, High-poly 48), sets the segments from the model detail; the scene reads `quality.segments`. Today's look per preset is unchanged. |
| B-145 | High | Bench physics | Found while trying Realistic physics behind its flag (never shipped): picking up the jar on the 2D bench created the held body inside cup A (the front view puts the front row in the vessel row), and the overlap threw two cups over the 300 mm edge walls. | The held item passes through whatever it was picked up overlapping until it is clear; the play area has a lid; the hand never moves an item faster than 8 m/s. Regression tests in both engines. |
| B-146 | Medium | Bench physics | Found by the new browser test on the CI runner (behind the flag, never shipped): "Stand it up" set a knocked cup upright where it lay; after a pile-up that spot was inside another cup, which pushed it straight back over, so the cup stayed tipped. | A cup stands back up in its own place, as a hand would put it, or where it lies if something stands in its place now; never inside another cup. Both engines. |
| B-147 | Low | Tests | The 3D drag-pour e2e test failed on CI's 2-core runner on every viewport (also on main before the physics work): the pour started mid-drag, its stream and reaction kept software WebGL busy every frame, and the 12 queued pointer moves starved until `mouse.move` timed out, although cup A had turned pink-red. | The drag moves in 3 steps and waits up to 30 s for the pour; the test gets 240 s on the shared runner. |

## 11. Sixth audit (before the sandbox work, December 2026)

| ID | Sev. | Area | Symptom | Fix |
|----|------|------|---------|-----|
| B-148 | Medium | Detection | Copying `.env.example` set `VITE_DETECTOR_MODEL_URL` to the bundled model's path: the lab-equipment model was then skipped (no `lab_*` classes, no error) and the model lost its `?v=` content hash, so the CacheFirst rule kept serving an old model after retraining. An empty value fetched `''` and the detector failed. | `detectorModelUrls` loads both hashed bundled models unless a non-empty override is set; the template leaves the line commented out. Regression test in `modelUrl.test.ts`. |
| B-149 | Medium | Bench physics | The physics walls never followed a tray-size change: the engines build their walls once and the hook returned early when the engine kind was unchanged, although the tray key changed. A step with more sources widened the tray past the old walls, so on Realistic physics items were pushed off or ended outside the bench. | The hook remembers which tray the engine was built for and loads a new engine (positions carried over) when the tray changes. Regression test in `bench-physics.test.tsx`. |
| B-150 | Low | Camera | The camera said "on" after it had been stopped: `start()` awaited `video.play()` and then set the status without checking whether `stop()` had run meanwhile (leaving a camera step or switching the bench overlay off right after permission was granted). The view showed a live camera with no stream. | `start()` checks its generation again after `play()` and returns false. Regression test in `useCamera.test.ts`. |
| B-151 | High | AI Lab Guide | The reply safety filter missed advice the system prompt forbids: "Taste **a** drop", "lick it", Filipino "Tikman **ito**", "Tikman natin", "Inumin ito", heating ("Heat it on the stove") and smelling up close ("Smell it closely"). | More tasting words and objects in both languages, close smelling, and heating on a stove or flame unless the same sentence hands it to an adult. Regression tests in `safety.test.ts` (and the safe forms: wafting, "Ask an adult to heatâ€¦", "a sour taste"). |
| B-152 | Medium | Experiment Finder | "Ask Sinag" had no timeout or cancel: a stalled request left the button disabled on "Pickingâ€¦" until the page was reloaded, and a pick still in flight after leaving the Finder still called back. | The pick is aborted after 20 s (a normal error note, the button works again) and when the Finder closes. Regression tests in `AskSinagPick.test.tsx`. |
| B-153 | Low | Challenge Mode | A quest finished on a Monday before noon showed "+30" on the quests card, but the bonus was not added to the group's points until noon: the bonus named each week by its Monday at 12:00 and skipped weeks "in the future". | The bonus checks the week's Monday 00:00, as the card does. Regression test in `quests.test.ts`. |
| B-154 | Low | AI Lab Guide (server) | Only the tutor path checked a JPEG's own pixel size (`LLM_MAX_IMAGE_PX`); the second-opinion and Paper Mode paths only capped the base64 length at 1.5 MB, so a modified client could send a huge or unreadable image to the provider there. | Both paths call `imageTooLarge` after validation and refuse with 400, as the tutor path does. The app already sends at most 768 px on all three. |
