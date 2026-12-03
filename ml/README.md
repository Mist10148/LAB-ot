# Sinag Lab — ML tooling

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

## v1 custom model

1. Merge Roboflow datasets and our own photos into `ml/datasets/sinag-v1` (YOLO format), using the classes in `data.yaml`.
2. Train with `python ml/train.py --epochs 100` (use a GPU or Colab).
3. Update `lessons/materials.json` `detectClasses` with the new class names.

Datasets, runs, and weights are git-ignored. Record each dataset's license in [CREDITS.md](../CREDITS.md).

**License:** Ultralytics YOLO is AGPL-3.0.
