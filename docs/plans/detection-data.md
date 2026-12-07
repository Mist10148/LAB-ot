# Plan: more training data, and one fine-tuned detector to compare

**Status:** done (7 December 2026); recommendation: keep today's two models and collect more data first · **Branch:** main · **Tasks:** P8-139 to P8-148

> Related: [detection accuracy plan](detection-accuracy.md) · [DATASET-STARTER](../../ml/DATASET-STARTER.md) · [classroom photo protocol](../../ml/CLASSROOM-PHOTO-PROTOCOL.md) · [COMPUTER-VISION §1–3](../COMPUTER-VISION.md) · [TESTING §2.4](../TESTING-AND-EVALUATION.md) · [CREDITS](../../CREDITS.md)

## Why

Most of the household items the scan misses get **no box at all** from today's model: 814 of 928 misses on the COCO household stills ([TESTING §2.3](../TESTING-AND-EVALUATION.md)). No counting rule fixes that, so the detector needs more and better data. Today the app runs two models:
- a COCO-pretrained YOLO11n for household items, with 80 classes, most of them unused;
- a YOLO11n fine-tuned on ChemEq25 for 25 kinds of lab equipment.

This plan gathers open data and our own synthetic images, builds the tools for our classroom photos, and fine-tunes **one** YOLO11n for all our classes.

**The app's default model does not change here.** The new model is only compared with today's two models, on the same test sets. Switching comes after the classroom test.

## Rules for data

- **Licences.** Only data whose licence allows training *and* shipping the trained model: CC BY, CC0, Apache-style.
  - Every source, licence and author goes into `CREDITS.md` and into `ml/datasets/source-map.csv`, one row per image.
  - **COCO** images keep their own Flickr licences, some non-commercial. Only images whose licence id is 4 (CC BY 2.0), 7 (no known copyright) or 8 (US government work) are used; NC, ND and SA images are dropped and counted.
  - **Open Images** annotations are CC BY 4.0 and its images are listed as CC BY 2.0.
  - **Objects365** has no clear licence and is not used.
- **Approvals.** The team approved (7 December 2026): ChemEq25 in full (already on disk), an Open Images V7 subset, Roboflow CC BY lab sets (each page re-checked) and a COCO 2017 train subset. Each download is named with its size before it runs.
- **Storage.** Datasets stay in `ml/datasets/` (ignored by Git) and are never committed. Both of this machine's drives have under 10 GB free, so the subsets are capped per class and the large box files are avoided (Open Images: its validation and test files, not the 2.3 GB train file).
- **No faces.** No face detector is run: images whose own labels include people (`person`, `Human face`, `Man`, `Woman`, `Boy`, `Girl`) are dropped.
- **Tests stay apart.**
  - Splits are by source, and for our own photos by day and phone.
  - A SHA-256 and perceptual-hash (dHash, Hamming ≤ 8 of 64) check finds near-duplicates across splits and drops them from training.
  - Today's evaluation sets (ChemEq25 test, COCO val2017 household, the pans) are **never** used for training.

## 1. One class list (P8-139)

`ml/classes.yaml` is the single list, and `ml/data.yaml` is written from it.
- **Lab equipment:** ChemEq25's 25 classes, named as the app's lab model names them (`lab_beaker`…).
- **Household items from COCO:** cup, bottle, wine glass, bowl, spoon, fork, knife, scissors, orange, apple, banana, vase, cell phone, clock, potted plant, broccoli, carrot.
- **New classes:**
  - `calamansi`, `jar`, `bleach_bottle`, `baking_soda`, `reference_card`;
  - each with no or little data today: the data report shows it.
- **Mapping.**
  - Every dataset label maps to one class or is dropped (`ml/label_map.yaml`).
  - Every class maps to a material in `lessons/materials.json` `detectClasses`, or is a hazard.
  - A unit test checks both directions.

## 2. Public data (P8-140)

Scripts in `ml/data/`, each tested on a tiny sample:

| Script | What |
|---|---|
| `extract_chemeq.py` | ChemEq25 train and valid splits from the archive on disk (polygons → boxes); the test split stays out |
| `fetch_openimages.py` | Our classes from Open Images V7's validation and test box files: Bottle, Mug, Coffee cup, Beaker, Measuring cup, Bowl, Spoon, Jug, Wine glass, Lemon, Orange, Scissors, Tin can; capped per class |
| `fetch_coco.py` | COCO 2017 train images holding our classes, with a licence id of 4, 7 or 8 and no person, capped per class |
| `fetch_roboflow.py` | Roboflow Universe CC BY lab sets, if they can be fetched without an account; otherwise left for people, with the steps written down |
| `dedup.py` | SHA-256 and dHash across every split and source; a leakage report |
| `data_report.py` | Images and boxes per class and source; thin classes |

## 3. Synthetic images (P8-141)

- **Renderer.** A development-only page renders the bench's own 3D items with the bench's real code (`/dev/synth`): cup, beaker, flask, bottle, jar, spoon, test tube and dropper. Each image has a seeded random:
  - table colour or texture and background;
  - light direction and strength, and camera angle and distance;
  - liquid colour and level;
  - one to six items, with partial occlusion.
- **Exact boxes.** Every item's outline points are projected through the camera, giving its box.
- **Saving.** A Playwright script (`apps/web/scripts/synth-render.ts`) saves each PNG and its YOLO labels to `ml/datasets/synthetic/`.
- **Weighting.** Look-alike pairs (cup with beaker, bottle with flask) and scenes with several items are weighted up.
- **Share.** Synthetic images are kept to a measured share of the training set: 0%, 15% and 30% are compared.

