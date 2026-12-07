# LAB-ot: ML tooling

Scripts for the in-browser object detector. See [docs/COMPUTER-VISION.md](../docs/COMPUTER-VISION.md).

## Setup

```bash
python -m venv ml/.venv
ml/.venv/Scripts/pip install -r ml/requirements.txt   # Windows
# ml/.venv/bin/pip install -r ml/requirements.txt      # macOS/Linux
```

## v0 bootstrap model (COCO)

```bash
ml/.venv/Scripts/python ml/export_bootstrap.py   # -> apps/web/public/models/sinag-detector-v0-coco-320.onnx
ml/.venv/Scripts/python ml/verify_onnx.py        # prints detections for a sample image
```

- YOLO11n pretrained on COCO, 320 px input, NMS embedded. Output is `[1, 300, 6]`: `x1, y1, x2, y2, score, class`.
- Size is about 10.6 MB (FP32). This is above the 6 MB budget; see the quantization trial below for why it stays FP32 for now.

## INT8 quantization trial (P2-06, 3 Dec 2026)

We tried `onnxruntime.quantization.quantize_dynamic` (uint8 weights) on the v0 model,
with onnxruntime 1.32 and the two Ultralytics sample images expanded to 48 variants
(mirror, 4 brightness levels, 3 crops).

| | FP32 (shipped) | INT8 dynamic |
|---|---|---|
| Size | 10.65 MB | 2.97 MB |
| Agreement with FP32 (same class, IoU ≥ 0.5, score ≥ 0.35) | — | 95.1% of 143 boxes |
| Mean score difference | — | 0.029 |
| CPU latency, 1 thread, 320×320 | 28.2 ms | 49.5 ms |

**Decision: keep FP32.** Dynamic quantization turns every convolution into
`ConvInteger` + `DynamicQuantizeLinear`, which is about 75% slower per frame. That is
the opposite of what low-end phones need, and the agreement only just clears our 95%
bar on generic COCO images. Static (QDQ) quantization is the right next step, but it
needs a calibration set of real classroom photos, so it waits for the v1 dataset (P2-02).
The model is cached once by the service worker, so its size costs one download.

## v1 custom model (one detector for all our classes)

The plan, the data rules and the results are in [docs/plans/detection-data.md](../docs/plans/detection-data.md). **The app's default models do not change**: a candidate is only compared with them.

1. **Data parts** (each writes `ml/datasets/parts/<source>/` and a `source.csv`):
   ```
   python ml/data/extract_chemeq.py          # ChemEq25 train + valid (test stays out)
   python ml/data/fetch_openimages.py        # Open Images V7 subset, no people
   python ml/data/fetch_coco.py              # COCO train subset, CC BY / no known copyright only
   npx vite --port 5191                      # in apps/web, then:
   node --experimental-strip-types apps/web/scripts/synth-render.ts --count=700
   python ml/data/import_synthetic.py        # synthetic renders of the bench's items
   ```
2. **Build** one dataset: `python ml/data/build_dataset.py --synthetic-share 0.15 --augment 0.3`. It drops duplicates and near-twins of every test image, adds phone-like copies (`augment.py`) and writes `report.md`.
3. **Train** from pretrained weights only: `python ml/train.py --epochs 10 --name v1`. Exports go to `ml/runs/<name>/`, with their labels file.
4. **Compare** with today's two models on the same sets: `python ml/compare.py --model ml/runs/v1/sinag-detector-v1-320.onnx`.
5. **Classroom photos:** see [classroom/README.md](classroom/README.md). Once they exist they are the main score.
6. **Tests:** `python -m unittest discover -s ml/tests`.

The class list is `classes.yaml`; `label_map.yaml` maps each dataset's labels onto it. Datasets, runs and weights are git-ignored. Record each dataset's licence in [CREDITS.md](../CREDITS.md).

**Licence:** Ultralytics YOLO is AGPL-3.0, which by Ultralytics' reading also covers weights trained with it.
