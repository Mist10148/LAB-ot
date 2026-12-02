# Bug-Fix Log

Every bug found in the December 2026 audit, what it did, and how it was fixed. IDs (`B-xx`) are used in the regression tests (search the test files for the ID). Severity: **High** affects correctness, safety or data integrity in a real classroom; **Medium** gives wrong feedback or a broken flow; **Low** is cosmetic or an edge case.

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
