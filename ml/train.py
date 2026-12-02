"""Fine-tune the Sinag Lab detector (v1) on our merged dataset.

Usage (GPU recommended, e.g. Google Colab T4 or a local CUDA GPU):
    ml/.venv/Scripts/python ml/train.py --epochs 100
Then export:
    ml/.venv/Scripts/python ml/train.py --export-only --weights runs/detect/train/weights/best.pt
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT_DIR = ROOT / "apps" / "web" / "public" / "models"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(HERE / "data.yaml"))
    ap.add_argument("--base", default="yolo11n.pt")
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--imgsz", type=int, default=320)
    ap.add_argument("--export-only", action="store_true")
    ap.add_argument("--weights", default=None)
    ap.add_argument("--version", type=int, default=1)
    args = ap.parse_args()

    if not args.export_only:
        model = YOLO(args.base)
        model.train(
            data=args.data,
            imgsz=args.imgsz,
            epochs=args.epochs,
            batch=32,
            patience=20,
            hsv_h=0.015,
            hsv_s=0.6,
            hsv_v=0.4,
            degrees=10,
            mosaic=1.0,
            project=str(HERE / "runs"),
        )
        model.val(data=args.data, split="test")
        weights = Path(model.trainer.best)
    else:
        weights = Path(args.weights)

    exported = YOLO(str(weights)).export(format="onnx", imgsz=args.imgsz, nms=True, simplify=True, opset=17)
    target = OUT_DIR / f"sinag-detector-v{args.version}-{args.imgsz}.onnx"
    shutil.copyfile(exported, target)
    print(f"Exported {target}")


if __name__ == "__main__":
    main()
