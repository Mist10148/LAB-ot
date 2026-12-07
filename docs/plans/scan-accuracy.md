# Plan: scanning several items at once, counted once each

**Status:** built 7 December 2026 (P8-87 to P8-99) · **Branch:** main · **Tasks:** P8-87 to P8-99

> Related: [COMPUTER-VISION](../COMPUTER-VISION.md) · [EXPERIMENT-FINDER](../EXPERIMENT-FINDER.md) · [TESTING §2.1](../TESTING-AND-EVALUATION.md) · [sandbox plan](sandbox-mode.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md)

## Why

A scan has to tell a group what is on its table: how many cups, which of them are beakers, and whether a bleach bottle is there. Before this plan it fell short in four ways:

- **Counting.** The Finder kept the highest count it had seen of each class in any one frame. Two cups on the left and two on the right, seen while panning, counted as 2. A cup the COCO model also called a wine glass counted twice, because each class added to the same material.
- **Two models fought each other.** The lab model (25 classes, every 3rd frame) only suppressed a COCO `cup` under a confirmed `lab_beaker`, using a lab box up to 3 s old. A cup that had moved could be hidden by a stale beaker box.
- **The scan did not know what it was for.** Full Kit (lab glassware), Improvised (household substitutes) and the sandbox all read the same way, with one score threshold for every class, so look-alikes and a hazard were treated alike.
- **No measure.** Only one held-out still had been tested on a phone (§2.1). There was no count accuracy and no per-mode result.

## 1. What a scan does now

```
frame ─▶ worker: COCO model (every frame) + lab model (every frame on capable devices in
         Full Kit, else every 3rd) + one 2×2 tile on fast devices
      ─▶ per-class thresholds (thresholds.json)
      ─▶ cross-model fusion (equivalence.json): one box per physical object, label votes
      ─▶ tracker: one id per object across frames and camera pans
      ─▶ counts per label = confirmed track ids;  look-alikes → "Is this a beaker or a cup?"
      ─▶ size from the printed mat or size card (when in view)
```

Frames never leave the device; nothing here sends or stores an image, and nothing looks for faces.

## 2. Tracker (`detection/tracker.ts`)

This is a light SORT-style tracker (Bewley et al., 2016). It uses no Kalman filter and no appearance model; on a phone, the frame rate and the table's stillness make plain box matching enough.

- **Families.** Each detection belongs to a family from `equivalence.json` (for example `glass-container`: `lab_beaker`, `cup`, `wine glass`), so a beaker the lab model sees on one frame and COCO calls a cup on the next stays one track.
- **Matching.**
  - Greedy, highest IoU first, within a family: IoU ≥ 0.3.
  - Left-over pairs then match on centre distance < 0.5 × the track's box diagonal.
- **Camera pan.**
  - The median shift of the matched tracks is the camera's pan for that frame, and it adds up into an offset.
  - A track that leaves the view keeps its position in this "table" frame for 10 s. When the camera comes back, its predicted box returns with it and it matches again, so its id and count do not change.
  - With no matched track in a frame, the pan is taken as zero. A pan to an entirely new table and back can then double-count; the Finder's count stepper corrects it.
- **Lifecycle.**
  - **Tentative:** a new detection.
  - **Confirmed:** after `need` hits in the last `window` frames; per class from `thresholds.json`, by default 3 of 5.
  - **Lost:** not seen this frame.
  - **Expired:** lost for 10 s and never confirmed.
  - A confirmed track stays in the scan's tally until the scan is reset.
- **Two views.**
  - `live()`: tracks seen in the last 1.5 s. Lesson checks use it, so each step still reads what is on the table now.
  - `tally()`: every confirmed track of this scan. The Finder and the sandbox inventory use it.
- **Label.** The label with the most score-weighted votes, after the mode preference (§4). A label the student picked is pinned.

## 3. Cross-model fusion (`detection/fusion.ts`)

This replaces `merge.ts` with weighted box fusion (Solovyev et al., 2019) across the two models.

- **Clusters.**
  - Boxes of the same family from either model, in the same frame, are clustered at IoU ≥ 0.55.
  - The fused box is the score-weighted mean of their corners.
  - The fused score is the mean score, scaled by how many models agreed. A box seen by one model keeps its own score.
- **Votes.** Each label in the cluster adds its score to the fused box's votes. The tracker carries these votes over frames, so a lab label seen every 3rd frame still wins on the frames between.
- **Freshness.** A lab box is fused only on the frame it was computed for. This fixes the stale 3 s beaker box.
- **The equivalence table** (`equivalence.json`, small on purpose):

