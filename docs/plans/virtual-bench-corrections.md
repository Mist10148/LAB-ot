# Plan: the Virtual bench pours, corrects and checks like a guide

**Status:** in progress (9 December 2026). Tasks P8-238 to P8-250. Done: P8-238, 239, 240, 241, 245 to 248. Partly done: P8-243. Open: P8-242, 244, 249, 250.

> Related: [separating-mixtures-polish](separating-mixtures-polish.md) · [bench-hands-on-pour](bench-hands-on-pour.md) · [BENCH-ART](../BENCH-ART.md) · [BUGFIX-LOG](../BUGFIX-LOG.md) · [FIL-REVIEW](../FIL-REVIEW.md)

## Why

Testing the 3D bench on a laptop showed that pouring is stiff (the bottle must sit right over the cup and be held still), a missed pour leaves a neat circle, a cup cannot be dragged to decant, solids sound like liquids, and the app says nothing when a child spills, overfills or tips a cup. A child could still tick a box and move on over a mistake. This plan makes the bench forgiving to use and honest about mistakes.

## 1. Sound (P8-238)

A short grainy sound for sand and salt, the existing sound for liquids. It respects the sound setting. Test: a solid source picks a different sound from a liquid one.

## 2. Pouring feel (P8-239 to P8-243)

- **Aim** (P8-239, build first). Only the mouth must be over a cup's pour zone; tilting pours at once, with no hold-still. The existing tilt paths stay. Interaction tests, no GPU.
- **Way out** (P8-240). Escape, a visible "Put it down" button, and a tap on empty bench drop the bottle without pouring; tapping another bottle switches.
- **Blotch** (P8-241). A stream that misses every cup leaves an irregular blotch sized by the amount, from a seed so it can be tested; reduced motion shows the final blotch only.
- **Cup drag** (P8-242). A cup is picked up, carried and tipped like a bottle, with the same mouth rule, and runs the same engine action as the buttons.

## 3. Decanting (P8-243, P8-244)

The stream passes through the cloth into Cup B, the sand collects on the cloth and stays there, no hole in the cloth, and the drawn amounts match the engine. Reduced motion shows the final state. Then an audit of every step for a missing animation: cheap ones fixed, the rest listed with a reason.

## 4. Correction and live checking (P8-245 to P8-248)

- **Messages** (P8-245). After every action one plain sentence near the bench (English and Filipino) says what happened and what to do; it clears when fixed and never gives away a prediction or reflection. Polite live region.
- **Amounts** (P8-246). "Half a cup" has a tolerance band in the lesson content; too little or too much gets a specific message, and the step check agrees with it.
- **Mistakes** (P8-247). A wrong bench state fails "Check my step" and keeps Next shut whatever is ticked. A mistake that can be undone is fixed on the bench (Wipe a spill, Stand a tipped cup up). One that cannot (too much water) offers "Start this step again", which resets only that step's bench. There is no "continue with a warning" path.
- **Feedback** (P8-248). A short screen shake and a gentle error sound on a wrong action; both off with reduced motion or sounds off, and never the only signal.

## 5. Audit and docs (P8-237, P8-249, P8-250)

Finish the earlier audit, update BENCH-ART and ARCHITECTURE, and mark the plans complete.

## Order and what can be cut

1. P8-239, P8-240 (they unblock testing) 2. P8-245 to P8-247 (the demo risk) 3. P8-243, P8-241, P8-242 4. P8-238, P8-248 5. P8-244, P8-237, P8-249, P8-250.

Cut first if time runs out: P8-248 (shake), P8-244 (audit of other lessons), P8-242 (cup drag; the buttons still decant).

## Tests

Interaction logic is tested without rendering (`features/bench/interaction.ts`). Correction rules get pass, too little, too much, wrong vessel, spilled, tipped over and checkbox-only cases. The 3D drag visuals cannot be redrawn in the headless browser, so they are checked on a real laptop and phone by the person testing.

