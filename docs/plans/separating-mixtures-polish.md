# Plan: Separate Sand, Salt, and Water, made demo-safe

**Status:** in progress (9 December 2026). Tasks P8-230 to P8-237.

> Related: [LESSON-SPEC](../LESSON-SPEC.md) · [ARCHITECTURE](../ARCHITECTURE.md) · [BUGFIX-LOG](../BUGFIX-LOG.md) · [FIL-REVIEW](../FIL-REVIEW.md)

## Why

Playing the lesson in Virtual mode showed that a step can be passed without doing it: every "Check my step" in this lesson is a ticked box, so the bench is never looked at. The decant does not show the sand staying behind, amounts and liquids are hard to read, there is no sun to click, the last answer is never checked, and Lab Book has no way back. The chemistry itself (the reaction engine and its results) is correct and does not change here.

## 1. Checks read the bench (P8-230, P8-231)

- **New `bench` check type** (P8-230). It reads `progress.bench` (what was really poured) and passes when a vessel holds a liquid within a mL range, or none at all (`max: 0`). It is judged only in Virtual and not on the paper path; elsewhere the step's other checks decide.
- **Lesson wiring** (P8-231). Amounts follow what the lesson's own sources pour (water 120 mL, a spoon of sand and of salt, a decant that leaves the sand in Cup A, 15 mL of filtrate, the sun): the mixture step needs water, sand and salt in Cup A and not too much water; the filter step needs water and salt in Cup B, sand in Cup A and no sand in Cup B; the evaporate step needs salt crystals in the dish. Each failing case has its own kind hint.
- The ticked boxes stay (they are how Improvised and Full Kit pass), but in Virtual a bench check must pass as well.

## 2. Decant, fill levels and colours (P8-232, P8-233)

- Show the liquid passing through the cloth and the sand left on the cloth and in Cup A, in 2D and 3D, with a still before-and-after picture under reduced motion.
- Fill level matches the amount, with a level line. One colour table for the bench, Lab Book and legends; water slightly blue, vinegar slightly yellow, sand tan, salt water slightly different; never colour alone.

## 3. Sun, reflection, Lab Book back (P8-234 to P8-236)

- A sun on the bench scene that runs the same action as the button.
- The final reflection gets a local check (meaningful length and a lesson idea) with a nudge, never blocking a real answer.
- Lab Book gets a Back control that returns to the previous screen and keeps progress.

## 4. Audit (P8-237)

Findings from walking the lesson (phone and desktop widths, English and Filipino, light and dark, reduced motion on and off):

| Area | Mode | Problem | Severity | Fix | Status |
|---|---|---|---|---|---|
| Step checks | Virtual | Every check is a ticked box and a pour ticked it for the group; the bench was never read | High | `bench` check (P8-230, P8-231; B-196) | fixed |
| Decant | Virtual | After the pour only sand was left, drawn as a tiny tan liquid or a hairline; sand not visible | High | Sand layer, thicker (P8-232; B-199) | fixed, seen on screen in 2D; 3D not looked at |
| Decant | Virtual | The stream through the cloth is the normal pour stream; no extra "through the cloth" effect | Medium | The stream stops on the cloth and drips through (P8-268) | fixed in 2D (seen) and 3D (not seen by eye) |
| Bench | Virtual | Fill level and liquid colours hard to read | Medium | Colours, amount in the label, cup marks (P8-233) | fixed in 2D (seen); 3D shows the amount only |
| Bench | Virtual | The 2D scene and its label text are small on a desktop screen | Medium | Needs a design pass on the 2D scale | open |
| Evaporate | Virtual | No sun to tap | Low | `SunButton` (P8-234) | fixed (seen) |
| Evaporate | Virtual | One mL of salt crystals is hard to see on the light dish | Low | Draw crystals larger | open |
| Reflection | All | "yes" lets the lesson finish | High | Local answer check (P8-235; B-197) | fixed |
| Lab Book | All | No way back | Medium | `BackButton` (P8-236; B-198) | fixed |
| Checkbox | Virtual | A pour still ticks the step's box for the group (by design); it no longer passes the step by itself | Low | Left as is | open |
| Other lessons | Virtual | Audited at the rules level on 9 Dec (P8-267): `benchChecks.all.test.ts` walks every step of red cabbage, starch–iodine, baking-soda balloon and this lesson through the engine with only the pours each step offers; every bench check passes and no pour overshoots a band. The e2e audit found three tests that no longer matched the lessons (B-225 to B-228) and two camera-flag bugs (B-229, B-230); no lesson content was wrong | n/a | Test added | done (rules level); a by-eye walk on a phone is open |
| Improvised mode | Improvised | The four demo paths with Improvised (starch–iodine, baking-soda balloon, refraction, magnets) pass in `demo.e2e.ts` at three sizes, and a lesson starts in Improvised (`journeys.e2e.ts`). Not walked with a real camera and kit | n/a | n/a | open (real phone) |
| Filipino | All | New hints and nudges are machine-drafted | Low | Row in FIL-REVIEW | open (review) |

The audit was done on a desktop-size screen in English in Virtual mode only. Phone widths, Filipino, dark mode, reduced motion and Improvised were not walked through.

## Tests

Unit tests for every check case (pass, too little, too much, wrong vessel, box ticked with nothing poured), component tests for the new controls, and e2e for the user-visible flow. No test needs a camera, an API key or a live model.

## Tasks

| ID | Item |
|---|---|
| P8-230 | `bench` check type (schema, types, engine) |
| P8-231 | Separating-mixtures steps use bench checks, with hints |
| P8-232 | Decant shows the sand staying behind, 2D and 3D |
| P8-233 | Fill levels and distinguishable liquid colours |
| P8-234 | Clickable sun |
| P8-235 | Final reflection is checked locally |
| P8-236 | Lab Book back control |
| P8-237 | Audit and the fixes it finds |
