"""Checks classroom labels before training (ml/classroom/README.md): boxes inside the image,
known classes, no tiny or empty boxes, no photo still pre-labelled or without labels; and
prints a random 20% for a second person to look at.

  python ml/classroom/check_labels.py [--root ml/datasets/classroom]
Exit code 1 when a problem is found.
"""
from __future__ import annotations

import argparse
import random
import sys
from pathlib import Path

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))

from data.common import DATASETS, classes  # noqa: E402

MIN_SIDE = 0.005  # a box side under 0.5% of the photo is a slip


def check_file(text: str, n_classes: int) -> list[str]:
    """Problems in one label file's text."""
    problems = []
    lines = text.splitlines()
    if lines and lines[0].startswith("# prelabelled"):
        problems.append("still pre-labelled (check it, then delete the first line)")
        lines = lines[1:]
    for i, line in enumerate(lines, 1):
        p = line.split()
        if not p:
            continue
        if len(p) != 5:
            problems.append(f"line {i}: needs 5 numbers")
            continue
        try:
            c = int(p[0])
            cx, cy, w, h = (float(v) for v in p[1:])
        except ValueError:
            problems.append(f"line {i}: not numbers")
            continue
        if not 0 <= c < n_classes:
            problems.append(f"line {i}: unknown class {c}")
        if w < MIN_SIDE or h < MIN_SIDE:
            problems.append(f"line {i}: box too small")
        if cx - w / 2 < -0.001 or cy - h / 2 < -0.001 or cx + w / 2 > 1.001 or cy + h / 2 > 1.001:
            problems.append(f"line {i}: box outside the photo")
    return problems


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=DATASETS / "classroom")
    args = ap.parse_args()
    n = len(classes())
    photos = sorted((args.root / "raw").rglob("*.jpg"))
    bad = 0
    for img in photos:
        lbl = (args.root / "labels" / img.relative_to(args.root / "raw")).with_suffix(".txt")
        problems = ["no label file"] if not lbl.exists() else check_file(lbl.read_text(), n)
        for p in problems:
            print(f"{img.relative_to(args.root)}: {p}")
        bad += bool(problems)
    print(f"{len(photos)} photos, {bad} with problems")
    sample = random.Random(len(photos)).sample(photos, k=max(1, len(photos) // 5)) if photos else []
    print("For a second look:", *[str(p.relative_to(args.root)) for p in sample], sep="\n  ")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