## Tasks

| Task | What | Status |
|---|---|---|
| P8-238 | Sound for solids (grain noise made in the browser; not judged by ear) | done |
| P8-239 | Mouth-over-cup aim | done |
| P8-240 | Put it down, Escape (switch = put down, then pick another) | done |
| P8-241 | Irregular spill blotch (seeded; static, so reduced motion shows the same) | done |
| P8-242 | Drag a cup to pour | done as carry-and-drop (not a tilt): the cup is carried as a tag and released over the target, running the tap pour; 3D drawn drag not seen |
| P8-243 | Decant through the cloth, drawn | done in P8-268 (9 Dec): the stream stops on the cloth and drips through onto the liquid, in 2D and 3D, for button, tap and hand pours; the sand stays in Cup A and on the cloth (engine `keep`); reduced motion shows the still. 2D checked in a screenshot and `Bench2D.test.tsx`; the 3D drip is not seen by eye (software WebGL in the test browser renders too few frames to catch the 650 ms pour) |
| P8-244 | Missing-animation audit | done: see the audit below; 3D vapour added, two gaps left open |
| P8-245 | Real-time messages (spill, tipped cup, too much) | done |
| P8-246 | Amount bands (the bench check's min and max; the message reads them) | done |
| P8-247 | Mistakes block the step; wipe, stand up, restart | done |
| P8-248 | Shake and error sound | done |
| P8-249 | Finish the audit (P8-237) | done at the rules level and in e2e on 9 Dec (P8-267, see the audit table in [separating-mixtures-polish](separating-mixtures-polish.md#4-audit-p8-237)); a by-eye walk on a real phone is still open |
| P8-250 | Docs | done for what was built (BENCH-ART, LESSON-SPEC, BUGFIX-LOG B-199 to B-216, FIL-REVIEW, this plan) |
| P8-251 to P8-258 | The second list from the user's phone and laptop test (reach, messages on the bench, restart icon, click to wipe, amount bands, tap sound, stir, drag and sun, other lessons) | all built except where marked in PHASE-TASKS |

## Animation audit (P8-244)

| Action | 2D | 3D | Reduced motion |
|---|---|---|---|
| Pour from a bottle (drag, tap, button) | yes | yes | no flow, final state |
| Spoon of sand or salt | falling grains | falling grains | as above |
| Drops | yes | yes | as above |
| Cup to cup (decant, filtrate) | yes (tap or carry) | yes | as above |
| Balloon on the bottle, then filling | yes | yes | as above |
| Reaction colour change, bubbles, fizz, settling sand | yes | yes | stills |
| Evaporation under the sun | wisps | wisps (new, P8-244) | still wisps |
| Stirring | spoon sweeps | spoon circles (new, P8-256) | still spoon |
| Spill on the tray | blotch | blotch | static |
| A stream passing through the cloth | yes (P8-268): stops on the cloth, drips through | yes (P8-268), not seen by eye | still: cloth and its sand |
| Salt crystals appearing as the water goes | **no**: the dish changes state without a drawn change | **no** | n/a |

The other lessons use only the actions above. Not done: the last row.

## Audit (P8-237, P8-249): what was and was not checked

Checked by tests or in a headless browser: the unit tests for the bench, lessons, paper and pages (one run of each batch, with load-timeout reruns noted in the log); `bench-coach.e2e.ts` (2D) and `bench-carry.e2e.ts` (2D); a headless 3D drop. The coach text was made dark on its pale box after the user's screenshot showed it unreadable in dark mode.

Not checked: a real phone at 360 px and in landscape, Filipino on the bench in a browser, dark mode and Improvised mode visually on every changed screen, reduced motion in a real browser, the 3D drawn drag, the stir spoon and vapour in 3D, the full e2e suite, and the CI visual snapshots (they will need the update workflow). Filipino strings added in this work are machine-drafted (FIL-REVIEW).
