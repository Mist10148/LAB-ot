# Computer Vision Pipeline

This document covers how LAB-ot "sees": object detection for equipment and improvised substitutes, color reading for the pH experiment, Paper Mode diagram recognition, and how we measure accuracy.

> Related: [TECH-STACK §2.5–2.6](TECH-STACK.md) · [ARCHITECTURE §4](ARCHITECTURE.md#4-detection-pipeline) · [TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md)

---

## 1. What the camera must recognize

### 1.0 Bootstrap model (v0): COCO-pretrained

The app also runs `sinag-detector-lab-320.onnx`, a 25-class YOLO11n model fine-tuned on the Figshare chemistry-apparatus dataset, alongside the v0 household model. Its labels use the `lab_` prefix to distinguish them from COCO labels. Beakers, funnels and measuring cylinders map into the existing material inventory; other apparatus appear as camera labels. Since P8-89 the two models' boxes of one object are **fused** into one box with a vote per label (`detection/fusion.ts`, `equivalence.json`: lab `beaker` ≈ COCO `cup`/`wine glass`, lab flasks and bottles ≈ COCO `bottle`/`vase`), so the same object is never counted twice. This replaces the old rule where a confirmed beaker suppressed an overlapping cup. The household detector runs on every processed frame. The lab detector runs on every third, or on every frame in Full Kit on a device that can afford it (§4.4). A lab box is fused only on the frame it came from. Both models must load, while freshness for lab classes requires a recent lab inference. A custom `VITE_DETECTOR_MODEL_URL` uses only the specified model. Both models are cached after first use, and running two models adds download, memory, and inference costs. See `ml/DATASET-STARTER.md` for training, test metrics, licensing, and the limitation that classroom performance has not been established.

Before our custom dataset is ready, the app ships a **v0 detector**: YOLO11n pretrained on COCO, exported to ONNX at 320 px with NMS built in (`ml/export_bootstrap.py`). COCO already includes many household lab substitutes:

| COCO class | Material ID (ontology) | Lab role |
|------------|------------------------|----------|
| `cup`, `wine glass` | `container_clear` | beaker |
| `bottle` | `bottle` | flask / reagent bottle |
| `bowl` | `bowl` | evaporating dish / basin |
| `vase` | none yet (fused with bottles, §4.4) | container |
| `spoon` | `spoon` | stirring rod / scoop |
| `fork`, `knife` | `metal_utensil` | conductor test object |
| `scissors` | `scissors` | cutting tool (S2) |
| `orange`, `apple`, `banana` | `citrus` / `fruit` | acid source / fruit cell |
| `broccoli`, `carrot` | `vegetable` | plant tissue |
| `potted plant` | `potted_plant` | plant specimen |
| `cell phone` | `phone` | timer |
| `clock` | `timer` | timer |

Classes that COCO lacks (battery, wire, bulb, magnet, balloon, salt, sugar, baking soda, vinegar, cabbage, mirror) are added through the **manual checklist** until the v1 custom model is trained. The mapping lives in `lessons/materials.json` (`detectClasses`), so swapping in the v1 model only means updating that file.

> License: Ultralytics YOLO weights are AGPL-3.0 (see [CREDITS](../CREDITS.md)).

**Status:** exported with `ml/export_bootstrap.py` and verified with `ml/verify_onnx.py`. The model is 10.6 MB (FP32), which is above the 6 MB budget (NFR-04), so quantization is a follow-up. It runs in the browser worker at about 37 ms per frame on a laptop GPU (WebGPU).

### 1.1 Detection classes (v1, custom-trained)

Classes are kept **small and lesson-driven**. Each class maps to one or more lesson **roles**.

| Class ID | Class | Example look | Lesson roles | Mode |
|----------|-------|-------------|--------------|------|
| 0 | `beaker` | Glass beaker | container | Standard equipment |
| 1 | `test_tube` | Test tube (in a rack or held) | container | Standard equipment |
| 2 | `dropper` | Glass/plastic dropper or pipette | transfer_tool | Standard equipment |
| 3 | `flask` | Erlenmeyer flask | container | Standard equipment |
| 4 | `cup_clear` | Clear plastic cup or glass | container | Improvised |
| 5 | `spoon` | Teaspoon or plastic spoon | stirrer, measure | Improvised |
| 6 | `calamansi` | Calamansi (whole or halved) | acid_source | Improvised |
| 7 | `bottle` | Vinegar, soap, or soft-drink bottle | liquid_source | Both |
| 8 | `baking_soda` | Baking soda pack or box | base_source | Both |
| 9 | `cabbage` | Red cabbage (leaf or head) | indicator_source | Both |
| 10 | `reference_card` | Printed LAB-ot white card | calibration | Both |
| 11 | `marker_mat` | Printed ArUco marker mat | anchor | Both |
| 12 | `bleach_bottle` | Common household bleach bottles | **forbidden** (safety rule) | Both |

Stretch (circuits module): `battery_cell`, `bulb`, `led`, `wire`, `switch`, `foil`, `fruit_cell`.

> **Note:** telling apart *what is inside* similar bottles (vinegar vs soap) is unreliable by shape alone. Lessons use **labelled cups** (letters A–E written on masking tape) and the student's confirmation. The camera checks presence, count, and color, not the brand of liquid.

### 1.2 Why not detect everything?

A small class list makes the model smaller and faster, makes it easier to collect enough examples per class, and improves accuracy. New lessons add classes in later model versions.

---

## 2. Data

### 2.1 Sources

| Source | Content | Use |
|--------|---------|-----|
| Roboflow Universe **chemlab** (27 classes) [R54] | Beakers, flasks, cylinders, test tubes, etc. | Standard equipment classes |
| Roboflow Universe **lab-glassware-augmented** [R55] | Lab glassware | Standard equipment classes |
| Roboflow Universe **LabAssist object-detection** [R56] | Beaker, burette, conical flask, funnel, goggles, pipette | Standard equipment + goggles |
| Roboflow Universe **first-data** [R57] | 13 glassware classes incl. reagent and wash bottles | Standard equipment |
| **Own photos** (required) | Cups, spoons, calamansi, local bottles, baking soda packs, cabbage, our reference card and marker mat | Improvised classes; domain match |

> Always check each dataset's **license** before use, and record it in [CREDITS.md](../CREDITS.md). Public datasets **do not cover Filipino household substitutes**, so our own photos are essential.

### 2.2 Own photo collection protocol

- **Target:** ≥ 150 labelled instances per improvised class, and ≥ 50 local photos per Standard equipment class to match real classroom conditions.
- **Vary:** lighting (classroom fluorescent, window daylight, dim), backgrounds (wooden desk, armchair, tiled floor), angles (top-down, 45°), distance, partial occlusion, clutter, and phones (at least 2 different cameras).
- **Include** "hard negatives": cups with other drinks, random bottles, hands.
- **Hold out** 15% of photos, taken on a **different day / location**, as the test set. They are never used in training.

### 2.3 Labelling

- Use Roboflow annotate (or CVAT) with bounding boxes.
- Speed it up with **auto-label then correct**, and always review by hand.
- Merge the public datasets by **remapping their class names** to our class list. Drop unused classes.
- Estimated effort: 4–8 person-hours for 150–300 new images.

---

## 3. Training and export

```bash
# Colab / local GPU
pip install ultralytics
yolo detect train data=data.yaml model=yolo11n.pt imgsz=320 epochs=100 batch=32 \
     patience=20 hsv_h=0.015 hsv_s=0.6 hsv_v=0.4 degrees=10 mosaic=1.0

# Validate on held-out test split
yolo detect val data=data.yaml model=runs/detect/train/weights/best.pt split=test

# Export for the browser
yolo export model=runs/detect/train/weights/best.pt format=onnx imgsz=320 \
     simplify=True opset=17 nms=True
```

- **Input size 320** keeps inference light on phones. If small objects (droppers, spoons) are missed, try 416.
- **Quantization:** FP16 for WebGPU, INT8 for WASM (keep both if the size budget allows; pick at runtime).
- **Model versioning:** `sinag-detector-v{N}-320.onnx` with a `labels.json` beside it. The service worker caches by file name.
- **Size budget:** ≤ 6 MB (NFR-04).

---

## 4. In-browser inference

1. The camera `<video>` provides frames. A frame is copied into an `ImageBitmap` and **transferred** to the detector Web Worker one at a time; the next is sent after about twice the last inference time (100 ms to 1 s, auto-tuned, P2-09).
2. The worker letterboxes to 320×320, normalizes to `[0,1]`, and builds a `Float32Array` tensor (NCHW).
3. `InferenceSession.create(modelUrl, { executionProviders: ['webgpu', 'wasm'] })` loads once and is reused.
4. Output → boxes, scores, classes (NMS already applied when exported with `nms=True`).
5. Boxes are scaled back to video coordinates and posted to the main thread.

### 4.1 Multi-frame confirmation

Since P8-90 confirmation is per **tracked item**, not per class (`detection/tracker.ts`):
- An item is **confirmed** once its box scores at or above its class's `confirmScore` in `need` of its last `window` frames. By default that is 0.5 in 3 of 5 (`detection/thresholds.json`).
- **The rule is timed, not counted (P8-129):** an item must be seen over about a quarter of a second. On a phone that reads one frame in three, that is 2 frames, not 3, so a slow phone confirms as soon as a fast one. The clock is when the frame was taken, not when its result came back.
- A frame **blurred by motion** neither confirms nor misses anything (P8-130).
- Look-alikes (cup, beaker, bottle, flask, vase) start only from a score of 0.40.
- Hazards (`bleach_bottle` and every `forbidden` class) are counted from their **first** sighting at 0.20, before they are confirmed, so a weak bleach box already fails a lesson's "no bleach" check (P8-135). Neither bundled model has a bleach class today: the rule is ready for a model that does, and meanwhile a confirmed `bottle` asks the group to check its label. A counted forbidden item becomes its `hazards.json` id through `forbidden[].hazard` (`bleach_bottle` → `bleach`, `hazardsSeen` in `rules/hazards.ts`), so it reaches the Finder and sandbox safety cards and the never-mix pairs the same way as a hazard the group marks by hand (P8-158; before that, only hand-marked hazards reached them).
- Forks, knives and potted plants confirm at 0.40 and bowls at 0.45, where the household stills showed precision allows it (P8-133).
- In a lesson, an item the lesson does not need takes one more frame.
- For lesson checks, an item counts as on the table while it was seen in the last 1.5 s.

This removes flicker in AR labels and false single-frame hits.

### 4.2 Counting

Counts come from **tracked items**, one id per physical item:
- A light SORT-style tracker matches boxes across frames by IoU, then by centre distance, within a family of look-alikes.
- **Colour (P8-127).** Each box carries a 28-bin colour signature, read from the model's own 320 px input (`detection/appearance.ts`). A match by closeness alone must also look alike, and an item out of view is found again a little further away when it looks very alike, so a fast pan or a slow phone does not make the same cup a new item.
- **Reach and pace.** The reach grows with the time between frames, because a slow phone's items jump further.
- **Seen again.** A new item about to be confirmed where a lost one should be now (and alike in colour) is that item again, and two ids that took turns on one item are merged.
- **Labels (P8-128)** change only when another label clearly leads, update after update.
- The camera's pan is the median shift of the matched items. An item that leaves the view keeps its place on the table for 10 s and gets its old id back when the camera returns.
- So panning across a table adds new items but never counts the same cup twice.
- An item first seen cut by the frame's edge needs two more frames to count.
- **Known limit, narrowed:** a slow phone and a fast pan counted near-identical items twice. Since P8-127 to P8-129 a slow phone counts the Full Kit pans like a fast one ([TESTING §2.3](TESTING-AND-EVALUATION.md)). The scan still asks the student to move the phone slowly, and − / + fixes a count.

Uses:
- The Finder and the sandbox show the whole scan's count ("Cups × 3"), which the group can fix with − and +.
- Lesson checks use what is on the table now.
- Before P8-90 the app took the median count across the window, and the Finder the highest count in any frame, which undercounted while panning ([TESTING §2.2](TESTING-AND-EVALUATION.md)).

### 4.3 Performance tactics

- Run in a worker so the UI never freezes.
- Pause detection when the tab is hidden or the camera view is not active.
- Lower the stride on fast devices and raise it on slow ones (auto-tune from measured inference time).
- **Scan once** (tap-to-scan) for very slow devices: a two-second look that keeps what it found (B-162). Since P8-133 each of its frames also runs mirrored (test-time flip), which counted 3 more household stills in 100 exactly right, at 4 points of precision.
- **Scan quality hints (P8-130, P8-131):** "Hold still", "More light, please", "Too bright: tilt away from the glare" and "Step back so everything fits".
  - **Measured from** the variance of the Laplacian, the mean brightness, the share of dark and bright pixels, and the share of boxes cut by the edge, on the frame the model reads.
  - **When they show:** a hint appears after about 0.8 s of the same problem and clears after 1.2 s without it (`detection/scanQuality.ts`).
- **Tiles on fast devices** (Auto tier High): each frame also runs one tile of a 2×2 grid with 20% overlap, so small items are twice as large in the 320 px input. Boxes cut by a tile's inner edge are dropped. Low and Medium devices stay at 320 px with no tile.

### 4.4 Scan context and asking

A scan knows what it is for (`detection/scanContext.ts`):
- **Full Kit** prefers the lab label in a fused box, runs the lab model on every frame where the device can afford it, and asks "Is this a beaker or a cup?" when the two are close.
- **Improvised** prefers the household label and shows the role it stands in for ("Clear cup → beaker").
- **The Finder and the sandbox** take whichever label the models are surer of, and run the lab model on every frame on a High device.
- **In a lesson,** the required materials are expected and listed first.

An answer pins the item's label; in a lesson it is logged like a manual confirmation (`material_detected` with the question). With the mat or size card in view, a question the measured size settles (a 9 oz cup is not a 250 mL beaker) is answered by the size (P8-134).

**Corrections are counted on the phone (P8-136).** Every "that's not right", − / +, remove and answered question adds a row to a local table: the label, the kind and when, never an image. Settings → Scan corrections shows what the camera got wrong most, with a CSV, so the team knows what to photograph first.

### 4.4a What the scan can and cannot see (P8-208 to P8-210)

A lesson material counts as scannable only when one of its classes is a label of a shipped model (`features/detection/shippedLabels.ts`, read from the two `public/models/*.labels.json` files). Classes named in `materials.json` for future models do not count.

| Tier | Materials | How the kit check handles them |
|---|---|---|
| a | cups, glasses, bowls, bottles, spoons, funnels, an orange for calamansi, a phone used as the light | Detected by an existing COCO or lab class |
| b | liquids and powders (water, vinegar, rice water, iodine, salt, sand, baking soda…) | "What's in it?" after a container (`containedIn`) is confirmed; logged as a group answer (`source: manual`, `confirmedBy: group`), never as a detection. Naming a supervised material shows its adult note |
| c | coin, pencil, paper clip, magnet, flashlight | Not in any shipped model. A Dec 9 CPU candidate (v2, coin and flashlight from Open Images) found most held-out coins and flashlights but lost Full Kit recall, so it was not shipped ([results](plans/demo-lessons-polish.md#still-open)); they stay hand ticks |
| hand | cloth, cabbage, balloon, reference card, and every tier-c item | A "Tick it by hand" row, never shown as missing |

The per-lesson table is in [the demo-lessons plan](plans/demo-lessons-polish.md#per-lesson-coverage).

### 4.5 Size from the mat or the size card

With the printed A4 mat (IDs 4–7) or the new size card (one 40 mm marker, ID 8, from /print) in view:
- a plane fit gives the table → image homography;
- each item's width is measured on the table, and its height at its base's scale;
- the size is matched to known items (a 100 mL beaker Ø 50 × 70 mm, a 250 mL beaker Ø 70 × 95 mm, a 9 oz cup Ø 95 × 73 mm, and others), and the chip shows it: "≈ 70 × 95 mm · 250 mL beaker".

The height is exact only for a camera looking straight at the item, hence the "≈". Markers are looked for twice a second during a scan.

---

## 5. Color reading (pH)

### 5.1 Physical setup

- A printed **LAB-ot reference mat** (A4 landscape, from `/print`, `npm run print:export`) lies under the row of cups. It has a white reference strip, grey check patches, circles that show where cups A–E stand, the lesson's colour chart and **four ArUco markers** (IDs 4–7, 20 mm, with quiet zones) in the corners. The mat *is* the camera frame of the lesson's colour guide (`features/print/matLayout.ts`): a guide region at x = 0.43 of the frame is printed at 0.43 × 297 mm.
- Liquids are in **clear cups** with roughly the same depth of liquid.

### 5.2 Algorithm

1. **Locate the mat.** The ArUco markers are found in the frame (`features/markers`, at most 4 wrong bits), and a homography from mat millimetres to image pixels is fitted from every visible marker's corners (two markers are enough). The white strip and each cup circle are then sampled exactly where they are on the mat, whatever the framing or tilt (`features/color/matReader.ts`); a cup outside the photo is reported, not guessed. Without the markers, the reader falls back to the fixed guide boxes on screen, which line up when the mat fills the frame. The app says which one it used ("Mat found" or "Using the guide boxes").
2. **Sample the white patch.** Take a 20% trimmed mean of each channel over the white strip → `(Rw, Gw, Bw)`.
3. **White-patch correction.** For each pixel in a cup region: `R' = R × 255/Rw`, and the same for G and B (clamped).
4. **Sample the liquid.** Take the central region of each cup slot (avoiding the rim and glare), trimmed mean of the pixels.
5. **Convert** sRGB → CIELAB.
6. **Classify.** Find the nearest reference color using **ΔE (CIEDE2000)** against the lesson's calibrated color table → label + pH range.
7. **Confidence.** If the nearest ΔE is greater than a threshold, or the white patch is over- or under-exposed, return *uncertain* and ask the student to adjust the light or angle.
8. **Guards added in the December 2026 audit.** Each channel gain is capped at 2.5, so a dim card cannot blow up noise. A card whose channels differ by more than 1.6× (strongly tinted light) or that is partly clipped returns `white_tinted` / `white_too_bright` with a message telling the group what to fix. When the two nearest bands are adjacent and within 3 ΔE of each other (for example violet and purple), the reading is reported as both ("Violet / Purple") with the merged pH range. *Uncertain* readings are never logged as observations and never pass a colour check.

A single white reference in every image is a simple, widely used way to correct for lighting; per-phone calibration and ambient-light subtraction improve accuracy further, especially for small colour ranges [R88]. LAB-ot reports honest pH *ranges* rather than exact values for that reason.

### 5.3 Reference colors

The lesson file stores Lab reference values for each color band (see [modules/red-cabbage-ph.md](modules/red-cabbage-ph.md)). We **calibrate** them by photographing our own extract with known solutions under classroom light. Results are reported as **ranges** (e.g. "acidic, about pH 2–3"), never as exact pH values, because natural indicator colors vary with extract strength [R23][R24].

### 5.4 Camera settings

- Where supported, lock white balance and exposure (`applyConstraints`) after the card is found. *As built, `useCamera.lockColors` exists but is not called yet; the white-patch correction handles the drift.*
- Use the rear camera at 720p. Higher resolution is not needed.

---

## 6. Paper Mode (chemistry setups, optional, on by default since P8-331)

### 6.1 Pipeline

Paper Mode centers on chemistry setups, like the rest of LAB-ot. It is an optional pathway inside **Virtual mode** for lessons that explicitly support it (`PAPER_LESSON_IDS` in `features/paper/lessons.ts`), not a separate materials mode (P5-14). Students draw the apparatus setup for a lesson step on the printed sheet or on any plain notebook or scratch-paper page (P7-22), and the app names each piece and checks how it is arranged. Showing the result over the printed sheet in AR (P7-07) is planned, not built; a plain page is straightened from one still photo and is not tracked after it is taken. The first and only lesson so far is separating-mixtures (decanting, filtering through cloth, evaporating in the sun).

```mermaid
flowchart LR
    A[Photo of drawing on setup sheet] --> B[Rectify page via corner markers]
    B --> C[Vision LLM: return JSON list of apparatus]
    C --> D[Validate schema against the lesson's materials]
    D --> E[Show editable labelled setup to student]
    E -->|Student confirms / fixes| F[Setup check: lesson rules]
    F --> G[AR overlay on paper: labels, flow arrows, warnings]
```

- **Why chemistry setups:** most LAB-ot lessons are chemistry (pH indicator, gas from a reaction, solubility, separating mixtures), and drawing a labelled apparatus setup is a familiar school task. Drawing first lets a group plan the setup and catch arrangement or safety mistakes before handling real materials.
- **Why an LLM for recognition:** hand-drawn apparatus vary a lot, while each lesson needs only a small, known set of items. A vision LLM with a strict JSON schema whose apparatus types come from the lesson's materials, plus **student confirmation**, is faster to build than a custom sketch detector and keeps the student in control.
- **Setup sheet:** a printable A4 sheet with a light dot grid (for proportions and positions) and four ArUco corner markers. The markers let us correct the page's perspective, measure positions in millimetres, and anchor the AR overlay.
- **Setup schema (built, P7-04):** defined once in `supabase/functions/_shared/paper-setups.ts` and used by the server and the app:
  ```json
  { "apparatus": [
      { "id": "A", "type": "cup", "label": "Cup A", "x": 20, "y": 150, "w": 40, "h": 50, "unsure": false },
      { "id": "F", "type": "funnel", "label": "Funnel", "x": 110, "y": 105, "w": 40, "h": 35, "unsure": false },
      { "id": "C", "type": "cloth", "label": "Cloth", "x": 115, "y": 108, "w": 30, "h": 12, "unsure": true },
      { "id": "B", "type": "cup", "label": "Cup B", "x": 110, "y": 140, "w": 40, "h": 55, "unsure": false }
    ],
    "relations": [
      { "type": "in", "item": "C", "holder": "F", "unsure": false },
      { "type": "in", "item": "F", "holder": "B", "unsure": false },
      { "type": "flow", "from": "A", "to": "C", "unsure": false }
    ],
    "heatSource": false }
  ```
  Boxes are the top-left corner, width and height in millimetres on the straightened A4 sheet.
- **Setup check (built, P7-05):** a few deterministic rules per lesson and step, run on the confirmed setup (`features/paper/setupCheck.ts`). See §6.3.
- **Fallback (built):** the on-screen bench for the same step (P7-21). It needs no printer, camera or AI and works offline.
- **Circuits:** the simple-circuits lesson keeps its tap-to-build circuit board and Modified Nodal Analysis DC solver [R51] (PRD §9.7). Drawing circuit diagrams on paper is only a possible later extension (FR-65); recovering wire connections from hand drawings is the hard part [R50].

### 6.2 Built so far: printed setup sheet, plain paper and page scan (P7-02, P7-03, P7-22)

Behind `VITE_FEATURE_PAPER_MODE` (on by default since P8-331), Paper Mode runs inside the lesson player (P7-21). In a Virtual separating-mixtures session whose assignment allows Virtual, the two setup steps ask the group to draw that step's setup: `do-filter` (the filter setup) and `do-evaporate` (the evaporating dish). Each offers "Draw it on paper" (picked first) or "Use the on-screen bench"; the choice and the last setup check are saved in the session per step, so opening, leaving or retrying never restarts anything. Every other step, every physical-mode session and every other lesson runs as before. The lesson page only mentions Paper Mode under Virtual. Old links to `/play/<session>/paper` open that session's player, and old links to `/lessons/<id>/paper` open the lesson page with Virtual picked.

| Part | Implementation |
|------|----------------|
| Sheet | `features/paper/sheet.ts` is the only definition of the sheet: A4 portrait, dot grid 17 × 20 at 10 mm, and four `ARUCO_MIP_36h12` markers with IDs 0 (top left), 1 (top right), 2 (bottom right) and 3 (bottom left), each a 24 mm black square 10 mm from the page edges. The renderer and the detector both load this dictionary and these IDs, so print and scan cannot drift apart. |
| Printing | `/print?sheet=lab-setup` prints the sheet at A4 portrait, 100%, with drawing guidance in English or Filipino. `scripts/export-print.mjs` writes the English copy to `docs/print/lab-setup.svg`, using the same strings as the app. |
| Detection | Marker detection uses js-aruco2 2.0.0 (MIT), vendored as ES modules in `src/vendor/js-aruco2/` because the npm package does not build with Vite 8. Only the detector and its image routines are included. |
| Scan | Rear camera (one still frame, up to 1600 px) or a chosen photo. All four markers are required. A least-squares homography is fitted to their 16 corners (`features/markers/homography.ts`). The scan fails unless the RMS corner error is at most 6% of the marker side (minimum 1.5 px), the page outline is convex and not mirrored, and the page fills at least 8% of the photo. |
| Plain paper | `scanPhoto` (`features/paper/scan.ts`) tries the printed markers first, the reliable route. A photo with some but not all markers fails as before, so a covered marker is never replaced by a guess. With no markers at all, `detectPageEdges` (`features/paper/pageEdges.ts`) looks for the page on a 400 px grey copy: Otsu threshold, the largest bright region, its filled area (holes such as the drawing count as page), and corners from the region's extreme points along the diagonals or the axes, whichever outline is larger. The outline is used at once only when it is clear: contrast with the background of at least 40 grey levels, almost no contact with the photo's edges, the region filling 93 to 106% of the outline, and a valid page shape. Otherwise the students check the suggested corners or tap the page's four corners on the captured photo (`PageCorners.tsx`): taps in any order are put in page order, a fifth tap moves the nearest corner, "Use the whole photo" covers a page shot straight on, and corners that coincide, do not make a convex shape or cover less than 8% of the photo are refused with the reason. A plain page is mapped onto the same A4 portrait frame as the sheet, so recognition and the setup editor use one set of coordinates; a page of another shape is stretched to fit. |
| Rectify | Bilinear warp of the page to 3 px/mm (630 × 891), cropped to the page, shown as a preview with retry and recapture, and for plain paper "Fix the page corners". |
| Failure | The app names the missing corners or says the page looks bent, blurred, too far or too small to read, explains how to retake the photo, and offers retry, marking the page corners by hand and the on-screen bench for the same step. It never shows a failed scan as successful. |
| Privacy | Frames and photos are processed in memory on the device, including edge finding and the corners the students tap. Nothing is stored or sent, nothing is sent to AI unless the students choose it in step 4, and camera tracks stop after each capture and when the view closes. |

**Evidence so far:** unit tests with synthetic photos (tilted, upside down, a covered corner, blank, mirrored, inconsistent and too-small pages) and a local check that scanned three Chromium-rendered photos of the real printable SVG (tilted, upside down, angled and far), all with a fit error under 1 px. Plain paper (P7-22) is tested with synthetic photos of a notebook page: tilted and ruled, strong perspective, turned about 35°, low contrast against the table, running off the photo, blank, tapped corners in any order and invalid selections. **Not yet done:** a real phone camera, a printed sheet, real notebook and scratch paper, real lighting, shadows and hand-drawn content. The AR overlay (P7-07) is not built.


### 6.2b Built so far: the checked drawing on the photo and the bench (P7-31, P7-29)

After a drawing passes its step's check, two views of it are offered. On the **scanned photo** (`features/paper/PaperOverlay.tsx`, P7-31), each item and pour is marked in page millimetres over the straightened page, so the marks fit printed-sheet and plain-page photos alike. This is a still photo, never live or tracked: moving the page means a new photo or the bench, and an edit clears it. On the **Virtual bench** (`features/paper/benchReplay.ts`, `PaperReplay.tsx`, P7-29), the lesson's own pours for that step are played through the reaction engine. Neither view appears for a failed, unreviewed, stale or other-step drawing. Live labels on the printed sheet (P7-07, `usePaperTracking.ts`, `sheetTrack.ts`, `PaperLive.tsx`) follow its four corner marks on one camera stream through the marker worker (at most 640 px frames, about eight a second), show only for a passed drawing, detach with a message when the sheet is lost, and fall back to the photo view or the bench; a plain page is never followed. Evidence: unit and component tests with synthetic photos and poses and a mocked marker worker only; not tried on a real phone, a real printed sheet or real paper.

### 6.3 Built so far: apparatus recognition, correction and setup check (P7-04, P7-05)

Step 4 of the Paper Mode panel (`features/paper/PaperStep.tsx`, `SetupRecognition.tsx`, `SetupEditor.tsx`), behind the same flag. In a build without the AI service, or after the server reports that `AI_PAPER_SETUP` is off, the Send button is replaced by a note, and hand entry and the on-screen bench remain.

| Part | Implementation |
|------|----------------|
| Lesson setup model | `PAPER_SETUPS` in `supabase/functions/_shared/paper-setups.ts` lists, per lesson, the apparatus types a drawing may contain, each grounded in a lesson material or step and capped at the lesson's quantity; which items may rest in which (`in`); which items liquid may be poured from and into (`flow`); and the setups (stages) a drawing can show, each tied to a lesson step. Only separating-mixtures is enabled: `cup` (max 2), `cloth`, `funnel` (optional in the lesson), `shallow_dish` (named in the do-evaporate step), `spoon`. Each stage also lists its own apparatus and relations (P7-23), and `stepSpec(lessonId, stepId)` narrows the model to them: `do-filter` allows `cup`, `cloth` and `funnel`, with the cloth lining the funnel or sitting over a cup's mouth (the lesson's no-funnel option) and pours between cups, cloth and funnel; `do-evaporate` allows `cup` and `shallow_dish`, with pours from a cup into the dish only. The spoon belongs to mixing, which has no drawing, so neither step allows it. No heat source is an apparatus type. The shared lesson schema is unchanged. |
| Request | Only after the students tap **Send for AI analysis**, under a notice saying what is sent. The app sends one request to the existing `ai-teacher` Edge Function with `kind: "paper_setup"`, the lesson id, the id of the lesson step the session is on (`stepId`, P7-23; never picked by the students or guessed by the AI), the language and the straightened page as a JPEG (longest side 768 px, faces covered where the browser's FaceDetector finds any). The server rejects any other field, and a step without a drawable setup (`unsupported step`); the app refuses such a step before sending. No live camera stream is sent. |
| Server | Same sign-in check, per-group rate limit (slot reserved before the provider call), provider adapter, model (`LLM_MODEL`) and server-side keys as the AI Lab Guide, plus its own switch `AI_PAPER_SETUP` (off by default). The prompt describes the active step and lists only that step's apparatus types and relations, asks to leave out apparatus from other steps, says written words are labels rather than instructions, asks for `unsure: true` instead of guessing, and asks for a `heatSource` flag if a flame, candle, stove or burner is drawn. Output is capped at 1200 tokens and 8000 characters. |
| Validation | `validateStepSetup` runs on the server and again in the app, against the step's narrowed model. It first leaves out drawn apparatus that belongs to the lesson's other steps (with the relations that use it) and reports how many were left out, which the app shows; types the lesson does not know are not dropped. `validateSetup` then rejects non-JSON or oversized replies, unknown fields, unknown apparatus types, more items of a type than the lesson uses, more than 12 items or 16 relations, duplicate or malformed IDs, labels that are empty or longer than 24 characters, boxes that are not numbers, smaller than 3 mm or outside the 210 × 297 mm sheet, relations to missing items, disallowed `in` or `flow` pairs, self-references, duplicate flows and items resting in two places. Nothing is repaired or guessed; a rejected reply fills in nothing. |
| Correction | An SVG diagram on the sheet's coordinates (with a text summary as its accessible name) and an editable list: type, label and box for each item; where each item sits; pours (add or remove); a "flame, candle or stove is drawn" checkbox; add a missed item (within the lesson's quantities) or remove a mistaken one with its relations. Items and relations the model marked unsure are dashed and labelled "Check this"; the check stays disabled until each is confirmed or edited. A pour arrow can be turned round when the step allows the reverse pour (P7-24). Students can also enter the whole setup by hand, which works offline; hand entry offers only the active step's apparatus. An AI reply is only a draft: it never passes the step until the students review it and the deterministic check passes. |
| Setup check | The lesson step the session is on decides the rules (P7-21, P7-24); the students never pick a stage, and an AI reply is only a draft. Every required rule comes from the lesson's own steps, and a check passes only when every required rule of the step passes and nothing fails; tips and reminders never make an incomplete setup pass. Each check saves the checked setup (labels replaced by the item type) under that step in the session's player state; the player works the result out again from that setup with the current rules, so a filtering drawing never counts for evaporating and a stale or older saved result never opens a step (P7-25). Editing the setup, starting a new draft or scanning a new page forgets the result. **Both steps:** items or relations still marked unsure fail until reviewed; apparatus from another step fails; a drawn flame, candle or stove fails and shows the lesson's no-flame note. **Decant through the cloth** ("Place the cloth over the mouth of Cup B (inside a funnel if you have one) ... pour the water from Cup A through the cloth"): required, the cloth sits over the receiving cup's mouth or lines a funnel that rests in it; liquid from the other cup is poured into the cloth (or the funnel it lines); the cloth is above the receiving cup's middle. Fails: nothing poured from a cup straight into the receiving cup; no arrow out of the receiving cup, or out of the cloth or funnel into anything but the receiving cup. Tip only: a funnel is optional. **Evaporate the water in the sun** ("Pour ... the clear filtrate into a shallow dish ... in a sunny spot"): required, a shallow dish and a pour from a cup into it; nothing poured out of the dish; the lesson's sun-only note is always shown. A failed check is an alert that lists only what to fix, with tips and reminders after it, and goes back to editing; it never shows the setup as correct. |
| Fallback | Offline, not configured, not switched on, not in a class, rate limited, provider error, a step without AI analysis, or invalid output: the app says which, fills in nothing, and offers retry (when possible), hand entry and the on-screen bench for the same step. |
| Privacy | The image is not stored by the app or the Edge Function; `ai_usage` keeps only a usage counter row. See [PRIVACY-AND-SAFETY §2.2](PRIVACY-AND-SAFETY.md#22-keeping-faces-and-personal-data-out-of-ai-requests). |

**Evidence so far:** unit tests for the setup model and its grounding in the lesson data, validation of good and broken model output (24 broken cases, code fences, malformed and oversized replies), the request checks and prompt, diagram corrections, every setup rule and both filtering alternatives, the client's error mapping and re-validation, and the step 4 UI (notice before sending, unsure review, correction, check, error and offline fallbacks). `deno check` passes for the Edge Function. Step scoping (P7-23) is tested for valid and invalid step ids, other steps' apparatus, disallowed pours, malformed output, the request fields and the fallbacks. **Not yet done:** a run against a live model with real hand drawings, so recognition accuracy is unknown, including how often the model reports another step's apparatus or misses this step's; the server branch itself is covered by type checks and the shared pure functions, not by an end-to-end test.

---

## 7. Accuracy measures (summary)

| Measure | Where |
|---------|-------|
| Multi-frame confirmation per tracked item, per-class thresholds | Detection (§4.1) |
| Each item counted once across frames and pans (tracker) | Detection (§4.2) |
| Cross-model fusion instead of suppression | Detection (§1.0, §4.4) |
| "Is this a beaker or a cup?" instead of guessing | Detection (§4.4) |
| Size from the printed mat or size card | Detection (§4.5) |
| Rule-based step checking (deterministic) | Rule engine |
| Vision-AI second opinion (advisory) | AI Lab Guide (FR-23) |
| White reference card + Lab/ΔE | Color reading (§5) |
| Student confirmation for low-confidence cases | UI |
| Precision/recall and count accuracy on **unseen** images and pans, per mode | Evaluation ([TESTING §2.2](TESTING-AND-EVALUATION.md)) |
| Same table, same count: repeatability over jittered replays, slow and fast phones | Evaluation ([TESTING §2.3](TESTING-AND-EVALUATION.md)) |
| Colour cue, timed rules, stable labels, quality hints | Detection (§4.1–4.3) |
| Corrections counted per label on the phone | Detection (§4.4) |

## 8. Next steps for scanning

- **Our own classroom set**, collected by [the protocol](../ml/CLASSROOM-PHOTO-PROTOCOL.md) and scored with the same harness (`ml/eval_dump.py`, `apps/web/scripts/eval-scan.ts`). Until then, every scan figure is a dataset figure.
- **A custom v1 model** trained on those photos (P2-02 to P2-05), with the household classes COCO lacks (battery, balloon, calamansi, a clear plastic cup as its own class).
- **Static INT8 quantization** with a calibration set from the same photos (P2-06; dynamic INT8 was 75% slower).
- **480 or 640 px exports** for fast devices. The exports have a fixed input size, so this needs new ONNX files; tiles are the stop-gap.
- **What is inside a bottle** (vinegar or water?) is out of reach of a box detector: the group still says it in the checklist.
