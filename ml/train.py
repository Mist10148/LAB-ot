"""Fine-tune one YOLO11n for all our classes (docs/plans/detection-data.md §6).

Always from pretrained weights (yolo11n.pt), never from scratch, on the merged dataset
(ml/data/build_dataset.py: lab + household + synthetic + classroom when it exists).
Exports ONNX (NMS inside, opset 17, as the app's models) at 320 px and, with
--export-sizes, larger sizes for fast phones, each with its labels file.

The app's default model does not change here: exports go to ml/runs/<name>/, never to
apps/web/public/models, unless --publish is given by hand after the classroom test.

  ml/.venv/Scripts/python ml/train.py --epochs 40 --name v1
  ml/.venv/Scripts/python ml/train.py --export-only --weights ml/runs/v1/weights/best.pt --export-sizes 320,416,480
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

from data.common import classes  # noqa: E402

MODELS = ROOT / "apps" / "web" / "public" / "models"
RUNS = HERE / "runs"


def export(weights: Path, sizes: list[int], name: str, version: int, publish: bool) -> list[Path]:
    from ultralytics import YOLO

    out = []
    for size in sizes:
        onnx = Path(YOLO(str(weights)).export(format="onnx", imgsz=size, nms=True, simplify=True, opset=17))
        target = RUNS / name / f"sinag-detector-v{version}-{size}.onnx"
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(onnx, target)
        meta = {
            "name": f"sinag-detector-v{version}",
            "version": version,
            "source": "YOLO11n fine-tuned from yolo11n.pt on ml/datasets/sinag-v1 (docs/plans/detection-data.md)",
            "license": "AGPL-3.0 (Ultralytics); data credited in CREDITS.md",
            "imgsz": size,
            "output": "nms",
            "labels": classes(),
        }
        target.with_suffix(".labels.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        out.append(target)
        if publish:
            shutil.copyfile(target, MODELS / target.name)
            shutil.copyfile(target.with_suffix(".labels.json"), MODELS / target.with_suffix(".labels.json").name)
        print(f"exported {target}")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(HERE / "datasets" / "sinag-v1" / "data.yaml"))
    ap.add_argument("--base", default=str(HERE / "weights" / "yolo11n.pt"))
    ap.add_argument("--epochs", type=int, default=40)
    ap.add_argument("--imgsz", type=int, default=320)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--name", default="v1")
    ap.add_argument("--version", type=int, default=1)
    ap.add_argument("--export-only", action="store_true")
    ap.add_argument("--weights", default=None)
    ap.add_argument("--export-sizes", default="320")
    ap.add_argument("--publish", action="store_true", help="copy into the app's models (only after the classroom test)")
    args = ap.parse_args()
    if not args.base.endswith(".pt"):
        sys.exit("Fine-tune from pretrained weights (a .pt file), never from a model .yaml (from scratch).")

    from ultralytics import YOLO

    if args.export_only:
        weights = Path(args.weights)
    else:
        model = YOLO(args.base)
        model.train(
            data=args.data,
            imgsz=args.imgsz,
            epochs=args.epochs,
            batch=args.batch,
            patience=15,
            # Phone-like colour and brightness; augment.py adds blur, glare, noise and crops.
            hsv_h=0.015,
            hsv_s=0.6,
            hsv_v=0.4,
            degrees=10,
            fliplr=0.5,
            mosaic=1.0,
            close_mosaic=5,
            workers=4,
            project=str(RUNS),
            name=args.name,
            exist_ok=True,
        )
        weights = Path(model.trainer.best)
    export(weights, [int(s) for s in args.export_sizes.split(",")], args.name, args.version, args.publish)


if __name__ == "__main__":
    main()
