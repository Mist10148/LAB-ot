"""Splits the classroom set by day and phone (ml/classroom/README.md): every photo of one
day-and-phone group goes to the same split, so a test photo never has a near-twin in
training; a dHash check across the splits drops any that still look the same.

  python ml/classroom/split.py [--root ml/datasets/classroom] [--test 0.2] [--val 0.15]
Writes split/{train,val,test}/{images,labels} and data.yaml.
"""
from __future__ import annotations

import argparse
import random
import shutil
import sys
from collections import defaultdict
from pathlib import Path

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))

from data.build_dataset import NearIndex, dhash  # noqa: E402
from data.common import DATASETS, classes  # noqa: E402


def assign(groups: list[str], test: float, val: float, seed: int = 20261207) -> dict[str, str]:
    """Each group to a split, whole groups only, about the asked shares."""
    order = sorted(groups)
    random.Random(seed).shuffle(order)
    n = len(order)
    n_test = max(1, round(n * test)) if n >= 3 else 0
    n_val = max(1, round(n * val)) if n >= 3 else 0
    return {g: "test" if i < n_test else "val" if i < n_test + n_val else "train" for i, g in enumerate(order)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=DATASETS / "classroom")
    ap.add_argument("--test", type=float, default=0.2)
    ap.add_argument("--val", type=float, default=0.15)
    args = ap.parse_args()
    raw = args.root / "raw"
    by_group = defaultdict(list)
    for img in sorted(raw.rglob("*.jpg")):
        day, phone = img.relative_to(raw).parts[:2]
        by_group[f"{day}/{phone}"].append(img)
    where = assign(list(by_group), args.test, args.val)
    out = args.root / "split"
    if out.exists():
        shutil.rmtree(out)
    seen = NearIndex()
    dropped = 0
    for split in ("test", "val", "train"):  # test first: its photos are never dropped
        for g, s in where.items():
            if s != split:
                continue
            for img in by_group[g]:
                h = dhash(img)
                if split != "test" and seen.has(h):
                    dropped += 1
                    continue
                seen.add(h)
                for sub in ("images", "labels"):
                    (out / split / sub).mkdir(parents=True, exist_ok=True)
                name = "_".join(img.relative_to(raw).parts)
                shutil.copyfile(img, out / split / "images" / name)
                lbl = (args.root / "labels" / img.relative_to(raw)).with_suffix(".txt")
                if lbl.exists():
                    shutil.copyfile(lbl, out / split / "labels" / (Path(name).stem + ".txt"))
    names = "\n".join(f"  {i}: {n}" for i, n in enumerate(classes()))
    (args.root / "data.yaml").write_text(f"path: {out.as_posix()}\ntrain: train/images\nval: val/images\ntest: test/images\nnames:\n{names}\n")
    print(f"groups: {dict(sorted(where.items()))}; {dropped} near-duplicates dropped")


if __name__ == "__main__":
    main()
