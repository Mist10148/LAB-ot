"""COCO 2017 train images of our household classes (docs/plans/detection-data.md §2).

COCO's annotations are CC BY 4.0; each image keeps its own Flickr licence. Only images whose
licence allows training and shipping a model are used: id 4 (CC BY 2.0), 7 (no known
copyright restrictions) and 8 (United States government work). NC, ND and SA images are
dropped and counted. Images with a person are dropped (no face is trained on). The val2017
images are the scan evaluation's Improvised set and are never used here.

  python ml/data/fetch_coco.py [--per-class 250] [--workers 16]
Downloads annotations_trainval2017.zip (about 241 MB) once, reads instances_train2017.json
from it without unpacking it, then fetches the chosen images, at most 640 px on a side.
Writes ml/datasets/parts/coco/{train,val}/{images,labels}/ and source.csv (one in ten to val).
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

ANNOTATIONS = "http://images.cocodataset.org/annotations/annotations_trainval2017.zip"
IMAGE_URL = "http://images.cocodataset.org/train2017/{file}"
HEADERS = {"User-Agent": "lab-ot-dataset-tools/1.0"}
ALLOWED_LICENCES = {4, 7, 8}
MAX_SIDE = 640


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=120) as r:
        return r.read()


def load_instances() -> dict:
    z = DATASETS / "downloads/coco/annotations_trainval2017.zip"
    z.parent.mkdir(parents=True, exist_ok=True)
    if not z.exists():
        print(f"downloading {ANNOTATIONS}")
        z.write_bytes(get(ANNOTATIONS))
    with zipfile.ZipFile(z) as f, f.open("annotations/instances_train2017.json") as j:
        return json.load(j)


def choose(data: dict, per_class: int):
    """Images with our classes, an allowed licence and no person, capped per class."""
    ours = classes()
    table = label_map()["coco"]
    cat = {c["id"]: c["name"] for c in data["categories"]}
    person = next(i for i, n in cat.items() if n == "person")
    boxes: dict[int, list] = defaultdict(list)
    people: set[int] = set()
    for a in data["annotations"]:
        if a["category_id"] == person:
            people.add(a["image_id"])
        elif cat[a["category_id"]] in table and not a.get("iscrowd"):
            boxes[a["image_id"]].append((ours.index(table[cat[a["category_id"]]]), a["bbox"]))
    images = {i["id"]: i for i in data["images"]}
    licences = {l["id"]: l["name"] for l in data["licenses"]}
    taken: dict[int, int] = defaultdict(int)
    chosen, dropped = {}, {"licence": 0, "people": 0}
    for image_id, bs in sorted(boxes.items()):
        if image_id in people:
            dropped["people"] += 1
            continue
        if images[image_id]["license"] not in ALLOWED_LICENCES:
            dropped["licence"] += 1
            continue
        if not any(taken[c] < per_class for c, _ in bs):
            continue
        for c in {c for c, _ in bs}:
            taken[c] += 1
        chosen[image_id] = bs
    return chosen, images, licences, taken, dropped


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=250)
    ap.add_argument("--workers", type=int, default=16)
    args = ap.parse_args()
    data = load_instances()
    chosen, images, licences, taken, dropped = choose(data, args.per_class)
    del data
    ours = classes()
    out = DATASETS / "parts/coco"
    for split in ("train", "val"):
        (out / split / "images").mkdir(parents=True, exist_ok=True)
        (out / split / "labels").mkdir(parents=True, exist_ok=True)

    def fetch(image_id: int):
        info = images[image_id]
        split = "val" if image_id % 10 == 0 else "train"
        dst = out / split / "images" / f"coco_{info['file_name']}"
        if not dst.exists():
            try:
                img = Image.open(io.BytesIO(get(IMAGE_URL.format(file=info["file_name"])))).convert("RGB")
            except Exception as e:  # noqa: BLE001 - one missing image must not stop the rest
                return None, f"{image_id} skip: {e}"
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            img.save(dst, quality=90)
        w, h = info["width"], info["height"]
        lines = [f"{c} {(x + bw / 2) / w:.6f} {(y + bh / 2) / h:.6f} {bw / w:.6f} {bh / h:.6f}"
                 for c, (x, y, bw, bh) in chosen[image_id]]
        (out / split / "labels" / f"coco_{Path(info['file_name']).stem}.txt").write_text("\n".join(lines) + "\n")
        return [f"{split}/images/coco_{info['file_name']}", "coco", info["file_name"],
                licences.get(info["license"], str(info["license"])), "", info.get("flickr_url", "")], None

    rows = [["file", "source", "original", "licence", "author", "url"]]
    with ThreadPoolExecutor(args.workers) as pool:
        for row, err in pool.map(fetch, sorted(chosen)):
            if err:
                print(err)
            else:
                rows.append(row)
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    print(f"coco: {len(rows) - 1} images; dropped {dropped['licence']} for their licence, {dropped['people']} for people")
    print("per class:", {ours[c]: n for c, n in sorted(taken.items())})


if __name__ == "__main__":
    main()
