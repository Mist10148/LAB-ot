# Starter datasets and training plan

Prepared 4 December 2026; the data for the one-model candidate was added on 7 December 2026 (see the report below). The files live in `ml/datasets/`, which is ignored by Git, so they stay on this computer and will not appear in a clone.

> **7 December 2026:** the folders listed under "What was downloaded" were cleaned up. They are no longer on this computer, except the ChemEq25 archive (`downloads/chemeq25.rar`), from which `ml/data/extract_chemeq.py` rebuilds the train and valid splits. Each part of the new training set is rebuilt by its script in `ml/data/`.

## Training data for the one-model candidate (7 December 2026, P8-140 to P8-142)

Built with `ml/data/build_dataset.py --synthetic-share 0.15 --augment 0.3`; per-image sources, licences and authors are in `ml/datasets/sinag-v1/source-map.csv` (kept on this computer). **These are training data, not test data:** the scan evaluation's sets (ChemEq25 test, COCO val2017 household, the pans) never enter training.

| Source | Licence | Kept | Dropped |
|---|---|---|---|
| ChemEq25 train and valid | CC BY 4.0 | 2,474 | **899 as near-twins of a test image** (dHash Hamming ≤ 8), plus near-duplicates within the set |
| Open Images V7 (validation + test splits) | CC BY 4.0 / images CC BY 2.0 | 2,773 | 544 for showing people |
| COCO 2017 train | CC BY 4.0 / images CC BY 2.0 or no known copyright | 2,146 | 14,754 for their licence (NC, ND, SA), 16,473 for showing people |
| Synthetic renders of the bench's items | MIT (ours) | 422 | 50 as near-duplicates; the render was stopped at 472 of 700 (see the plan) |
| Phone-like copies of 30% of the real training images (`augment.py`) | as their originals | 1,451 | – |

**ChemEq25 has near-twins across its own splits.** Its photos were taken in bursts, so 899 of its train and valid images are near-copies of test images. Today's lab model was trained on those splits, so its Full Kit test figures (TESTING §2.2) are probably optimistic. The candidate here is trained without them.

**Calamansi** is stood in for by Open Images' *Lemon*, another small citrus: a proxy until classroom photos exist.

Built from augmented, chemeq25, coco, openimages, synthetic. Dropped: 899 like a test image, 803 near-duplicate, 54 same file, 0 synthetic over the share.

| Split | augmented | chemeq25 | coco | openimages | synthetic |
|---|---|---|---|---|---|
| train | 1451 | 1828 | 1935 | 1075 | 377 |
| val | 0 | 646 | 211 | 1698 | 45 |

Boxes per class:

