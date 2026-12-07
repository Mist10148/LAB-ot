"""Synthetic pictures (apps/web/scripts/synth-render.ts) as a data part: PNG + boxes ->
JPEG + YOLO labels in our classes (label_map.yaml `synthetic`). One in ten goes to val.
Own renders of the app's own models: MIT, like the code (CREDITS.md).

  python ml/data/import_synthetic.py [--raw ml/datasets/synthetic-raw]
Writes ml/datasets/parts/synthetic/{train,val}/{images,labels}/ and source.csv.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from data.common import DATASETS, classes, map_label, yolo_line  # noqa: E402


def convert(meta: dict, ours: list[str]) -> list[str]:
    lines = []
    for b in meta["boxes"]:
        target = map_label("synthetic", b["item"])
        if target:
            lines.append(yolo_line(ours.index(target), (b["x1"], b["y1"], b["x2"], b["y2"]), meta["width"], meta["height"]))
    return lines


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", type=Path, default=DATASETS / "synthetic-raw")
    args = ap.parse_args()
    ours = classes()
    out = DATASETS / "parts/synthetic"
    rows = [["file", "source", "original", "licence", "author", "url"]]
    for j in sorted(args.raw.glob("*.json")):
        png = j.with_suffix(".png")
        if not png.exists():
            continue
        split = "val" if int(j.stem) % 10 == 0 else "train"
        for sub in ("images", "labels"):
            (out / split / sub).mkdir(parents=True, exist_ok=True)
        name = f"synth_{j.stem}"
        Image.open(png).convert("RGB").save(out / split / "images" / f"{name}.jpg", quality=92)
        lines = convert(json.loads(j.read_text()), ours)
        (out / split / "labels" / f"{name}.txt").write_text("\n".join(lines) + ("\n" if lines else ""))
        rows.append([f"{split}/images/{name}.jpg", "synthetic", j.stem, "MIT", "LAB-ot bench renders", ""])
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    print(f"synthetic: {len(rows) - 1} pictures")


if __name__ == "__main__":
    main()
