"""Export the COCO-pretrained YOLO11n as Sinag Lab's v0 bootstrap detector.

Usage (from the repo root):
    ml/.venv/Scripts/python ml/export_bootstrap.py

Outputs:
    apps/web/public/models/sinag-detector-v0-coco-320.onnx   ([1, 300, 6] = x1,y1,x2,y2,score,class)
    apps/web/public/models/sinag-detector-v0-coco-320.labels.json

The v0 model knows the 80 COCO classes (cup, bottle, bowl, spoon, ...). The app maps
those class names to Sinag material IDs through lessons/materials.json.
License note: Ultralytics weights are AGPL-3.0 (see CREDITS.md).
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

from ultralytics import YOLO

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "apps" / "web" / "public" / "models"
WORK_DIR = Path(__file__).resolve().parent / "weights"
IMGSZ = 320
NAME = f"sinag-detector-v0-coco-{IMGSZ}"


def main() -> None:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    model = YOLO(str(WORK_DIR / "yolo11n.pt"))  # downloads the pretrained weights on first run
    exported = model.export(
        format="onnx",
        imgsz=IMGSZ,
        nms=True,  # embed NMS -> output [1, 300, 6]
        simplify=True,
        opset=17,
        dynamic=False,
        batch=1,
    )
    target = OUT_DIR / f"{NAME}.onnx"
    shutil.copyfile(exported, target)

    labels = [model.names[i] for i in sorted(model.names)]
    meta = {
        "name": NAME,
        "version": 0,
        "source": "Ultralytics YOLO11n pretrained on COCO",
        "license": "AGPL-3.0",
        "imgsz": IMGSZ,
        "output": "nms",  # [1, 300, 6] -> x1, y1, x2, y2, score, class
        "labels": labels,
    }
    (OUT_DIR / f"{NAME}.labels.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Wrote {target} ({target.stat().st_size / 1e6:.1f} MB) with {len(labels)} labels")


if __name__ == "__main__":
    main()
