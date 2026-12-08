"""Open Images V7 images of our household and lab classes (docs/plans/detection-data.md §2).

Annotations are CC BY 4.0 (Google LLC); the images are listed as CC BY 2.0, and each
image's author and licence go into source.csv (credited in CREDITS.md). By default uses the
validation and test box files (about 100 MB), not the 2.3 GB train file: this machine's
disks are nearly full. Images whose own labels include a person are dropped (no face is
trained on). Each image is saved at most 640 px on its longer side.

  python ml/data/fetch_openimages.py [--per-class 250] [--workers 16]
Writes ml/datasets/parts/openimages/{train,val}/{images,labels}/ and source.csv.
Test-subset images go to val; validation-subset images to train.

Tier c (P8-219): only some classes, also from the train subset, into their own part:
  python ml/data/fetch_openimages.py --only coin,flashlight --train --per-class 500 --holdout 8 --part openimages-tierc
--train streams the 2.3 GB train box file and the 640 MB train image list once, keeping
only the rows it needs in small *.filtered-<classes>.csv files (the big files are never
stored). --holdout N puts the first N test-subset images of each class in
ml/datasets/scan-eval/tierc-holdout/ instead: never trained on (build_dataset.py drops near
copies of them), read by compare.py --holdout. --per-class counts the hold-out too.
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
STREAMED = {
    "train-boxes": f"{BASE}/v6/oidv6-train-annotations-bbox.csv",
    "train-images": f"{BASE}/2018_04/train/train-images-boxable-with-rotation.csv",
}
HOLDOUT = DATASETS / "scan-eval/tierc-holdout"
IMAGE_URL = "https://s3.amazonaws.com/open-images-dataset/{subset}/{id}.jpg"
# A plain client name: no personal details go to the servers.
HEADERS = {"User-Agent": "lab-ot-dataset-tools/1.0"}
MAX_SIDE = 640
HEADER = ["file", "source", "original", "licence", "author", "url"]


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


def streamed(name: str, tag: str, keep) -> Path:
    """Rows of a large CSV for which keep(row) holds, cached small; the full file is never stored."""
    p = DATASETS / "downloads/openimages" / f"{Path(STREAMED[name]).stem}.filtered-{tag}.csv"
    if p.exists():
        return p
    print(f"streaming {STREAMED[name]} (kept rows go to {p.name})")
    tmp = p.with_suffix(".part")
    req = urllib.request.Request(STREAMED[name], headers=HEADERS)
    with urllib.request.urlopen(req, timeout=120) as r, tmp.open("w", newline="", encoding="utf-8") as out:
        reader = csv.DictReader(io.TextIOWrapper(r, encoding="utf-8"))
        writer = csv.DictWriter(out, fieldnames=reader.fieldnames)
        writer.writeheader()
        for n, row in enumerate(reader):
            if keep(row):
                writer.writerow(row)
            if n and n % 2_000_000 == 0:
                print(f"  {n:,} rows read", flush=True)
    tmp.replace(p)
    return p


def train_boxes(mids: dict[str, str], people: set[str], tag: str) -> Path:
    """Train box rows of our classes, plus the person rows of the images that hold them."""
    p = streamed("train-boxes", tag, lambda r: r["LabelName"] in mids or r["LabelName"] in people)
    # Two streamed passes (the cache can hold millions of person rows: never load it whole).
    with p.open(encoding="utf-8") as f:
        wanted = {r["ImageID"] for r in csv.DictReader(f) if r["LabelName"] in mids}
    tmp = p.with_suffix(".slim.tmp")
    kept = total = 0
    with p.open(encoding="utf-8") as f, tmp.open("w", newline="", encoding="utf-8") as out:
        reader = csv.DictReader(f)
        w = csv.DictWriter(out, fieldnames=reader.fieldnames)
        w.writeheader()
        for r in reader:
            total += 1
            if r["ImageID"] in wanted:
                w.writerow(r)
                kept += 1
    if kept < total:  # drop the person rows of other images once: the cache stays small
        tmp.replace(p)
    else:
        tmp.unlink()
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
    ap.add_argument("--only", default="", help="comma list of our classes (default: every mapped class)")
    ap.add_argument("--train", action="store_true", help="also the train subset (streamed, not stored)")
    ap.add_argument("--holdout", type=int, default=0, help="test-subset images per class kept out for compare.py")
    ap.add_argument("--part", default="openimages", help="writes ml/datasets/parts/<part>")
    args = ap.parse_args()
    ours = classes()
    table = label_map()["openimages"]
    only = [c for c in args.only.split(",") if c]
    if only:
        table = {k: v for k, v in table.items() if v in only}
    names = {row[1]: row[0] for row in csv.reader(cached("classes").open(encoding="utf-8"))}
    mids = {names[n]: t for n, t in table.items() if n in names}
    people = {names[n] for n in label_map()["people"] if n in names}
    out = DATASETS / "parts" / args.part
    rows, held = [HEADER], [HEADER]
    taken: dict[str, int] = defaultdict(int)
    held_n: dict[str, int] = defaultdict(int)
    dropped_people = 0
    tag = "-".join(sorted(only)) or "all"
    subsets = [("validation", "train"), ("test", "val")]
    if args.holdout:
        subsets.reverse()  # test first: the hold-out comes from it
    if args.train:
        subsets.append(("train", "train"))
    for subset, split in subsets:
        boxes_csv = train_boxes(mids, people, tag) if subset == "train" else cached(f"{subset}-boxes")
        chosen, n_people = select(boxes_csv, mids, people, args.per_class, taken)
        dropped_people += n_people
        if subset == "train":
            ids = set(chosen)
            images_csv = streamed("train-images", f"{tag}-{args.per_class}", lambda r, ids=ids: r["ImageID"] in ids)
        else:
            images_csv = cached(f"{subset}-images")
        meta = {}
        with images_csv.open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if row["ImageID"] in chosen:
                    meta[row["ImageID"]] = row
        hold: set[str] = set()
        if args.holdout and subset == "test":
            for image, boxes in sorted(chosen.items()):
                cs = {c for c, _ in boxes}
                if any(held_n[c] < args.holdout for c in cs):
                    hold.add(image)
                    for c in cs:
                        held_n[c] += 1
        for d in (out / split, HOLDOUT) if hold else (out / split,):
            (d / "images").mkdir(parents=True, exist_ok=True)
            (d / "labels").mkdir(parents=True, exist_ok=True)

        def fetch(image: str, subset=subset, split=split, chosen=chosen, hold=hold):
            base = HOLDOUT if image in hold else out / split
            dst = base / "images" / f"oi_{image}.jpg"
            if not dst.exists():
                try:
                    img = Image.open(io.BytesIO(get(IMAGE_URL.format(subset=subset, id=image)))).convert("RGB")
                except Exception as e:  # noqa: BLE001 - one missing image must not stop the rest
                    return image, f"skip: {e}"
                img.thumbnail((MAX_SIDE, MAX_SIDE))
                img.save(dst, quality=90)
            lines = [f"{ours.index(c)} {(x1 + x2) / 2:.6f} {(y1 + y2) / 2:.6f} {x2 - x1:.6f} {y2 - y1:.6f}"
                     for c, (x1, y1, x2, y2) in chosen[image]]
            (base / "labels" / f"oi_{image}.txt").write_text("\n".join(lines) + "\n")
            return image, None

        with ThreadPoolExecutor(args.workers) as pool:
            for image, err in pool.map(fetch, sorted(chosen)):
                if err:
                    print(image, err)
                    continue
                m = meta.get(image, {})
                where, file = (held, f"images/oi_{image}.jpg") if image in hold else (rows, f"{split}/images/oi_{image}.jpg")
                where.append([file, "openimages", image, m.get("License", "CC BY 2.0"),
                              m.get("Author", ""), m.get("OriginalLandingURL", "")])
    out.mkdir(parents=True, exist_ok=True)
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    if args.holdout:
        with (HOLDOUT / f"source-{args.part}.csv").open("w", newline="", encoding="utf-8") as f:
            csv.writer(f).writerows(held)
        print(f"hold-out: {len(held) - 1} images, per class {dict(sorted(held_n.items()))}")
    print(f"{args.part}: {len(rows) - 1} images; {dropped_people} candidate images dropped for showing people")
    print("per class (hold-out included):", dict(sorted(taken.items())))


if __name__ == "__main__":
    main()