| Class | augmented | chemeq25 | coco | openimages | synthetic | Total | |
|---|---|---|---|---|---|---|---|
| lab_beaker | 72 | 339 | 0 | 8 | 220 | 639 |  |
| lab_buchner_funnel | 54 | 225 | 0 | 0 | 0 | 279 |  |
| lab_burette_stands | 12 | 62 | 0 | 0 | 0 | 74 | **thin** |
| lab_calorimeter | 2 | 23 | 0 | 0 | 0 | 25 | **thin** |
| lab_conical_flask | 82 | 295 | 0 | 0 | 237 | 614 |  |
| lab_funnel | 40 | 191 | 0 | 0 | 0 | 231 |  |
| lab_glass_rod | 27 | 114 | 0 | 0 | 0 | 141 | **thin** |
| lab_measuring_cylinder | 48 | 183 | 0 | 0 | 0 | 231 |  |
| lab_mechanical_balance_scale | 2 | 9 | 0 | 0 | 0 | 11 | **thin** |
| lab_nessler_reagent_bottle | 4 | 19 | 0 | 0 | 0 | 23 | **thin** |
| lab_pipette | 18 | 87 | 0 | 0 | 132 | 237 |  |
| lab_porcelain_mortar_pestle | 57 | 226 | 0 | 0 | 0 | 283 |  |
| lab_precision_weight_scale | 2 | 7 | 0 | 0 | 0 | 9 | **thin** |
| lab_reagent_bottle | 60 | 216 | 0 | 0 | 0 | 276 |  |
| lab_round_bottom_flask_borosilicate_glass_1_neck | 53 | 219 | 0 | 0 | 0 | 272 |  |
| lab_round_bottom_flask_borosilicate_glass_2_neck | 31 | 160 | 0 | 0 | 0 | 191 |  |
| lab_round_bottom_flask_borosilicate_glass_3_neck | 33 | 147 | 0 | 0 | 0 | 180 |  |
| lab_separating_funnel | 55 | 274 | 0 | 0 | 0 | 329 |  |
| lab_spirit_lamp | 4 | 19 | 0 | 0 | 0 | 23 | **thin** |
| lab_testtube_holder | 29 | 129 | 0 | 0 | 0 | 158 |  |
| lab_test_tube | 47 | 175 | 0 | 0 | 166 | 388 |  |
| lab_volumetric_flask | 41 | 192 | 0 | 0 | 0 | 233 |  |
| lab_volumetric_pipet | 16 | 91 | 0 | 0 | 0 | 107 | **thin** |
| lab_wash_bottle | 29 | 129 | 0 | 0 | 0 | 158 |  |
| lab_weighing_bottle | 4 | 19 | 0 | 0 | 0 | 23 | **thin** |
| cup | 332 | 0 | 940 | 423 | 220 | 1915 |  |
| bottle | 450 | 0 | 1224 | 595 | 270 | 2539 |  |
| wine glass | 168 | 0 | 455 | 381 | 0 | 1004 |  |
| bowl | 331 | 0 | 1001 | 265 | 0 | 1597 |  |
| spoon | 132 | 0 | 453 | 271 | 133 | 989 |  |
| fork | 98 | 0 | 387 | 202 | 0 | 687 |  |
| knife | 141 | 0 | 476 | 129 | 0 | 746 |  |
| scissors | 40 | 0 | 133 | 7 | 0 | 180 |  |
| orange | 219 | 0 | 784 | 798 | 0 | 1801 |  |
| apple | 258 | 0 | 674 | 509 | 0 | 1441 |  |
| banana | 264 | 0 | 857 | 181 | 0 | 1302 |  |
| cell phone | 91 | 0 | 223 | 350 | 0 | 664 |  |
| clock | 102 | 0 | 376 | 87 | 0 | 565 |  |
| potted plant | 244 | 0 | 500 | 461 | 0 | 1205 |  |
| broccoli | 345 | 0 | 1054 | 248 | 0 | 1647 |  |
| carrot | 280 | 0 | 964 | 302 | 0 | 1546 |  |
| jar | 0 | 0 | 0 | 0 | 171 | 171 |  |
| calamansi | 87 | 0 | 0 | 563 | 0 | 650 |  |
| bleach_bottle | 0 | 0 | 0 | 0 | 0 | 0 | **thin** |
| baking_soda | 0 | 0 | 0 | 0 | 0 | 0 | **thin** |
| reference_card | 0 | 0 | 0 | 0 | 0 | 0 | **thin** |


**Thin classes** (fewer than 150 boxes): seven of the 25 lab classes (from ChemEq25 alone), and `bleach_bottle`, `baking_soda` and `reference_card`, which have **no** open data. These need classroom photos ([protocol](CLASSROOM-PHOTO-PROTOCOL.md), [tools](classroom/README.md)): about 30 to 50 per item on 2 or 3 phones, bright and dim. Local bottles and baking soda packs are the first to collect.

## What was downloaded (4 December 2026)

