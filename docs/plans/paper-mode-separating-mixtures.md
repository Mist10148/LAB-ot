# Plan: Paper Mode inside the separating-mixtures Virtual lesson

**Status:** in progress, started 9 December 2026 (P7-32, P7-29, P7-31, P7-07, P7-26) · **Branch:** main · **Tasks:** P7-07, P7-26, P7-29, P7-31, P7-32 (P7-21 to P7-25 built earlier)

> Related: [PHASE-TASKS §7A](../PHASE-TASKS.md) · [COMPUTER-VISION §6](../COMPUTER-VISION.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [TESTING-AND-EVALUATION](../TESTING-AND-EVALUATION.md) · [ARCHITECTURE](../ARCHITECTURE.md) · [scan-accuracy plan](scan-accuracy.md)

## Why

Paper Mode lets a group draw a lesson step's setup on paper, have it named, correct it and check it against the lesson's rules, with the on-screen Virtual bench always one tap away. It runs inside the Virtual lesson player for `do-filter` and `do-evaporate` of separating-mixtures. Four things were still missing:

- **Binding was built but unaudited.** P7-21 to P7-25 bind the check to the step, scope recognition, require review and gate Next. A few edges needed a second look (below).
- **A passed drawing did nothing on the bench.** Nothing showed the checked setup working.
- **The overlay was only planned.** The printed sheet and a plain page had no labels or flow arrows after a pass.
- **No end-to-end test.** Paper Mode was only covered by unit and component tests.

## 1. What was already built (P7-21 to P7-25)

Step-bound panel in the player (`PaperStep`, `PaperPathChoice`), eligibility by flag, lesson and assignment (`paperEligible`), the stage taken from the session's step (`paperStageForStep`), one result per step in `PlayerProgress.paper`, `paperPassed()` re-run on every read, Next shut until it passes, step-scoped recognition on server and client, the deterministic `checkSetup`, and the scratch-paper scan with manual corners. See the P7-21 to P7-25 rows.

## 2. Audit and hardening (P7-32)

Checked against each acceptance text. Satisfied already: step binding, flag gating, assignment restrictions, same session when opening, leaving or retrying, per-step results, stale results recomputed, the bench fallback is not a pass, old sessions load, one camera owner in Virtual. Fixed in P7-32:

| Gap | Result |
|---|---|
| `PAPER_LESSON_IDS` repeated the keys of `PAPER_SETUPS` | fixed: derived from `PAPER_SETUPS` |
| `paper.check.*` messages are built dynamically and escaped the key audit | fixed: `setupMessages.test.ts` checks every rule id and every result the checker gives, in English and Filipino |
| docs: wrong homography path, "future enhancement" and "preview" wording | fixed |
| `SHEET_MM` and `PAPER_SHEET.page` agreeing only by a comment | not a gap: `setupModel.test.ts` already tests they are equal |
| `recordPaperCheck` reading the progress before the update | not a gap: `update()` applies the change to the live progress in one step, so no write is lost |
| `recognitionOff` outliving the lesson | by design: the server switch is the same for every lesson, so the Send button stays replaced for the visit |
| assignment, flag, reload, edit and old-session coverage | already covered by `paperVirtual.test.tsx`, `paperGate.test.tsx` and `PlayerPage.paper.test.tsx` |

Lesson rules for teacher review (not changed): the "cloth above the receiving cup" geometry, and that evaporating needs only a cup-to-dish pour.

## 3. Rebuild a passed drawing on the bench (P7-29)

`features/paper/benchReplay.ts` turns a passed setup into the equipment and the lesson's own source actions (`do-filter`: `decant` through the cloth; `do-evaporate`: `filtrate` into the dish, then `sun`) and plays them through the existing `pour()` engine. Nothing is replayed unless `paperPassed` is true for that step. The bench places vessels in its fixed layout and says the display simulates the checked drawing. The `evaporate` effect gets a small animation that respects reduced motion. No new chemistry, no schema change, no change to bench buttons or dragging.

## 4. Overlays

- **Scratch page (P7-31, cuttable).** An SVG layer over the straightened photo, in page millimetres, with labels, flow arrows and a short pour animation, shown only after the step passes. It is a still photo: copy says it is not tracked, and moving the page means a new photo or the bench.
- **Printed sheet (P7-07, cuttable).** `usePaperTracking` follows the sheet's four markers on one camera stream, with the same throttling as the mat tracker, and draws the overlay on the page only after the step passes. If tracking is lost the overlay detaches and the screen explains how to find the sheet again; on devices that cannot keep up it falls back to the photo overlay or the bench. Real printed-sheet tracking is not validated on a phone.

## 5. Tests and checks

- **Unit and component:** the audit gaps, bench plan per step and per failed or other-step setup, overlay alignment through a perspective-corrected page, marker-to-page pose, lost and reacquired tracking, camera cleanup.
- **E2E (P7-26):** a Paper Mode build with the flag on runs a Virtual session to `do-filter`, enters a correct setup by hand, passes, checks Next gating with a wrong setup, switches to the bench and back at `do-evaporate`, and a flag-off build shows no Paper UI. Recognition is mocked; nothing needs an API key, a live model or a real camera.
- **Commands:** `npm run lessons:validate`, `npx prettier --check .`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run check:flags`, `npm run check:secrets`, `npm run test:e2e`, `npm run test:visual`.

## Real-device checks (for the team, P7-27)

- [ ] Printed sheet at 100% A4 and a plain notebook page: scan success, corners tapped or not, time to straighten.
- [ ] Permission denied, poor light, skew, shadows, retry.
- [ ] Printed-sheet tracking: loss, reacquire, battery, a low-end phone.
- [ ] Offline after preparing the lesson; low memory.
- [ ] Recognition on real hand drawings (live model).
- [ ] simple-circuits is unchanged.

## Tasks

| ID | Task |
|---|---|
| P7-32 | Harden the step-bound setup state and fix the stale docs (audit of P7-21 to P7-25) |
| P7-29 | Rebuild a passed drawing on the bench |
| P7-31 | Overlay animations on scratch scans |
| P7-07 | Live overlay on the printed sheet |
| P7-26 | End-to-end test and verification docs for Paper Mode |
