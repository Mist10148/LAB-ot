# Computer Vision Pipeline

This document covers how LAB-ot "sees": object detection for equipment and improvised substitutes, color reading for the pH experiment, Paper Mode diagram recognition, and how we measure accuracy.

> Related: [TECH-STACK §2.5–2.6](TECH-STACK.md) · [ARCHITECTURE §4](ARCHITECTURE.md#4-detection-pipeline) · [TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md)

---

## 1. What the camera must recognize

### 1.0 Bootstrap model (v0): COCO-pretrained

The app also runs `sinag-detector-lab-320.onnx`, a 25-class YOLO11n model fine-tuned on the Figshare chemistry-apparatus dataset, alongside the v0 household model. Its labels use the `lab_` prefix to distinguish them from COCO labels. Beakers, funnels and measuring cylinders map into the existing material inventory; other apparatus appear as camera labels. A confirmed beaker suppresses an overlapping generic cup detection to avoid counting the same object twice. The household detector runs on every processed frame; the lab detector runs on every third. Lab confirmation only counts actual lab inferences, and the latest lab boxes expire after three seconds without a lab result. Both models must load, while freshness for lab classes requires a recent lab inference. A custom `VITE_DETECTOR_MODEL_URL` uses only the specified model. Both models are cached after first use, and running two models adds download, memory, and inference costs. See `ml/DATASET-STARTER.md` for training, test metrics, licensing, and the limitation that classroom performance has not been established.

Before our custom dataset is ready, the app ships a **v0 detector**: YOLO11n pretrained on COCO, exported to ONNX at 320 px with NMS built in (`ml/export_bootstrap.py`). COCO already includes many household lab substitutes:

| COCO class | Material ID (ontology) | Lab role |
|------------|------------------------|----------|
| `cup`, `wine glass` | `container_clear` | beaker |
| `bottle` | `bottle` | flask / reagent bottle |
| `bowl` | `bowl` | evaporating dish / basin |
| `vase` | `container_clear` (quality 0.5) | container |
| `spoon` | `spoon` | stirring rod / scoop |
| `fork`, `knife` | `metal_utensil` | conductor test object |
| `scissors` | `scissors` | cutting tool (S2) |
| `orange`, `apple`, `banana` | `citrus` / `fruit` | acid source / fruit cell |
| `broccoli`, `carrot` | `vegetable` | plant tissue |
| `potted plant` | `potted_plant` | plant specimen |
| `cell phone`, `clock` | `timer` | timer |
| `book` | `book` | ramp / prop |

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
     simplify=True opset=12 nms=True
```

- **Input size 320** keeps inference light on phones. If small objects (droppers, spoons) are missed, try 416.
- **Quantization:** FP16 for WebGPU, INT8 for WASM (keep both if the size budget allows; pick at runtime).
- **Model versioning:** `sinag-detector-v{N}-320.onnx` with a `labels.json` beside it. The service worker caches by file name.
- **Size budget:** ≤ 6 MB (NFR-04).

---

## 4. In-browser inference

1. The camera `<video>` provides frames. Every *N*th frame (default 3) is copied into an `ImageBitmap` and **transferred** to the detector Web Worker.
2. The worker letterboxes to 320×320, normalizes to `[0,1]`, and builds a `Float32Array` tensor (NCHW).
3. `InferenceSession.create(modelUrl, { executionProviders: ['webgpu', 'wasm'] })` loads once and is reused.
4. Output → boxes, scores, classes (NMS already applied when exported with `nms=True`).
5. Boxes are scaled back to video coordinates and posted to the main thread.

### 4.1 Multi-frame confirmation

A class becomes **confirmed** when it appears with confidence ≥ 0.5 in **≥ 3 of the last 5** processed frames. A confirmed class becomes **lost** after missing 5 frames in a row. This removes flicker in AR labels and false single-frame hits.

### 4.2 Counting

For count rules (e.g. "3 cups"), the app takes the **median count** across the window.

### 4.3 Performance tactics

- Run in a worker so the UI never freezes.
- Pause detection when the tab is hidden or the camera view is not active.
- Lower the stride on fast devices and raise it on slow ones (auto-tune from measured inference time).
- **Tap-to-scan mode** for very slow devices.

---

## 5. Color reading (pH)

### 5.1 Physical setup

- A printed **LAB-ot reference card** (A5) is placed behind the row of cups. It has a large **white patch**, a **grey patch**, an **ArUco marker** for locating it, and **slots** that show where cups A–E should stand.
- Liquids are in **clear cups** with roughly the same depth of liquid.

### 5.2 Algorithm

1. **Locate the card.** Use its ArUco marker (js-aruco2) to find the card and get its corners, or fall back to the `reference_card` detection box.
2. **Sample the white patch.** Take the median RGB over the patch → `(Rw, Gw, Bw)`.
3. **White-patch correction.** For each pixel in a cup region: `R' = R × 255/Rw`, and the same for G and B (clamped).
4. **Sample the liquid.** Take the central region of each cup slot (avoiding the rim and glare), trimmed mean of the pixels.
5. **Convert** sRGB → CIELAB.
6. **Classify.** Find the nearest reference color using **ΔE (CIEDE2000)** against the lesson's calibrated color table → label + pH range.
7. **Confidence.** If the nearest ΔE is greater than a threshold, or the white patch is over- or under-exposed, return *uncertain* and ask the student to adjust the light or angle.
8. **Guards added in the December 2026 audit.** Each channel gain is capped at 2.5, so a dim card cannot blow up noise. A card whose channels differ by more than 1.6× (strongly tinted light) or that is partly clipped returns `white_tinted` / `white_clipped` with a message telling the group what to fix. When the two nearest bands are adjacent and within 3 ΔE of each other (for example violet and purple), the reading is reported as both ("Violet / Purple") with the merged pH range. *Uncertain* readings are never logged as observations and never pass a colour check.

A single white reference in every image is a simple, widely used way to correct for lighting; per-phone calibration and ambient-light subtraction improve accuracy further, especially for small colour ranges [R88]. LAB-ot reports honest pH *ranges* rather than exact values for that reason.

### 5.3 Reference colors

The lesson file stores Lab reference values for each color band (see [modules/red-cabbage-ph.md](modules/red-cabbage-ph.md)). We **calibrate** them by photographing our own extract with known solutions under classroom light. Results are reported as **ranges** (e.g. "acidic, about pH 2–3"), never as exact pH values, because natural indicator colors vary with extract strength [R23][R24].

### 5.4 Camera settings

- Where supported, lock white balance and exposure (`applyConstraints`) after the card is found.
- Use the rear camera at 720p. Higher resolution is not needed.

---

## 6. Paper Mode (chemistry setups, future enhancement)

### 6.1 Pipeline

Paper Mode centers on chemistry setups, like the rest of LAB-ot. Students draw the apparatus setup for a lesson on a printed sheet, and the app names each piece, checks how it is arranged, and shows the result over the paper. The first lesson is separating-mixtures (decanting, filtering through cloth, evaporating in the sun).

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
- **Setup schema (planned):**
  ```json
  { "apparatus": [
      { "id": "A", "type": "container_clear", "label": "Cup A", "box": [30, 60, 40, 50] },
      { "id": "F", "type": "funnel", "box": [100, 90, 40, 35] },
      { "id": "C", "type": "cloth", "inside": "F" },
      { "id": "B", "type": "container_clear", "label": "Cup B", "box": [100, 130, 40, 50] }
    ],
    "flows": [ { "from": "A", "to": "F" }, { "from": "F", "to": "B" } ] }
  ```
  Positions are in millimetres on the straightened sheet.
- **Setup check (planned):** a few rules per lesson, run on the confirmed setup. For separating-mixtures: the cloth lines the funnel, the funnel sits above the receiving cup, every flow ends in a container, and evaporation uses the sun, not a flame.
- **Offline fallback (built):** a setup checklist made from the lesson's materials, and the guided lesson itself. Neither needs a printer, a camera or AI.
- **Circuits:** the simple-circuits lesson keeps its tap-to-build circuit board and Modified Nodal Analysis DC solver [R51] (PRD §9.7). Drawing circuit diagrams on paper is only a possible later extension (FR-65); recovering wire connections from hand drawings is the hard part [R50].

### 6.2 Built so far: printed setup sheet and page scan (P7-02, P7-03)

Behind `VITE_FEATURE_PAPER_MODE` (off by default), the separating-mixtures lesson links to `/lessons/separating-mixtures/paper`.

| Part | Implementation |
|------|----------------|
| Sheet | `features/paper/sheet.ts` is the only definition of the sheet: A4 portrait, dot grid 17 × 20 at 10 mm, and four `ARUCO_MIP_36h12` markers with IDs 0 (top left), 1 (top right), 2 (bottom right) and 3 (bottom left), each a 24 mm black square 10 mm from the page edges. The renderer and the detector both load this dictionary and these IDs, so print and scan cannot drift apart. |
| Printing | `/print?sheet=lab-setup` prints the sheet at A4 portrait, 100%, with drawing guidance in English or Filipino. `scripts/export-print.mjs` writes the English copy to `docs/print/lab-setup.svg`, using the same strings as the app. |
| Detection | Marker detection uses js-aruco2 2.0.0 (MIT), vendored as ES modules in `src/vendor/js-aruco2/` because the npm package does not build with Vite 8. Only the detector and its image routines are included. |
| Scan | Rear camera (one still frame, up to 1600 px) or a chosen photo. All four markers are required. A least-squares homography is fitted to their 16 corners (`features/paper/homography.ts`). The scan fails unless the RMS corner error is at most 6% of the marker side (minimum 1.5 px), the page outline is convex and not mirrored, and the page fills at least 8% of the photo. |
| Rectify | Bilinear warp of the page to 3 px/mm (630 × 891), cropped to the sheet, shown as a preview with retry and recapture. |
| Failure | The app names the missing corners or says the page looks bent, blurred or too far, explains how to reposition the page, and offers the setup checklist as the offline alternative. It never shows a failed scan as successful. |
| Privacy | Frames and photos are processed in memory on the device. Nothing is stored or sent, and camera tracks stop after each capture and when the view closes. |

**Evidence so far:** unit tests with synthetic photos (tilted, upside down, a covered corner, blank, mirrored, inconsistent and too-small pages) and a local check that scanned three Chromium-rendered photos of the real printable SVG (tilted, upside down, angled and far), all with a fit error under 1 px. **Not yet done:** a real phone camera, a printed sheet, real lighting and hand-drawn content. Naming the drawn apparatus (P7-04), the editable labelled setup with its setup check (P7-05) and the AR overlay (P7-07) are not built.

---

## 7. Accuracy measures (summary)

| Measure | Where |
|---------|-------|
| Multi-frame confirmation | Detection (§4.1) |
| Rule-based step checking (deterministic) | Rule engine |
| Vision-AI second opinion (advisory) | AI Lab Guide (FR-23) |
| White reference card + Lab/ΔE | Color reading (§5) |
| Student confirmation for low-confidence cases | UI |
| Precision/recall on **unseen** images | Evaluation ([TESTING](TESTING-AND-EVALUATION.md)) |