- `figshare-original/` and `chemistrylabapparatus25-figshare.rar`: the original [Chemistry Lab Image Dataset v3](https://doi.org/10.6084/m9.figshare.29110433.v3), CC BY 4.0. The archive's MD5 matches the publisher's `e26e205a223eb192d03689d8b1a7c49b`. All 4,599 images have exact filename-matched labels: 3,220 train, 920 validation and 459 test. It covers 25 chemistry-equipment classes.
- `chemeq25-training/`: prepared detection copy from the Figshare archive. `ml/prepare_chemeq.py` preserves the splits and class order, converts polygon annotations to bounding boxes, and validates image/label pairing and coordinates. Its `data.yaml` has an absolute path for this computer; regenerate or update it if moved. These class IDs do not match the app's existing detector.
- `chemeq25-dedup/`: manifests for the prepared images after SHA-256 comparison across splits. The original splits contained 35 distinct image hashes shared between splits; keeping the test split and removing overlaps from validation and training leaves 3,190 training, 915 validation and 459 test images. Near-duplicates may still exist. Manifests and YAML contain local absolute paths.

For an experimental training run from the repository root on Windows (GPU recommended):

```powershell
python -m venv ml/.venv
ml/.venv/Scripts/python -m pip install -r ml/requirements.txt
ml/.venv/Scripts/yolo detect train model=yolo11n.pt data="ml/datasets/chemeq25-training/data.yaml" imgsz=320 epochs=30 batch=8 project=ml/runs name=chemeq-baseline
```

This is a starting experiment, not an app release. Training uses the training set and monitors validation; reserve the test split for a later final comparison. Run `python ml/prepare_chemeq.py ml/datasets/figshare-original/ChemistryLabApparatus-25 <new-output-directory>` to reproduce the conversion. Ultralytics may download pretrained weights; GPU setup depends on the installed PyTorch build. The detector's AGPL-3.0 license is noted in `CREDITS.md`.

### Experimental run (4 December 2026)

YOLO11n was fine-tuned for 30 epochs at 320 px, batch 16, on an RTX 4050 using PyTorch 2.11.0+cu128 and Ultralytics 8.4.226. Training used the deduplicated manifests: 3,190 train, 915 validation, and 459 test images. The best validation checkpoint and an ONNX export with NMS are in `ml/runs/chemeq-dedup/weights/best.pt` and `best.onnx`. ONNX Runtime successfully loaded the export and ran a zero-input smoke test, yielding `[1, 300, 6]` finite outputs. Browser tests also recognized a held-out beaker image; full ONNX/PyTorch model-equivalence testing has not been run. The physical-phone performance comparison is recorded in [Testing and Evaluation §2.1](../docs/TESTING-AND-EVALUATION.md#21-tecno-kj8-detector-comparison--4-december-2026).

On the 459-image test split, the checkpoint scored precision 0.970, recall 0.971, mAP@50 0.988, and mAP@50–95 0.707. These are dataset-level results, not classroom performance claims: exact cross-split duplicates were excluded but visually similar images and source-specific backgrounds can still inflate scores. Obtain an independent classroom test set and check per-class errors. The model has 25 lab-equipment classes and does not retain the old COCO detector's general household class mapping. The app runs both models; its browser test feeds a held-out beaker image through the camera and checks the inventory.
- `chemeq25-v5/` and `chemeq25-v5.zip`: [ChemEq25 v5](https://data.mendeley.com/datasets/zptphkynt6/5), by Haque, Hossain, Rahman, Mashrafi, Razzaque, and Robin, CC BY 4.0; see also [the associated paper](https://doi.org/10.1038/s41597-025-05952-3). Real laboratory-equipment images, covering 25 classes including beaker, test tube, conical flask, pipette, reagent bottle and measuring cylinder. The archive has 3,220 training, 920 validation and 459 test images and the same counts of label files, but **most image and label filenames do not match**, apparently because the archive contains shortened names. Do not train directly from this copy. Some labels are polygons instead of detection boxes.
- `chemeq25-paired/`: the exact-name matches recovered from the archive: 199 train, 36 validation and 69 test images. Two polygon annotations were converted to bounding boxes; one invalid test pair was omitted. `source-map.csv` records original names. This small subset has 25 source classes and is suitable for inspection and a pipeline experiment, not a reliable production model. The class IDs differ from `ml/data.yaml` and the current app. Its `data.yaml` uses an absolute local path and must be updated if moved. Structural checks do not establish annotation correctness.
- `coco128/`: 128 images and 128 YOLO label files from [Ultralytics COCO128](https://docs.ultralytics.com/datasets/detect/coco128/), plus the original `coco128.zip`. This tiny general-purpose sample is for checking that the training environment works. It is not a representative LAB-ot training or test set. The upstream configuration uses the same images for training and validation, so its scores are not independent.
- `openimages-starter/`: 70 images from the [Open Images validation set](https://storage.googleapis.com/openimages/web/download.html), sampled with seed 99: 35 images containing bottles and 35 containing spoons. Their extracted labels contain 72 bottle boxes and 47 spoon boxes. These are general-object examples, not classroom-specific. The images and their original metadata remain with the dataset; `image_attribution.csv` records the author, original page, license, title, and rotation for every image. All 70 entries list CC BY 2.0. Open Images annotations are CC BY 4.0.

The Open Images labels were converted to YOLO boxes using the original normalized coordinates. `data.yaml` describes two classes: 0 = bottle, 1 = spoon. These IDs are **not** the IDs in `ml/data.yaml` or COCO. Keep this set for evaluation and label review; it contains no training split. Open Images annotations may be incomplete across classes, and group-of and depiction boxes were omitted. Review the images and labels before interpreting precision or recall, including the two metadata entries with 270-degree rotation. Preserve the original validation split and do not train on these images if using them to compare models.

## What to do next

1. Review boxes in a labeling tool and compare the existing v0 model against the 70 images. COCO uses bottle = 39 and spoon = 44, while the starter labels use 0 and 1; evaluation code must explicitly map names/IDs. Check false positives, missed objects, and image orientation. This general-object check is not a classroom accuracy claim.
2. Review the prepared Figshare images and annotations before training. Keep validation and test sets held out. The dataset comes from three labs and may contain similar photographs across splits, so investigate near-duplicates before relying on benchmark scores. Other candidates are [Chemlab](https://universe.roboflow.com/boris-dzpy1/chemlab-1yg0i) and [Indoor object detection](https://universe.roboflow.com/cse498r-je3ip/indoor-object-detection-hgdil); these were not downloaded. Do not label every generic cup as `cup_clear`, or a generic bottle as `bleach_bottle`.
3. Inspect and unify class definitions and annotations. Keep all visible target objects labeled; otherwise a detector can learn that unlabeled objects are background. Prevent duplicate or near-duplicate images and video frames crossing splits. Start with only classes with enough reviewed examples, and keep the class configuration consistent throughout training, export, and the app. The planned 13-class file has classes that these downloads do not cover and is not ready for training as-is.
4. Use a GPU or Colab to fine-tune YOLO11n, starting from the existing pretrained weights. Run a short smoke test first, then experiment with longer training. The existing `ml/train.py` trains and immediately evaluates and exports; do not run it against the evaluation-only starter set. Configure a real train, validation, and test dataset first.
5. Compare the candidate and current v0 on the same held-out images, by class, including precision, recall and false positives. Check that familiar COCO abilities have not regressed: fine-tuning on a few classes can remove other classes. A public benchmark alone cannot show performance in local classrooms.
6. When possible, take a small separate set of local classroom photos on different days/devices for an honest field test, then add reviewed local training photos. Record conditions and avoid identifying students. Manually confirmed materials remain necessary, particularly for liquids and hazards.
7. The ONNX equipment model is now integrated alongside the original COCO detector, with browser camera tests. Follow up with real-camera accuracy and phone performance testing, including memory use; see the device results linked above.

The cabbage pH feature uses color calibration rather than this object-detection training data; it needs separate measured samples and phone photos. Review dataset attribution and the project's existing Ultralytics AGPL notice before distributing trained weights.