## 4. Augmentation (P8-142)

- **`ml/augment.py`** applies phone-like conditions:
  - motion blur, low light, glare (a bright ellipse), ISO noise and JPEG compression;
  - items cut by the frame's edge (a crop) and partly hidden items (coarse dropout).
- **Tools.** It uses Albumentations 2.0.8 (MIT; the newer AlbumentationsX is AGPL) with boxes kept in step.
- **Tests.** Unit tests check that boxes stay inside the image and follow a crop.

## 5. Classroom set tooling (P8-143)

People take the photos, following [the protocol](../../ml/CLASSROOM-PHOTO-PROTOCOL.md). The tools:
- **`ml/classroom/README.md`:** the folder layout (`raw/<day>/<phone>/`), the labelling guide (what each class is, how tight a box is, what to do with a half-hidden item) and the privacy rules (no faces; delete any photo with a person).
- **`ml/classroom/prelabel.py`:** both current models label each photo in our class names, so people only fix boxes.
- **`ml/classroom/check_labels.py`:** finds boxes outside the image, unknown classes, empty or tiny boxes and missing label files.
- **`ml/classroom/split.py`:** whole days and phones go to train, validation or test, with the near-duplicate check.
- **Scoring.** `eval_dump.py` reads the set as it reads the others. It becomes the main score as soon as it exists.

## 6. Fine-tune and compare (P8-144 to P8-146)

- **Training.** `ml/train.py` fine-tunes **one** YOLO11n from the pretrained `yolo11n.pt`, never from scratch, on lab + household + synthetic (+ classroom when it exists).
- **Export.** It exports ONNX at 320 px, tries 416 and 480 for High devices, and writes the labels file.
- **`ml/compare.py`** compares it with today's two-model setup on the **same** test sets:
  - per class and per mode: precision, recall and mAP;
  - size and speed (onnxruntime on this laptop's CPU, single thread, as a proxy for a phone);
  - count accuracy through `eval-scan.ts`.
- **Recommendation.** Switch, keep, or collect more data first.

### Result (7 December 2026)

- **Candidate v1:** 10 epochs on this laptop's CPU (the venv's torch has no CUDA). Validation: mAP50 72.6%, mAP50-95 49.5%, still rising at the last epoch.
- **Against today's two models**, on the same sets ([TESTING §2.4](../TESTING-AND-EVALUATION.md)):
  - Full Kit stills count exactly right in 74.7% of pictures (today 96.7%);
  - Full Kit pans 16.7% (today 66.7%);
  - Improvised is weak for both.
- **Size and speed:** v1 is 10.6 MB against 21.2 MB, and 19 ms a frame against 25 ms on average (one CPU thread).
- **Verdict: keep, collect more.** The default models are unchanged.
- **Not done:**
  - the synthetic-share sweep (0 / 15 / 30%);
  - a 480 px export (416 px timed: 33 ms);
  - a GPU run of 100 or more epochs;
  - the Roboflow sets, which need an account and API key (none was fetched).

## Tests

- **Python:** stdlib `unittest` in `ml/tests/`, with tiny fixtures of our own (synthetic images only); no new test dependency.
- **TypeScript:** the synthetic renderer's projection and box maths.
- **Command:** `python -m unittest discover -s ml/tests`.

## What still needs people

- **Classroom photos:** about 30 to 50 per item on 2 or 3 phones, in bright and dim rooms, with no faces. Then they are labelled and checked (a second person checks 20%).
- **A GPU training run** (100+ epochs) once classroom photos exist; then rerun `compare.py`.
- **A real low-end phone** to measure the new model's speed.
- **The Filipino review** of the machine-drafted strings.

## Tasks

| ID | Task |
|---|---|
| P8-139 | This plan; one class list and label map, with a mapping test |
| P8-140 | Public data scripts (ChemEq25, Open Images, COCO, Roboflow), dedup and the data report |
| P8-141 | Synthetic renderer and exact boxes |
| P8-142 | Phone-like augmentation |
| P8-143 | Classroom tooling: layout, labelling guide, pre-label, checker, split |
| P8-144 | `train.py`: one YOLO11n from pretrained weights, labels file, 320/416/480 exports |
| P8-145 | `compare.py` and the comparison on the same test sets |
| P8-146 | Training run, comparison table and recommendation |
| P8-147 | Docs: DATASET-STARTER data report, CREDITS, TESTING §2.4, ml/README, COMPUTER-VISION |
| P8-148 | Still for people: classroom photos, a GPU run, the real low-end phone |

## Sources

- Ultralytics YOLO11 and its licence (AGPL-3.0, which also covers trained weights by Ultralytics' reading): https://www.ultralytics.com/license
- Open Images V7: annotations CC BY 4.0, images listed as CC BY 2.0: https://storage.googleapis.com/openimages/web/factsfigures_v7.html
- COCO 2017: annotations CC BY 4.0; images keep their Flickr licences: https://cocodataset.org/#termsofuse
- ChemEq25 / Chemistry Lab Image Dataset, CC BY 4.0: doi:10.6084/m9.figshare.29110433
- Tobin et al. *Domain randomization for transferring deep neural networks from simulation to the real world*, 2017. arXiv:1703.06907
- Tremblay et al. *Training deep networks with synthetic data: bridging the reality gap by domain randomization*, 2018. arXiv:1804.06516
- Albumentations 2.0.8 (MIT): https://albumentations.ai/docs/license/
- imagehash (BSD-2); idealo imagededup's default Hamming threshold of 10 of 64: https://idealo.github.io/imagededup/methods/hashing/