| Family | Lab model | COCO model |
|---|---|---|
| glass-container | `lab_beaker` | `cup`, `wine glass` |
| narrow-neck | `lab_conical_flask`, `lab_reagent_bottle`, `lab_wash_bottle`, `lab_volumetric_flask`, `lab_round_bottom_flask_*`, `lab_measuring_cylinder` | `bottle`, `vase` |
| funnel | `lab_funnel`, `lab_buchner_funnel`, `lab_separating_funnel` | (none) |

Every other class is its own family.

## 4. Mode-aware scanning (`detection/scanContext.ts`)

The scan gets a `ScanContext`: `{ mode: 'full_kit' | 'improvised' | 'sandbox', expected?: materialId[] }`.

| | Full Kit | Improvised | Sandbox (Real lab, Mixed) |
|---|---|---|---|
| Lab model | every frame where the device can afford it (Auto tier High, or Medium with the last lab run under 120 ms), else every 3rd | every 3rd | every frame on Auto tier High (also the Finder), else every 3rd |
| Label preference | lab label ×1.5 in its family's votes | household label ×1.5 | none |
| Shown as | the equipment ("beaker") | the household item with the role it stands in for ("Clear cup → beaker", from `materials.json` `roleLabel`) | the household item |

- **In a lesson** the lesson's required materials are `expected`.
- Expected items sort first in the list.
- An item outside the lesson needs one more hit to confirm and is shown as lower-confidence (dashed, "?").

## 5. Per-class thresholds (`detection/thresholds.json`)

- **Default:** `minScore 0.35`, `confirmScore 0.5`, `need 3`, `window 5` (the values used before).
- **Look-alikes are stricter:** `cup`, `wine glass`, `lab_beaker`, `bottle`, `vase` and `lab_conical_flask` need `minScore 0.40`. A look-alike pair with close votes asks instead of guessing (§8).
- **Hazards are looser:** `bleach_bottle` and any `forbidden` class in `materials.json` use `minScore 0.20`, `confirmScore 0.30` and `need 2`, so a hazard is never missed. A hazard chip is always drawn solid.
- **Decoding:** `decode.ts` decodes at the lowest threshold in the file; each class's own threshold is applied after.
- The values were set from the evaluation in §9, and the file says so.

## 6. Higher detail on fast devices (`detection/tiles.ts`)

- **Fast devices** (Auto tier High from `lib/graphics.ts`, or a measured COCO run under 60 ms):
  - every frame also runs the COCO model on one tile of a 2×2 grid with 20% overlap, in turn (SAHI, Akyon et al., 2022);
  - small items (droppers, test tubes, spoons) are 2× larger in the model's 320 px input;
  - tile boxes are mapped back to the frame and merged with the full frame's by per-class NMS (IoU 0.5) before fusion.
- **Low and Medium** stay at 320 px with no tile.
- The detector loop already waits about twice the last inference time, so the frame budget holds on every device.
- Running at 480 or 640 px needs new ONNX exports, because the exports have a fixed input size. That is a next step.

## 7. Size from the printed mat or size card (`detection/size.ts`)

- **Seeing the reference.** While a scan runs, a frame goes to the marker worker twice a second (`marker.worker.ts`, which now takes the IDs to look for).
- **The reference:**
  - the A4 mat's corner markers (IDs 4–7, `print/matLayout.ts`); or
  - the new **size card**: one 40 mm ArUco marker, ID 8, on a credit-card-sized card, printed from /print.
- **Measuring.**
  - The plane fit (`fitPlane`) gives a homography from the table (mm) to the image.
  - An item's width is the distance on the table between its box's two bottom corners.
  - Its height is the box height at the base's scale (mm per pixel along the bottom edge). That is exact for a camera looking straight at the item, and an estimate otherwise; the chip shows "≈".
- **Matching.**
  - The size is matched to the known items (`bench/catalog.ts` dimensions plus a 100 mL low-form beaker, Ø 50 × 70 mm) by relative error. Within 20% it says which: "≈ 70 × 95 mm · 250 mL beaker".
  - This tells a 100 mL from a 250 mL beaker, and a 9 oz cup (Ø 95 mm at the rim, 73 mm high) from a beaker (Ø 70, 95 high), even when the detector's label is unsure.

## 8. Uncertain → ask

