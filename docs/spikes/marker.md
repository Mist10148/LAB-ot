# Spike: printed ArUco markers (P0-12)

**Date:** 5 December 2026 · **Status:** done on desktop and in automated tests; real-phone check left to the team (below)

> Related: [COMPUTER-VISION §5](../COMPUTER-VISION.md#5-color-reading-ph) · [ARCHITECTURE §7](../ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain) · [BENCH-ART](../BENCH-ART.md)

## Question

Can a phone find a printed ArUco marker in the browser, quickly enough to locate the reference mat for colour reading (P3-05) and to keep a 3D tray on it over the camera feed (P5-04)?

## What was built

- **Detector:** the vendored js-aruco2 2.0.0 (`ARUCO_MIP_36h12`), wrapped in `features/markers/markers.ts`. It accepts a marker only with **4 or fewer wrong bits**. The library default accepted up to 11 of 36, which lets noise read as a valid ID.
- **Mat:** markers 4–7 (20 mm) in the corners of the A4 reference mat, each with a 4 mm quiet zone (`features/print/matLayout.ts`). The Paper Mode sheet keeps IDs 0–3.
- **Plane fit:** a least-squares homography from every detected marker's four corners. Two markers are enough; the fit is checked for error, convexity, mirroring and size.
- **Pose:** the camera's focal length comes from the homography when the mat is seen at an angle (Zhang 2000). A straight-on view falls back to a 65° field of view. The mat's pose comes from K⁻¹H and is smoothed with one-euro filters (`features/markers/pose.ts`).
- **Tracking:** a Web Worker runs the detector on a 640 px frame about eight times a second (`useMatTracking`).

## Results

| Check | Result |
|---|---|
| Synthetic photo, mat tilted and off-centre, warm light | Found with all 4 markers; all 5 cups read correctly (`matReader.test.ts`) |
| Half the mat covered by a hand | Found from the 2 visible markers (`matLayout.test.ts`) |
| Focal length and pose from a known synthetic camera | Focal length within 1 px; axes within 0.001; position within 1 mm (`pose.test.ts`) |
| Chrome's fake camera showing a rendered mat (`e2e/fixtures/mat.y4m`) | Overlay anchored within a few frames on phone, tablet and desktop profiles; every item's footprint lies inside the mat's outline in the image (`e2e/mat.e2e.ts`) |
| Mat fit for every lesson with a bench | Fits the A4 page, cups within 1 mm of their circles, scale ≥ 0.5, no overlaps, sources clear of the markers (`matFit.test.ts`) |

## Decisions

- **One dictionary everywhere**, with distinct IDs per printout, so the mat and the Paper Mode sheet can never be mistaken for each other.
- **The mat is the camera frame.** Its regions are the lesson's guide regions times A4. Filling the frame with the mat makes the fixed guide boxes line up even without markers; with markers, the reading is exact at any framing.
- **The bench fits the mat.** At real size a five-cup bench is about 73 cm wide, far wider than the A4 mat. On the mat the whole bench is drawn smaller by one uniform factor (never below half size) so the cups stand on the printed circles and the sources stand along the near edge ("mat fit", [BENCH-ART §7](../BENCH-ART.md#7-real-objects)). Volumes stay in real mL. The free 3D view, the 2D bench and WebXR stay at real size, and **Settings → Graphics → Fit bench to mat** turns it off.

## Left for the team (real phones)

- [ ] Print the mat at 100% on A4, place it on a desk, and check that "Read colours" says "Mat found" at 30–60 cm under classroom light.
- [ ] Camera overlay: "On the printed mat" appears within a second, and the tray stays put while the phone moves slowly.
- [ ] The bench fits the mat at arm's length: all five cups stand on their printed circles and every bottle is on the paper, with the phone held normally (about 40 cm away).
- [ ] Measure detection time per frame in the worker on the demo phone (target under 60 ms at 640 px).
- [ ] Try glossy paper and a phone in landscape: does glare on the markers stop detection?
