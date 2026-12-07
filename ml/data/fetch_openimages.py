"""Open Images V7 images of our household and lab classes (docs/plans/detection-data.md §2).

Annotations are CC BY 4.0 (Google LLC); the images are listed as CC BY 2.0, and each
image's author and licence go into source.csv (credited in CREDITS.md). Uses the
validation and test box files (about 100 MB), not the 2.3 GB train file: this machine's
disks are nearly full. Images whose own labels include a person are dropped (no face is
trained on). Each image is saved at most 640 px on its longer side.

  python ml/data/fetch_openimages.py [--per-class 250] [--workers 16]
Writes ml/datasets/parts/openimages/{train,val}/{images,labels}/ and source.csv.
Test-subset images go to val; validation-subset images to train.
"""
from __future__ import annotations

import argparse
import csv
import io
import sys
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from data.common import DATASETS, classes, label_map  # noqa: E402

BASE = "https://storage.googleapis.com/openimages"
FILES = {
    "classes": f"{BASE}/v7/oidv7-class-descriptions-boxable.csv",
    "validation-boxes": f"{BASE}/v5/validation-annotations-bbox.csv",
    "test-boxes": f"{BASE}/v5/test-annotations-bbox.csv",
    "validation-images": f"{BASE}/2018_04/validation/validation-images-with-rotation.csv",
    "test-images": f"{BASE}/2018_04/test/test-images-with-rotation.csv",
}
IMAGE_URL = "https://s3.amazonaws.com/open-images-dataset/{subset}/{id}.jpg"
# A plain client name: no personal details go to the servers.
HEADERS = {"User-Agent": "lab-ot-dataset-tools/1.0"}
MAX_SIDE = 640


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=60) as r:
        return r.read()


def cached(name: str) -> Path:
    p = DATASETS / "downloads/openimages" / Path(FILES[name]).name
    p.parent.mkdir(parents=True, exist_ok=True)
    if not p.exists():
        print(f"downloading {FILES[name]}")
        p.write_bytes(get(FILES[name]))
    return p


def select(boxes_csv: Path, mids: dict[str, str], people: set[str], per_class: int, taken: dict[str, int]):
    """Images holding our classes and no person, capped per class: {image id: [(class, box)]}."""
    by_image: dict[str, list] = defaultdict(list)
    has_person: set[str] = set()
    with boxes_csv.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["LabelName"] in people:
                has_person.add(row["ImageID"])
            elif row["LabelName"] in mids:
                by_image[row["ImageID"]].append(
                    (mids[row["LabelName"]], tuple(float(row[k]) for k in ("XMin", "YMin", "XMax", "YMax")))
                )
    chosen = {}
    for image, boxes in sorted(by_image.items()):
        if image in has_person:
            continue
        need = [c for c, _ in boxes if taken[c] < per_class]
        if not need:
            continue
        for c in {c for c, _ in boxes}:
            taken[c] += 1
        chosen[image] = boxes
    return chosen, len(has_person & set(by_image))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=250)
    ap.add_argument("--workers", type=int, default=16)
    args = ap.parse_args()
    ours = classes()
    table = label_map()["openimages"]
    names = {row[1]: row[0] for row in csv.reader(cached("classes").open(encoding="utf-8"))}
    mids = {names[n]: t for n, t in table.items() if n in names}
    people = {names[n] for n in label_map()["people"] if n in names}
    out = DATASETS / "parts/openimages"
    rows = [["file", "source", "original", "licence", "author", "url"]]
    taken: dict[str, int] = defaultdict(int)
    dropped_people = 0
    for subset, split in (("validation", "train"), ("test", "val")):
        chosen, n_people = select(cached(f"{subset}-boxes"), mids, people, args.per_class, taken)
        dropped_people += n_people
        meta = {}
        with cached(f"{subset}-images").open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if row["ImageID"] in chosen:
                    meta[row["ImageID"]] = row
        (out / split / "images").mkdir(parents=True, exist_ok=True)
        (out / split / "labels").mkdir(parents=True, exist_ok=True)

        def fetch(image: str):
            dst = out / split / "images" / f"oi_{image}.jpg"
            if not dst.exists():
                try:
                    img = Image.open(io.BytesIO(get(IMAGE_URL.format(subset=subset, id=image)))).convert("RGB")
                except Exception as e:  # noqa: BLE001 - one missing image must not stop the rest
                    return image, f"skip: {e}"
                img.thumbnail((MAX_SIDE, MAX_SIDE))
                img.save(dst, quality=90)
            lines = [f"{ours.index(c)} {(x1 + x2) / 2:.6f} {(y1 + y2) / 2:.6f} {x2 - x1:.6f} {y2 - y1:.6f}"
                     for c, (x1, y1, x2, y2) in chosen[image]]
            (out / split / "labels" / f"oi_{image}.txt").write_text("\n".join(lines) + "\n")
            return image, None

        with ThreadPoolExecutor(args.workers) as pool:
            for image, err in pool.map(fetch, sorted(chosen)):
                if err:
                    print(image, err)
                    continue
                m = meta.get(image, {})
                rows.append([f"{split}/images/oi_{image}.jpg", "openimages", image, m.get("License", "CC BY 2.0"),
                             m.get("Author", ""), m.get("OriginalLandingURL", "")])
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    print(f"openimages: {len(rows) - 1} images; {dropped_people} candidate images dropped for showing people")
    print("per class:", dict(sorted(taken.items())))


if __name__ == "__main__":
    main()
