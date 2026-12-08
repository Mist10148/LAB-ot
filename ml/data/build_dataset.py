"""Merges the data parts into one YOLO dataset and reports it (docs/plans/detection-data.md).

  python ml/data/build_dataset.py [--synthetic-share 0.15] [--out ml/datasets/sinag-v1]

- Parts: ml/datasets/parts/<source>/{train,val}/{images,labels} with source.csv each
  (extract_chemeq.py, fetch_openimages.py, fetch_coco.py, fetch_lvis.py, synthetic, classroom).
- Duplicates: the same bytes (SHA-256) or near-same pictures (dHash, Hamming ≤ 8 of 64)
  are kept once. A near-duplicate of any *test* image (the scan evaluation's sets and the
  tier-c hold-out) is dropped from training, so no test picture leaks in.
- Synthetic images are kept to `--synthetic-share` of the training images.
- `--augment 0.3` adds one phone-like copy (augment.py) of that share of the real training
  images, after the duplicate check (a copy is meant to look like its original).
- Writes <out>/{images,labels}/{train,val}, <out>/data.yaml, <out>/source-map.csv and
  <out>/report.md (images and boxes per class and source, and the thin classes).
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import random
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from data.common import DATASETS, classes  # noqa: E402

PARTS = DATASETS / "parts"
TESTS = [DATASETS / "scan-eval/full-kit", DATASETS / "scan-eval/improvised", DATASETS / "scan-eval/tierc-holdout"]
NEAR = 8  # Hamming distance of 64-bit dHashes counted as the same picture
THIN = 150  # fewer boxes than this: a thin class


def dhash(path: Path) -> int:
    """64-bit difference hash (imagehash's dHash), as an int."""
    import imagehash
    from PIL import Image

    with Image.open(path) as im:
        return int(str(imagehash.dhash(im)), 16)


def near(a: int, b: int) -> bool:
    return (a ^ b).bit_count() <= NEAR


class NearIndex:
    """Near-duplicate lookup by 16-bit bands (pigeonhole: ≤ 8 bits apart share a band)."""

    def __init__(self) -> None:
        self.bands: list[dict[int, list[int]]] = [defaultdict(list) for _ in range(4)]

    def add(self, h: int) -> None:
        for i in range(4):
            self.bands[i][(h >> (16 * i)) & 0xFFFF].append(h)

    def has(self, h: int) -> bool:
        return any(near(h, o) for i in range(4) for o in self.bands[i].get((h >> (16 * i)) & 0xFFFF, []))


def boxes_of(label: Path) -> list[int]:
    if not label.exists():
        return []
    return [int(l.split()[0]) for l in label.read_text().splitlines() if l.strip()]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--synthetic-share", type=float, default=0.15)
    ap.add_argument("--out", type=Path, default=DATASETS / "sinag-v1")
    ap.add_argument("--seed", type=int, default=20261207)
    ap.add_argument("--augment", type=float, default=0.3, help="share of real train images given a phone-like copy")
    args = ap.parse_args()
    ours = classes()
    test_index = NearIndex()
    for d in TESTS:
        for p in d.rglob("*.jpg"):
            test_index.add(dhash(p))
    seen_sha: set[str] = set()
    index = NearIndex()
    kept: list[tuple[str, str, Path, dict]] = []  # split, source, image, source row
    dropped = Counter()
    sources = sorted(p for p in PARTS.iterdir() if p.is_dir()) if PARTS.exists() else []
    for part in sources:
        rows = {}
        src_csv = part / "source.csv"
        if src_csv.exists():
            with src_csv.open(encoding="utf-8") as f:
                rows = {r["file"]: r for r in csv.DictReader(f)}
        for split in ("val", "train"):  # val first: a duplicate keeps its val copy
            for img in sorted((part / split / "images").glob("*")):
                sha = hashlib.sha256(img.read_bytes()).hexdigest()
                if sha in seen_sha:
                    dropped["same file"] += 1
                    continue
                h = dhash(img)
                if test_index.has(h):
                    dropped["like a test image"] += 1
                    continue
                if index.has(h):
                    dropped["near-duplicate"] += 1
                    continue
                seen_sha.add(sha)
                index.add(h)
                kept.append((split, part.name, img, rows.get(f"{split}/images/{img.name}", {})))
    # Synthetic images: at most a share of the training set.
    rnd = random.Random(args.seed)
    real_train = [k for k in kept if k[0] == "train" and k[1] != "synthetic"]
    synth_train = [k for k in kept if k[0] == "train" and k[1] == "synthetic"]
    cap = int(len(real_train) * args.synthetic_share / max(1e-9, 1 - args.synthetic_share))
    rnd.shuffle(synth_train)
    dropped["synthetic over the share"] += max(0, len(synth_train) - cap)
    keep_synth = set(id(k) for k in synth_train[:cap])
    kept = [k for k in kept if not (k[0] == "train" and k[1] == "synthetic" and id(k) not in keep_synth)]
    if args.out.exists():
        shutil.rmtree(args.out)
    per = defaultdict(Counter)  # class -> source -> boxes
    images = Counter()
    rows_out = [["file", "split", "source", "original", "licence", "author", "url"]]
    for split, source, img, row in kept:
        for sub in ("images", "labels"):
            (args.out / sub / split).mkdir(parents=True, exist_ok=True)
        shutil.copyfile(img, args.out / "images" / split / img.name)
        lbl = img.parent.parent / "labels" / (img.stem + ".txt")
        if lbl.exists():
            shutil.copyfile(lbl, args.out / "labels" / split / lbl.name)
        for c in boxes_of(lbl):
            per[ours[c]][source] += 1
        images[(split, source)] += 1
        rows_out.append([f"images/{split}/{img.name}", split, source, row.get("original", ""), row.get("licence", ""),
                         row.get("author", ""), row.get("url", "")])
    # Phone-like copies of a share of the real training images.
    if args.augment > 0:
        import cv2

        from augment import augment_yolo

        real = [k for k in kept if k[0] == "train" and k[1] != "synthetic"]
        for n, (_, source, img, row) in enumerate(rnd.sample(real, int(len(real) * args.augment))):
            lbl = img.parent.parent / "labels" / (img.stem + ".txt")
            lines = lbl.read_text().splitlines() if lbl.exists() else []
            im = cv2.imread(str(img))
            if im is None:
                continue
            out, new = augment_yolo(im, lines, seed=args.seed + n)
            name = f"aug_{img.stem}.jpg"
            cv2.imwrite(str(args.out / "images" / "train" / name), out, [cv2.IMWRITE_JPEG_QUALITY, 92])
            label_text = "\n".join(new) + ("\n" if new else "")
            (args.out / "labels" / "train" / f"aug_{img.stem}.txt").write_text(label_text)
            images[("train", "augmented")] += 1
            for c in new:
                per[ours[int(c.split()[0])]]["augmented"] += 1
            rows_out.append([f"images/train/{name}", "train", f"augmented ({source})", row.get("original", ""),
                             row.get("licence", ""), row.get("author", ""), row.get("url", "")])
    with (args.out / "source-map.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows_out)
    names = "\n".join(f"  {i}: {n}" for i, n in enumerate(ours))
    (args.out / "data.yaml").write_text(
        f"# Written by ml/data/build_dataset.py from ml/classes.yaml. Do not edit.\n"
        f"path: {args.out.as_posix()}\ntrain: images/train\nval: images/val\nnames:\n{names}\n", encoding="utf-8")
    srcs = sorted({s for _, s in images})
    lines = ["# Training data report", "", f"Built from {', '.join(srcs)}. Dropped: "
             + ", ".join(f"{n} {k}" for k, n in dropped.items()) + ".", "",
             "| Split | " + " | ".join(srcs) + " |", "|---|" + "---|" * len(srcs)]
    for split in ("train", "val"):
        lines.append(f"| {split} | " + " | ".join(str(images[(split, s)]) for s in srcs) + " |")
    lines += ["", "Boxes per class:", "", "| Class | " + " | ".join(srcs) + " | Total | |", "|---|" + "---|" * (len(srcs) + 2)]
    for c in ours:
        total = sum(per[c].values())
        lines.append(f"| {c} | " + " | ".join(str(per[c][s]) for s in srcs) + f" | {total} | {'**thin**' if total < THIN else ''} |")
    (args.out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:8]))
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
