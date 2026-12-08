"""LVIS v1 boxes of the tier-c classes on COCO train2017 images (P8-219, docs/plans/demo-lessons-polish.md §2).

Why LVIS: Open Images has no Pencil, paper clip or magnet boxes, COCO has none of the five,
and Roboflow Universe needs an account (an API key) to download any set. LVIS v1's
annotations are CC BY 4.0 (LVIS consortium) and sit on COCO train2017 images, so the same
rules as fetch_coco.py apply:
- only images whose Flickr licence allows training and shipping a model: id 4 (CC BY 2.0),
  7 (no known copyright restrictions), 8 (United States government work);
- an image with a person in COCO's exhaustive person labels or in LVIS's own `person`
  boxes is dropped whole (no face is trained on);
- only train2017 images (val2017 is the scan evaluation's Improvised set).
Each image is saved at most 640 px on its longer side.

  python ml/data/fetch_lvis.py [--per-class 500] [--holdout 8] [--skip coin] [--workers 16]
Downloads lvis_v1_train.json.zip (350 MB) once into ml/datasets/downloads/lvis/ and reads
COCO's instances_train2017.json from the annotations zip fetch_coco.py already keeps.
Writes ml/datasets/parts/lvis/{train,val}/{images,labels}/ and source.csv (one in ten to val);
--holdout N images per class (at most a quarter of the class) go to ml/datasets/scan-eval/tierc-holdout/ instead.
--skip drops every image holding one of those classes (another source already fills its
cap; dropping only the boxes would leave unboxed coins that teach "not a coin").
LVIS is federated: an image may hold a coin no one boxed. Such misses teach the model a
little "not a coin"; the per-class counts in the report are what was boxed.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from data.common import DATASETS, classes, label_map  # noqa: E402
from data.fetch_coco import ALLOWED_LICENCES, load_instances  # noqa: E402

LVIS = "https://dl.fbaipublicfiles.com/LVIS/lvis_v1_train.json.zip"
HEADERS = {"User-Agent": "lab-ot-dataset-tools/1.0"}
HOLDOUT = DATASETS / "scan-eval/tierc-holdout"
MAX_SIDE = 640
HEADER = ["file", "source", "original", "licence", "author", "url"]


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=120) as r:
        return r.read()


def load_lvis() -> dict:
    z = DATASETS / "downloads/lvis/lvis_v1_train.json.zip"
    z.parent.mkdir(parents=True, exist_ok=True)
    if not z.exists():
        print(f"downloading {LVIS}")
        z.write_bytes(get(LVIS))
    with zipfile.ZipFile(z) as f, f.open(f.namelist()[0]) as j:
        return json.load(j)


def coco_people() -> set[int]:
    data = load_instances()
    person = next(c["id"] for c in data["categories"] if c["name"] == "person")
    return {a["image_id"] for a in data["annotations"] if a["category_id"] == person}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=500, help="images per class, hold-out included")
    ap.add_argument("--holdout", type=int, default=0)
    ap.add_argument("--skip", default="", help="comma list of our classes whose images are left out whole")
    ap.add_argument("--workers", type=int, default=16)
    args = ap.parse_args()
    ours = classes()
    table = label_map()["lvis"] or {}
    people = coco_people()
    data = load_lvis()
    cat = {c["id"]: c["name"] for c in data["categories"]}
    lvis_person = {i for i, n in cat.items() if n == "person"}
    boxes: dict[int, list] = defaultdict(list)
    for a in data["annotations"]:
        if a["category_id"] in lvis_person:
            people.add(a["image_id"])
        elif cat[a["category_id"]] in table:
            boxes[a["image_id"]].append((ours.index(table[cat[a["category_id"]]]), a["bbox"]))
    images = {i["id"]: i for i in data["images"]}
    licences = {l["id"]: l["name"] for l in data.get("licenses", [])}
    del data
    taken: dict[int, int] = defaultdict(int)
    held_n: dict[int, int] = defaultdict(int)
    chosen, hold = {}, set()
    dropped = {"licence": 0, "people": 0, "not train2017": 0, "a skipped class": 0}
    skip = {ours.index(c) for c in args.skip.split(",") if c}
    for image_id, bs in sorted(boxes.items()):
        info = images[image_id]
        if "train2017" not in info["coco_url"]:
            dropped["not train2017"] += 1
            continue
        if image_id in people:
            dropped["people"] += 1
            continue
        if info["license"] not in ALLOWED_LICENCES:
            dropped["licence"] += 1
            continue
        cs = {c for c, _ in bs}
        if cs & skip:
            dropped["a skipped class"] += 1
            continue
        if not any(taken[c] < args.per_class for c in cs):
            continue
        for c in cs:
            taken[c] += 1
        chosen[image_id] = bs
    # Hold-out: up to --holdout images per class, never more than a quarter of that class's
    # images, so a thin class keeps most of its pictures for training.
    room = {c: min(args.holdout, n // 4) for c, n in taken.items()}
    for image_id, bs in sorted(chosen.items()):
        cs = {c for c, _ in bs}
        if all(held_n[c] < room[c] for c in cs):
            hold.add(image_id)
            for c in cs:
                held_n[c] += 1
    out = DATASETS / "parts/lvis"
    for d in (out / "train", out / "val", HOLDOUT):
        (d / "images").mkdir(parents=True, exist_ok=True)
        (d / "labels").mkdir(parents=True, exist_ok=True)

    def fetch(image_id: int):
        info = images[image_id]
        file = Path(info["coco_url"]).name
        split = "holdout" if image_id in hold else "val" if image_id % 10 == 0 else "train"
        base = HOLDOUT if split == "holdout" else out / split
        dst = base / "images" / f"lvis_{file}"
        if not dst.exists():
            try:
                img = Image.open(io.BytesIO(get(info["coco_url"]))).convert("RGB")
            except Exception as e:  # noqa: BLE001 - one missing image must not stop the rest
                return None, None, f"{image_id} skip: {e}"
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            img.save(dst, quality=90)
        w, h = info["width"], info["height"]
        lines = [f"{c} {(x + bw / 2) / w:.6f} {(y + bh / 2) / h:.6f} {bw / w:.6f} {bh / h:.6f}"
                 for c, (x, y, bw, bh) in chosen[image_id]]
        (base / "labels" / f"lvis_{Path(file).stem}.txt").write_text("\n".join(lines) + "\n")
        name = f"images/lvis_{file}" if split == "holdout" else f"{split}/images/lvis_{file}"
        return split, [name, "lvis", file, licences.get(info["license"], str(info["license"])), "",
                       info.get("flickr_url", "")], None

    rows, held = [HEADER], [HEADER]
    with ThreadPoolExecutor(args.workers) as pool:
        for split, row, err in pool.map(fetch, sorted(chosen)):
            if err:
                print(err)
            else:
                (held if split == "holdout" else rows).append(row)
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    if args.holdout:
        with (HOLDOUT / "source-lvis.csv").open("w", newline="", encoding="utf-8") as f:
            csv.writer(f).writerows(held)
    print(f"lvis: {len(rows) - 1} images, hold-out {len(held) - 1}; dropped " + ", ".join(f"{n} for {k}" for k, n in dropped.items()))
    print("per class (hold-out included):", {ours[c]: n for c, n in sorted(taken.items())})
    print("hold-out per class:", {ours[c]: n for c, n in sorted(held_n.items())})


if __name__ == "__main__":
    main()
