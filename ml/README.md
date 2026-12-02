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
- Size is about 10.6 MB (FP32). This is above the 6 MB budget, and quantization is tracked as a follow-up.

## v1 custom model

1. Merge Roboflow datasets and our own photos into `ml/datasets/sinag-v1` (YOLO format), using the classes in `data.yaml`.
2. Train with `python ml/train.py --epochs 100` (use a GPU or Colab).
3. Update `lessons/materials.json` `detectClasses` with the new class names.

Datasets, runs, and weights are git-ignored. Record each dataset's license in [CREDITS.md](../CREDITS.md).

**License:** Ultralytics YOLO is AGPL-3.0.