- **When it asks.** A track whose top two labels are a look-alike pair with votes within 15% of each other, or whose score is between its class's `minScore` and `confirmScore` after 5 frames, shows a chip: "Is this a beaker or a cup?", with both answers and "Neither".
- **The answer.**
  - It pins the track's label.
  - "Neither" drops the track (like "that's not right").
  - In a lesson it is logged like today's manual confirmations: `material_detected { source: 'manual', confirmedBy: 'group', question: [a, b] }`.
  - In the Finder and the sandbox it is kept with the scan's corrections.
- **Corrections still work:**
  - the manual checklist;
  - "that's not right" (remove);
  - **Scan once**: a 2-second burst for slow phones (B-162; documented in CV §4.3 since P2-09, but never built).
- **Fixing a count.** The inventory shows "Cups × 3" with − and + to fix the count by hand; a count the student set wins.

## 9. Measuring it honestly

- **`ml/eval_dump.py`** runs both bundled ONNX models (onnxruntime, the same files and 320 px letterbox as the app) over a folder of images with YOLO labels, or over short videos with a labels file. It writes each frame's raw boxes as JSON.
- **`apps/web/scripts/eval-scan.ts`** (Node 22+, `--experimental-strip-types`) replays those boxes through the old pipeline (max count, median, `merge.ts`) and the new one (thresholds, fusion, tracker).
  - For each mode it reports, per class: precision, recall, false positives, and **count accuracy** (the share of images or clips whose count per class is exactly right).
- **Sets:**
  - **Full Kit:** the ChemEq25 test split (459 images of real lab equipment, CC BY 4.0; credited in CREDITS).
  - **Improvised:** COCO val2017 images holding cups, bottles, wine glasses, bowls, spoons, scissors or vases (CC BY 4.0 annotations; the images keep their Flickr licences).
  - **Pans:** short synthetic pans across composites of those images, with known counts.
- **These are dataset numbers, not classroom results** ([DATASET-STARTER](../../ml/DATASET-STARTER.md)).
- [`ml/CLASSROOM-PHOTO-PROTOCOL.md`](../../ml/CLASSROOM-PHOTO-PROTOCOL.md) says how to collect our own classroom set (devices, light, angles, no faces), which replaces them as soon as it exists.
- The results are in [TESTING-AND-EVALUATION §2.2](../TESTING-AND-EVALUATION.md).

**Results (7 December 2026).** Old and new pipelines on the same detector outputs:

| Set | Exact count, before → after | Items missed, before → after |
|---|---|---|
| Full Kit stills (459) | 96.7% → 96.7% | 13 → 13 |
| Full Kit pans (12) | 25.0% → **66.7%** | 16 → **7** |
| Full Kit pans, every 3rd frame (slow phone) | 0% → 25.0% | 32 → **14** (3 counted too many) |
| Improvised stills (200) | 11.0% → 11.0% | 918 → 919 |
| Improvised pans (12) | 0% → 0% | 24 → **19** |

- The tracker matters where the camera moves.
- Household recall (13%) is the detector's limit on busy COCO scenes, not the counting's.
- Precision on household stills rose from 81.7% to 83.3%.
- A `confirmScore` sweep (0.40 to 0.55) kept 0.50: lower found a few more household items (recall 15.0%) at a clear cost in precision (77.2%).

### What building it taught us

- **A tile cuts items in half.** The first fake-camera test counted one beaker three times: the tile's half-beaker box did not overlap the whole box enough to merge. Tile boxes touching an inner tile edge are now dropped, and boxes of one family merge when one lies inside the other (intersection over the smaller box ≥ 0.85), as SAHI does.
- **Summing votes favoured the model that runs more often.** With the lab model on every 3rd frame, COCO's "cup" outvoted a better-scored "beaker". Labels are now ranked by their mean score; a label needs two sightings to lead unless it is the only one.
- **The Finder is neither Full Kit nor Improvised.** It looks for both kinds of item, so it scans in a neutral mode.
- **An item half out of the frame is not a new item.** In a live pan with about one item in view, most spurious tracks began as a box cut by the frame's edge. An item first seen like that now needs two more frames to count, so a still photo of it still counts.
- **More lab frames keep items in view.** In the Finder the COCO model found only one of three beakers per frame. On a High device the lab model now runs on every frame in the Finder and sandbox (Full Kit already did), so each item is seen frame after frame.
- **A known limit remains.** With a slow detector and a fast pan, near-identical items can still be counted twice (TESTING §2.2). Ideas tried and dropped, by the numbers:
  - estimating the camera's shift by voting aliased on identical items in a row;
  - keeping the camera's motion over empty frames drifted at turnarounds.

  An appearance cue was the next step; it was built in [the detection accuracy plan](detection-accuracy.md) (P8-127), with a reach and confirm rule timed to the phone's pace. A slow phone now counts the Full Kit pans like a fast one (TESTING §2.3). The app still asks the student to move the phone slowly, and − / + fixes a count.
