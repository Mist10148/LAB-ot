# Filipino text waiting for team review

Some new text was added with the **English text in the Filipino slot** as a placeholder,
and newer text (rows marked "machine-drafted" or "drafted Filipino") has a first Filipino
draft made by machine. Either way a native speaker on the team writes the final Filipino
(P1-04). Until then, Filipino users see these lines in English or in the draft.

When you translate a line, replace the placeholder and remove its row here.

## UI strings (`apps/web/src/i18n/locales/fil.json`)

| Key | Added for |
|-----|-----------|
| `player.matScaled` | Job A: bench fits the printed mat |
| `settings.fitToMat` | Job A |
| `settings.fitToMatHint` | Job A |
| `player.vesselTipped`, `player.standUp`, `player.tippedOver`, `player.tippedState` | Job D: wobble and tip |
| `settings.voice`, `settings.voiceHint`, `voice.noVoice_en`, `voice.noVoice_fil` | Solo mode: voice |
| `challenge.soloGoal*`, `challenge.lanternSolo_*` | Solo mode: personal lantern |
| `player.adultOnly`, `player.adultConfirm`, `adult.*` | Solo mode: adult check |
| `settings.modelDetail*`, `settings.physics*`, `settings.autoChoseBench`, `settings.checkingDevice`, `settings.retestDevice` | Physics and model detail (P8-49), machine-drafted Filipino |
| `player.matUnavailable` | Mat tracking error (B-156), drafted Filipino |
| `paper.replay`, `paper.replayAgain`, `paper.replayRunning`, `paper.replayNote` | Showing a passed Paper Mode drawing on the bench (P7-29), machine-drafted Filipino |
| `paper.overlayTitle`, `paper.overlayAlt`, `paper.overlayPhotoNote` | Checked drawing marked on the scanned photo (P7-31), machine-drafted Filipino |
| `paper.live*`, `paper.overlayPlanned` | Live view on the printed sheet and its updated note (P7-07), machine-drafted Filipino |
| `sandbox.*`, `challenge.skill_curious*`, `teacher.sandbox*`, `teacher.ev_sandbox_*` | Sandbox mode (P8-63 to P8-79), drafted Filipino |
| `settings.syncLocalOnly` | Sync card for work that stays on the phone (B-165), machine-drafted Filipino |
| `account.*`, `teacherx.learnerAccount`, `teacherx.learnerSignedIn`, `common.cancel` | Optional learner accounts (P8-110), machine-drafted Filipino |
| `scanHint.*`, `corrections.*` | Scan quality hints and the Scan corrections page (P8-131, P8-136), machine-drafted Filipino |
| `finder.scanOnce`, `finder.countFewer`, `finder.countMore`, `finder.counted`, `finder.panSlowly`, `scan.*`, `print.card*` | Scan accuracy: Scan once, count stepper, "beaker or cup?", sizes and the size card (P8-93, P8-94), machine-drafted Filipino |
| `player.cameraError`, `player.cameraStarting`, `player.benchTools*`, `player.cameraShort`, `player.matCoach*` | Camera status card, the bench toolbar and the mat coaching card (P8-155, P8-164, P8-165), machine-drafted Filipino |
| `settings.interaction`, `settings.interaction_*`, `settings.interactionHint`, `settings.interactionHintHand` | Interaction modes renamed Hand / Touch & mouse / Buttons / View only (P8-174), machine-drafted Filipino |
| `player.benchKeys`, `player.benchToolsControlHint` (reworded) | Bench key shortcuts and the Bench tools hint (P8-177), machine-drafted Filipino |
| `hand.*` | Hand mode panel, coaching and fallback notes (P8-179, P8-180), machine-drafted Filipino |
| `scanBench.*` | "Put these on the bench?" after a table scan (P8-185), machine-drafted Filipino |
| `labbook.*` | Lab Book page, tabs, hints and the "New in your Lab Book" note (P8-189, P8-190), machine-drafted Filipino |
| `lessons/labbook.json` (`about`, `howTo`, `safety`), `learned` in each `lessons/*/lesson.json` | Lab Book tools and what each lesson teaches (P8-187), machine-drafted Filipino (`_review: true`) |
| `settings.tray`, `settings.tray_*`, `settings.trayHint` | Tray choice in Settings and the Bench tools sheet (P8-173), machine-drafted Filipino |
| `settings.sounds`, `settings.soundsHint` | Sound effects toggle ("Tunog: pagbuhos, talsik at tunog kapag tama ang hakbang"), machine-drafted Filipino |
| `player.benchDragHint` (reworded), `player.tiltGauge`, `player.tiltCoach`, `player.tiltPouring` | Hands-on pour: the tilt gauge and its coaching ("Huminto sandali, saka hilahin pababa para magbuhos." / "Nagbubuhos. Itayo ulit para tumigil.") (P8-198), machine-drafted Filipino |
| `scan.contentsAsk`, `scan.contentsNote`, `kitCheck.tickByHand`, `kitCheck.scanContents` | "What's in it?" for a confirmed container and the tick-by-hand rows (P8-209, P8-210), machine-drafted Filipino |
| `player.reflectionTooShort`, `player.reflectionKeyword` | The nudges for a too-short or key-word-less written answer (P8-235), machine-drafted Filipino |
| `player.sunTap` | The accessible name of the sun on the bench (P8-234), machine-drafted Filipino |
| `player.coachSpilled`, `player.coachWipe`, `player.coachTipped`, `player.coachStandUp`, `player.coachTooMuch`, `player.coachRestart` | The bench coach: what went wrong on the bench and how to fix it (P8-245, P8-247), machine-drafted Filipino |
| `player.putDown` | The "Put it down" button shown while a bottle is held (P8-240), machine-drafted Filipino |
| `player.restartStep`, `player.clickToWipe` | The restart-step icon name and the "Click to wipe" tip on a spill (P8-252, P8-253), machine-drafted Filipino |
| `player.stirNotYet`, and the `stir` source label in separating-mixtures | The grey stir button's reason and its name (P8-256), machine-drafted Filipino |
| `player.wipeFirst` | The reminder to wipe a spill before the step goes on (P8-260), machine-drafted Filipino |
| `starch-iodine-test` | The `fail` hints of the new bench checks `sample-cupA` to `sample-cupD` and `iodine-cupA` to `iodine-cupD` (P8-258), machine-drafted Filipino |
| `baking-soda-balloon` | The `fail` hints of the new bench checks `soda-amount` and `vinegar-amount` (P8-258), machine-drafted Filipino |
| `red-cabbage-ph` | The `fail` hints of the new bench checks `extract-cupA` to `extract-cupE` and `liquid-cupA` to `liquid-cupE` (P8-258), machine-drafted Filipino |
| `player.tiltCoach` | The coaching line shown while a bottle is held: the mouth over a cup, then pull down (P8-239), machine-drafted Filipino |
| `common.back` | The Back button on the Lab Book (P8-236), machine-drafted Filipino |
| `settings.demoList`, `settings.demoListHint`, `demo.*` | The hidden Demo list (P8-214), machine-drafted Filipino |
| `teacher.phoneNote`, `teacher.onThisPhone`, `teacher.onThisPhoneHint`, `teacher.clearDemo`, `teacher.clearConfirm`, `teacher.exportPhone`, `teacher.exportClass`, `teacher.loadingClass`, `teacherx.firstClass`, `teacherx.loadError` | Teacher page cleanup (P8-226), machine-drafted Filipino |
| `ai.notSetUp`, `ai.unreachable`, `ai.aiOff`, `ai.timeout`, `ai.error`, `ai.rateLimited`, `ai.offlineBadge`, `ai.soloLimit` | Each AI failure says why (B-222, P8-271), machine-drafted Filipino |
| `hand.speed`, `hand.dropped_*`, `hand.rec*` | Hand mode try-out readout, drop reasons and the trace recorder (P8-276 to P8-282), machine-drafted Filipino |
| `camStage.*` | Full-screen camera stage (P8-283 to P8-286), machine-drafted Filipino |
| `labels.*` | AR labels, what to do, and the Show labels setting (P8-289 to P8-294), machine-drafted Filipino |
| `journal.*` | The Lab Book as a journal (P8-301 to P8-306), machine-drafted Filipino |
| `hand.startingCamera`, `hand.coachCameraShow`, `hand.lostTooLong`, `hand.needsMat` | Hand mode in the camera overlay (P8-295 to P8-299); machine-drafted |
| `labAssistant.*` (38 strings: `fail.*` says why it could not answer, and the `ctx*` lines the student sees as "The assistant will see") | The Lab Book assistant (P8-307 to P8-311); machine-drafted |
| `welcome.*` (15 strings), `account.err_wrong-password`, `account.err_rate`, `account.forgot`, `account.reset*`, `account.welcomeBody`, `account.welcomeLink` | The welcome and sign-in page, forgot password (P8-312 to P8-317); machine-drafted |
| `teacherArea.*` (46 strings) | The Teacher area (P8-318 to P8-325); machine-drafted |

## Lessons

| Lesson | Fields | Added for |
|--------|--------|-----------|
| `starch-iodine-test` | Every `fil` field, machine-drafted in P8-207 and marked `_review`; (title, summary, materials, steps, checks, predictions, reflections, safety notes, vessel labels) and the catalog entry's title and summary | Job B: starch test with iodine |
| `separating-mixtures` | The `fail` hints of the bench checks (`mix-water`, `mix-sand`, `mix-salt`, `mix-stir`, `settle-sand`, `filter-water`, `filter-salt`, `filter-no-sand`, `filter-sand-left`, `evap-crystals`), machine-drafted and marked `_review` | Bench-read checks (P8-231) |
| `missions.json` | `m-starch` and `m-starch-bug` stories (Kitchen Chemistry) | Starch test on the mission path |
