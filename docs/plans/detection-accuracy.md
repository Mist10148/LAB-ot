# Plan: more accurate and more consistent detection

**Status:** built 7 December 2026 · **Branch:** main · **Tasks:** P8-125 to P8-138

> Related: [scan accuracy plan](scan-accuracy.md) · [COMPUTER-VISION](../COMPUTER-VISION.md) · [TESTING §2.2–2.3](../TESTING-AND-EVALUATION.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [classroom photo protocol](../../ml/CLASSROOM-PHOTO-PROTOCOL.md)

## Why

The same table should give the same items and counts, scan after scan and phone after phone. Today it does not always:

- **Look-alikes are counted twice.** With a slow phone and a fast pan, near-identical items lose their identity between frames and are counted again (3 extra items in 12 slow Full Kit pans, TESTING §2.2).
- **Slow phones count worse.** Exact counts on Full Kit pans: 66.7% with every frame, 25.0% with every 3rd frame. The tracker confirms an item after 3 hits in 5 *frames*, but forgets it after 10 *seconds*, so a phone that runs the detector once a second needs three seconds to confirm what a fast phone confirms in a third of a second.
- **Labels can flip.** A track's shown label is re-ranked on every frame.
- **Nothing tells the group why a scan is poor.** Blur, a dark room or items cut by the frame's edge just give worse counts.
- **Household recall is low** (13% on busy COCO scenes) and nobody knows why, class by class.
- **A hazard must never be missed.** Neither bundled model has a `bleach_bottle` class, so the hazard threshold can never fire today: the app relies on the group confirming "no bleach" and on the `bottle` look-alike prompt. The rule must be ready for a model that has the class.
- **Corrections are lost.** "That's not right", − / + and the ask-chip answers are not counted anywhere, so nobody knows which items to photograph and retrain first.

## How each change is judged

Every change is judged by the numbers before it is kept:
- `ml/eval_dump.py` dumps both models' raw boxes once per image or frame.
- `apps/web/scripts/eval-scan.ts` replays them through the app's own TypeScript code before and after the change, on the same sets.
- The sets are Full Kit stills (ChemEq25 test split, 459), Improvised stills (COCO val2017 household subset, 200) and the two synthetic pan sets (12 videos each).
- Each set runs at `--every=1` (every frame) and `--every=3` (a slow phone).

A change is kept only if it helps. Dropped ideas are listed with their numbers at the end.

**These are dataset numbers, not classroom numbers.** No photo was taken in a Philippine classroom. Our own classroom set ([protocol](../../ml/CLASSROOM-PHOTO-PROTOCOL.md)) replaces these sets as the main score as soon as it exists (Task 4).

## A. Consistency

### 1. Appearance cue in the tracker (P8-127)

- **Signature.** The worker already holds the 320 px letterboxed RGBA it fed the model (`detector.worker.ts`). For each box it computes a small colour signature:
  - a 24-bin hue × saturation histogram (12 hues × 2 saturation levels) plus 4 grey bins for low-saturation pixels;
  - taken from the box's inner 60%, so the table around the item counts less;
  - L1-normalised.
  - It costs a few microseconds per box and needs no extra canvas draw.
- **Fusion.** `fusion.ts` averages the signatures of a cluster by score.
- **Tracker.**
  - Each track keeps an exponential moving average of its signature (0.8 old, 0.2 new, as StrongSORT smooths its appearance features).
  - The match key multiplies the overlap or closeness by the appearance similarity (Bhattacharyya coefficient).
  - A centre-only match, with no overlap, needs a similarity of at least τ.
  - A track that left the view can be found again at a wider reach when its similarity is high.
  - The camera's pan is estimated from IoU matches first; centre-only matches count only when there is no IoU match, so one bad match cannot jump the pan.
- **Eval.** `eval_dump.py` computes the same signature (a Python twin with the same bins). A parity test checks it: a fixture image whose expected signature the TypeScript test writes and a Python `unittest` reads.

### 2. Stable labels (P8-128)

- Each track keeps, per label, an exponential moving average of its score (the mode's weight included).
- The shown label changes only when another label has led by a margin for two updates in a row (hysteresis, as Roboflow's "track class lock" does).
- The ask chip still appears when the two leading look-alikes stay close.
- The eval reports **label flips** per item.

### 3. Same result on slow and fast phones (P8-129)

- **Capture time.** `capturedAt` (the time the frame was taken) travels to the worker and back. Today the tracker uses the time the result arrives, which includes the inference time and its jitter.
- **Rules in milliseconds.** The tracker's rules are in milliseconds, not frames:
  - `minHits` strong hits spread over at least `confirmMs`;
  - a share of the frames that ran in the last `windowMs`;
  - a frame the model did not run on is never a miss.
- **thresholds.json.** It gets `version: 2` with the time fields. The reader still accepts the old frame fields (converted at the measured frame interval).
- **Eval.** `eval-scan.ts` advances time by each *source* frame (150 ms), so `--every=3` is honest about elapsed time.
- **Target:** count accuracy at `--every=3` within a few points of `--every=1`.

### 4. Scan quality hints (P8-130, P8-131)

- **Measures.** The worker measures, on the 320 px grey image it already has:
  - **blur:** the variance of the Laplacian;
  - **light:** the mean luminance and the share of clipped dark or bright pixels.
- **Edge.** The tracker reports the share of the frame's boxes cut by its edge.
- **`scanQuality.ts` (pure)** turns these into one hint at a time, with hysteresis (about a second of bad frames to show a hint, and about a second of good ones to clear it):
  - "Hold still";
  - "More light, please";
  - "Too bright: tilt away from the glare";
  - "Step back so everything fits".
- A blurry frame neither confirms nor misses a track, so motion does not count items badly.
- The thresholds are measured on eval frames and on blurred, darkened and brightened copies.
- **Strings** are in English and Filipino (machine-drafted, listed in FIL-REVIEW).
- Counting is never blocked by a hint; the group can always keep scanning or use **Scan once**.

### 5. Repeatability test (P8-132)

- **Jitter.** `eval_dump.py --jitter SEED` shifts the image (±2%), changes its brightness (±15%) and re-runs both models.
- **Repeats.** `eval-scan.ts --repeat=10 --drop=0.1` replays each clip ten times, each with its own seed for the jitter and for 10% dropped frames.
- **What it reports:**
  - the share of runs whose final counts agree with the most common result;
  - the share of runs that agree with the truth.
- **Target:** the same counts in at least 9 of 10 runs on the pan sets.

## B. Accuracy

### 6. Household recall (P8-133)

- **Breakdown.** `eval-scan.ts --detail` breaks each missed item down by cause:
  - no box at all;
  - a box below the decode floor;
  - a box below the class's threshold;
  - a box of the wrong family;
  - an item too small (box area as a share of the frame).
- **What is tried, by the numbers:**
  - lower per-class thresholds where precision allows;
  - tiles in the Finder for small household items (`eval_dump.py --tiles` replays the 2×2 tile, which the app runs on fast devices);
  - a horizontal-flip test-time augmentation for still **Scan once** shots only (`eval_dump.py --flip`, merged by weighted box fusion).
- A change is kept only if it helps, and only where the phone can afford it (frame time on the two Android profiles).

### 7. Look-alikes (P8-134)

- **Shape.** Before the ask chip, a track's box shape adds evidence:
  - height over width: a 9 oz cup is about 0.8, a 250 mL beaker about 1.35, a bottle about 3, a conical flask about 1.6 (from `bench/catalog.ts` dimensions);
  - it is used only for a box that is not cut by the edge.
- **Size.** When the printed mat or size card is in view, the measured size (`size.ts`) decides cup against beaker and bottle against flask.
- The shape prior is measured on the eval sets. The mat part is unit-tested only, because no eval set has a mat.

### 8. Hazards are never missed (P8-135)

- Hazard classes (`bleach_bottle` and any `forbidden` material) keep the lowest threshold.
- A hazard track raises the safety warning on its **first** sighting at or above `minScore`, before it is confirmed, and it is drawn solid.
- **Unit test:** a weak `bleach_bottle` box (score 0.22) triggers the warning.
- The `bottle` look-alike prompt ("The model can't see bleach, but it sees bottles") stays.
- The docs say plainly that today's models have no bleach class.

### 9. Learn from corrections, on the device (P8-136)

- **Where.** A Dexie table `corrections` (database version 5). It is never in the sync outbox and never sent.
- **Each row:**
  - when;
  - where: Finder, lesson or sandbox;
  - the scan mode;
  - what: not right, −, +, remove, ask answered, or "Neither";
  - the class it was;
  - the class the group chose.
- Labels only: no image, box or frame.
- **Recorded at the click sites:** the Finder's inventory, the lesson's "that's not right" and ask chips (including "Neither", which today is not logged), and the sandbox.
- **Shown** on `/dev/detection` (lazy, linked from Settings): per-class counts, and **Download CSV** (the dashboard's `csv.ts` helpers, with formula escaping).
- **Privacy.** A row in PRIVACY-AND-SAFETY §2: kept on this phone, labels only, deleted with the app's data.

## Bugs found while planning

- In-flight frames from an old scan context feed the new tracker, because a context change does not bump `resetAt`.
- "Neither" is not logged (`answerScanQuestion` returns early).
- `eval-scan.ts --every=N` keeps 150 ms per kept frame, so a slow phone's time is wrong.
- The pan estimate uses centre-only matches.

Each gets a B-number and a regression test.

## Tests

- **Unit:**
  - the appearance signature (TypeScript and Python parity);
  - matching with the cue (a fast pan over three identical beakers stays three; two different-coloured cups side by side swap no ids);
  - label hysteresis;
  - time-based timing (the same count at 2 and 10 frames a second);
  - the quality hints and their hysteresis;
  - the hazard rule;
  - the corrections store and CSV.
- **E2E:** the camera tests still pass, plus a new case in `scan-multi.e2e.ts`: a fast pan over three identical beakers counts 3.
- **Docs:**
  - TESTING §2.3: a before → after table (exact counts, items missed, precision, recall, repeatability, label flips, at `--every=1` and `--every=3`);
  - COMPUTER-VISION §4;
  - the scan accuracy plan's "next step";
  - PRIVACY-AND-SAFETY, FIL-REVIEW, PHASE-TASKS and BUGFIX-LOG.

## Results (7 December 2026)

The full table is in [TESTING §2.3](../TESTING-AND-EVALUATION.md). In short, on dataset sets (not classroom):
- **A slow phone counts like a fast one.** On Full Kit pans at `--every=3`, exact counts went from 25.0% to 66.7% and items missed from 14 to 7: the same as reading every frame.
- **The same table gives the same count more often.** On a slow phone, 85.0% of jittered replays agree with their clip's most common count, against 55.8% (Full Kit) and 62.5% (Improvised) before. 6 to 9 of 12 clips reach 9 runs in 10; the target of every clip is not met.
- **Household recall** went from 12.7% to 13.5% (14.0% with tiles on fast phones, 15.1% with Scan once's mirrored frame). 88% of the misses have no box from the model at all: the next model, not the counting, is the way forward (Task 4).

### Kept, and what each did (measured one at a time on the pans)

| Change | Slow phone, Full Kit pans: exact, runs agreeing | Kept because |
|---|---|---|
| Reach grows with the time between frames | 25.0% → 25.0%, 55.8% → 78.3% | Repeatability on slow phones, fewer extra items |
| Confirm over 250 ms rather than 3 frames (gap averaged 50/50, rounded) | → 66.7%, 82.5% (with the rest) | A slow phone confirms an item it sees twice |
| Colour cue (appearance) | 75.0% → 82.5% runs agreeing | Consistency, one fewer extra item |
| Pan from overlapping matches first | neutral to slightly better | Removes a failure mode (one far match jumping the pan) |
| Label hysteresis | no change (labels were already steady) | Guards against flicker at no cost |
| Re-identify a lost item when a new one would confirm where it should be (reach 1 × its diagonal) | runs agreeing 82.5% → 85.0% (every frame 85.8% → 90.0%), over 3 → 2 | Fewer twins, exact counts unchanged |
| Merge two confirmed ids that took turns on one item | neutral on the dumps; the fast-pan e2e went from 1 failure in 6 under load to 12 passes in 12 | A failure mode seen only with a real detector under load |
| Household confirm 0.40 for forks, knives, potted plants; 0.45 for bowls | stills: missed 919 → 909, precision −0.6 | Precision allowed it there |
| Mirrored frame for Scan once | stills: exact 11% → 14%, precision −4 | A Scan once list is checked by the group |

### Dropped, by the numbers

- **Constant-velocity pan prediction:** worse everywhere (Full Kit pans every frame 66.7% → 58.3%, slow phone 8 extra items instead of 3).
- **Look-alike shape prior** (height over width: cup 0.77, beaker 1.36, bottle 3.2, flask 1.65): Full Kit pans 66.7% → 58.3% and beaker recall 96.9% → 93.8%. ChemEq25's beakers are photographed at many angles, so their boxes do not keep one shape. It stays in the code switched off (`shape` option, `shapeFit`), to try again on the classroom set.
- **A lower confirm score for every household class:** 0.45 cost 2.9 points of precision, 0.40 cost 6.1, for 1.2 and 2.3 points of recall.
- **A confirm time of 150 ms:** best exact counts on a slow phone (50% before the gap fix), but worse Improvised repeatability (70.8%).
- **Matching thresholds for colour** (similarity 0.5 or 0.7, re-find reach 1 or 2): no better than 0.6 and 1.5.
- **Coasting** (the pan goes on at its last rate when nothing in view is matched): worse in a noisy simulation of the fast pan (8 runs in 20 exact instead of 14) and so not tried further.
- **Re-identifying within 1.5 × the diagonal:** merged real neighbours on a slow phone (Full Kit slow-phone exact 66.7% → 58.3%).

### What building it taught us

- **The slow phone's problem was distance, not counting.** Items jump three times further between the frames a slow phone reads, so the old reach, set for a fast phone, made a new item of an old one. A reach that grows with the time between frames fixed most of it; the timed confirm rule fixed the rest.
- **The frame gap must be learnt quickly.** A slow moving average of the gap kept a slow phone on the fast rule for its first seconds. Halving old and new, and rounding, made the rule follow the phone within a few frames.
- **Colour helps most when the camera moves.** On stills it changes nothing, as expected; on slow-phone pans it adds 6 to 7 points of agreement.
- **A simulation found what the dumps could not.** The fast-pan e2e test over-counted only in a browser under load. A unit simulation of the same pan with missed detections reproduced it (3 of 20 runs exact at a 200 ms frame gap), and re-identification and twin merging were judged there and then on the dumps.
- **Most household misses are the model's.** 88% of missed household items got no box at all. No counting rule can fix that, so Task 4 gathers data and trains.

## Tasks

| ID | Task |
|---|---|
| P8-125 | This plan |
| P8-126 | Baseline: dumps and eval at `--every=1` and `--every=3`, honest time per source frame, repeatability mode |
| P8-127 | Appearance signature in the worker, fusion and tracker; Python twin and parity test |
| P8-128 | Stable labels (score EMA and hysteresis) |
| P8-129 | Capture time and time-based tracker rules; thresholds.json v2 |
| P8-130 | Quality measures in the worker; `scanQuality.ts` |
| P8-131 | Quality hints in the Finder, lessons and sandbox; English and Filipino |
| P8-132 | Repeatability eval (`--jitter`, `--repeat`, `--drop`) |
| P8-133 | Per-class miss breakdown; threshold, tile and flip experiments |
| P8-134 | Look-alike shape and size prior |
| P8-135 | Hazard on first sighting; test |
| P8-136 | Corrections store, dev page and CSV |
| P8-137 | E2E fast pan over three identical beakers |
| P8-138 | Docs and results |

## Sources

- Bewley et al. *Simple Online and Realtime Tracking*, 2016. arXiv:1602.00763
- Wojke, Bewley, Paulus. *Simple Online and Realtime Tracking with a Deep Association Metric* (DeepSORT), 2017. arXiv:1703.07402
- Du et al. *StrongSORT: Make DeepSORT Great Again*, 2022 (exponential moving average of appearance). arXiv:2202.13514
- Aharon, Orfaig, Bobrovsky. *BoT-SORT: Robust Associations Multi-Pedestrian Tracking*, 2022 (camera-motion compensation). arXiv:2206.14651
- Zhang et al. *ByteTrack*, 2022; its track buffer scales with the frame rate (`buffer_size = frame_rate / 30 · track_buffer`). arXiv:2110.06864
- Cao et al. *Observation-Centric SORT*, 2023. arXiv:2203.14360
- Swain and Ballard. *Color Indexing*, International Journal of Computer Vision 7(1), 1991 (colour histograms for matching).
- Bhattacharyya coefficient for histogram comparison: OpenCV `compareHist` documentation.
- Pech-Pacheco et al. *Diatom autofocusing in brightfield microscopy: a comparative study*, ICPR 2000 (variance of the Laplacian as a focus measure).
- Roboflow Workflows, *Track Class Lock* block (vote margin and switch-after hysteresis): https://docs.roboflow.com/workflows/blocks/blocks/video-processing/track-class-lock
- Ultralytics YOLOv5 test-time augmentation (flip and scales: mAP 0.504 → 0.516 at 2–3× the time): https://docs.ultralytics.com/yolov5/tutorials/test_time_augmentation/
- Akyon, Altinuc, Temizel. *Slicing Aided Hyper Inference*, 2022. arXiv:2202.06934
- Solovyev, Wang, Gabruseva. *Weighted boxes fusion*, 2021. arXiv:1910.13302