- **Chrome's CPU throttling slows the page, probably not the detector's worker.** The emulated-phone figures therefore measure the page's responsiveness, and the real-phone figures stay in TESTING §2.1.

## 10. Phones stay responsive

- **Frame time** is reported on two Android profiles in Playwright (CPU slowed 4× for a mid phone and 6× for a low-end one). The numbers are in the testing doc.
- **Low tier:** no tiles, and the lab model every 3rd frame.
- **Tracker and fusion:** O(n·m) with n, m ≤ 30 boxes, no per-frame allocation of large arrays, run on the main thread after the worker's result.
- **Markers:** at most twice a second, and only during a scan.

## Tests

- **Unit:**
  - `tracker.test.ts`: a pan across five cups counts 5, a pan back still counts 5, an occlusion of 5 frames keeps the id, an item that leaves and returns keeps its id, two cups side by side are two;
  - `fusion.test.ts`, `thresholds.test.ts` (hazard class), `tiles.test.ts`, `size.test.ts` (homography maths and size matching), `scanContext.test.ts`.
- **E2E:**
  - `camera.e2e.ts` still passes.
  - **`scan-multi.e2e.ts`**: a fake camera drifts and shakes over three held-out beakers (`fixtures/chemeq25-three-beakers.jpg`), and the Finder must count 3, then still 3. Items leaving and returning are tested exactly in `tracker.test.ts`.

## Tasks

| ID | Task |
|---|---|
| P8-87 | This plan |
| P8-88 | Per-class thresholds (`thresholds.json`, `thresholds.ts`) |
| P8-89 | Cross-model fusion (`equivalence.json`, `fusion.ts`), replacing `merge.ts` |
| P8-90 | Tracker (`tracker.ts`): ids, pan, tally and live counts |
| P8-91 | Scan context: mode and expected materials through the detector; lab model every frame where affordable |
| P8-92 | Tiles on fast devices |
| P8-93 | Size from the mat and the size card; card on /print |
| P8-94 | Inventory UI: "× n" counts with a stepper, ask chips, Scan once (B-162) |
| P8-95 | Lesson, Finder and sandbox use the context-aware scan |
| P8-96 | Evaluation dump and harness, sets and results |
| P8-97 | Classroom photo protocol |
| P8-98 | E2E: multi-item pan video; frame time on two Android profiles |
| P8-99 | Docs: COMPUTER-VISION, TESTING, EXPERIMENT-FINDER, PRIVACY, README |

## Next steps (out of scope)

- A custom v1 model trained on our own classroom photos (P2-02 to P2-05).
- Static INT8 quantization with a calibration set (P2-06).
- 480 or 640 px exports.
- Recognising what liquid is inside a bottle.

## Sources

- Bewley, Ge, Ott, Ramos, Upcroft. *Simple Online and Realtime Tracking*, 2016. arXiv:1602.00763
- Zhang et al. *ByteTrack: Multi-Object Tracking by Associating Every Detection Box*, 2022. arXiv:2110.06864
- Solovyev, Wang, Gabruseva. *Weighted boxes fusion: Ensembling boxes from different object detection models*, 2021. arXiv:1910.13302
- Akyon, Altinuc, Temizel. *Slicing Aided Hyper Inference and Fine-tuning for Small Object Detection*, 2022. arXiv:2202.06934
- Garrido-Jurado et al. *Automatic generation and detection of highly reliable fiducial markers under occlusion* (ArUco), Pattern Recognition 47(6), 2014.
- Hartley and Zisserman. *Multiple View Geometry in Computer Vision*, 2nd ed., ch. 4 (homography estimation).
- ChemEq25 / Chemistry Lab Image Dataset v3, figshare, doi:10.6084/m9.figshare.29110433.v3 (CC BY 4.0).
- Lin et al. *Microsoft COCO: Common Objects in Context*, 2014; COCO 2017 annotations (CC BY 4.0).
