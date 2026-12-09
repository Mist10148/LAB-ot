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
| Step checks | Virtual | Every check is a ticked box; the bench is never read | High | `bench` check (P8-230, P8-231) | in progress |
| Decant | Virtual | No pour-through-cloth look; sand not shown staying | High | P8-232 | open |
| Bench | Virtual | Fill level and liquid colours hard to read | Medium | P8-233 | open |
| Evaporate | Virtual | No sun to tap | Low | P8-234 | open |
| Reflection | All | "yes" lets the lesson finish | High | P8-235 | open |
| Lab Book | All | No way back | Medium | P8-236 | open |

More findings are added here as the audit goes on.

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
