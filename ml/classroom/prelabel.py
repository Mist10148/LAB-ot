"""Pre-labels classroom photos with the two current detectors, in our class names, so
people only fix boxes (ml/classroom/README.md). Runs on this computer; sends nothing.

  python ml/classroom/prelabel.py [--root ml/datasets/classroom] [--min 0.35]
Writes labels/<path>.txt with a first line '# prelabelled' (delete it once checked); never
overwrites a label file without that line.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))

from data.common import DATASETS, classes, yolo_line  # noqa: E402
from eval_dump import load, run  # noqa: E402

COCO_TO_OURS = {"cup", "bottle", "wine glass", "bowl", "spoon", "fork", "knife", "scissors", "orange", "apple",
                "banana", "cell phone", "clock", "potted plant", "broccoli", "carrot"}


def prelabel(img: Image.Image, coco, lab, ours: list[str], min_score: float) -> list[str]:
    """Both models' boxes over `min_score` as YOLO lines in our classes; overlaps keep the best."""
    w, h = img.size
    boxes = []
    for b in run(*lab, img, min_score) + run(*coco, img, min_score):
        label = b[5]
        if label.startswith("lab_") and label in ours:
            boxes.append((ours.index(label), b[:4], b[4]))
        elif label in COCO_TO_OURS:
            boxes.append((ours.index(label), b[:4], b[4]))
    kept: list = []
    for c, box, s in sorted(boxes, key=lambda x: -x[2]):
        if all(iou(box, k[1]) < 0.6 for k in kept):
            kept.append((c, box, s))
    return [yolo_line(c, tuple(box), w, h) for c, box, _ in kept]


def iou(a, b) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=DATASETS / "classroom")
    ap.add_argument("--min", type=float, default=0.35)
    args = ap.parse_args()
    coco, lab = load("sinag-detector-v0-coco-320"), load("sinag-detector-lab-320")
    ours = classes()
    n = 0
    for img_path in sorted((args.root / "raw").rglob("*.jpg")):
        rel = img_path.relative_to(args.root / "raw")
        out = (args.root / "labels" / rel).with_suffix(".txt")
        if out.exists() and not out.read_text().startswith("# prelabelled"):
            continue  # a person has checked it
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = prelabel(Image.open(img_path).convert("RGB"), coco, lab, ours, args.min)
        out.write_text("# prelabelled\n" + "\n".join(lines) + ("\n" if lines else ""))
        n += 1
    print(f"prelabelled {n} photos")


if __name__ == "__main__":
    main()
