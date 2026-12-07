"""Build the scan evaluation sets (docs/plans/scan-accuracy.md §9) from public datasets.

- full-kit/: the ChemEq25 test split (459 images of real lab equipment, CC BY 4.0), from the
  publisher's archive (figshare, doi:10.6084/m9.figshare.29110433.v3), as YOLO images + labels.
- improvised/: COCO val2017 images showing household items the app maps to materials
  (cup, wine glass, bottle, bowl, spoon, scissors, vase), with their COCO labels (CC BY 4.0;
  images keep their Flickr licences). A fixed random sample, so the set is reproducible.
- pans/: short synthetic videos: object crops from those images laid out on a plain table
  and panned across and back, with the true count of each label in `<video>.labels.json`.

Nothing here is a classroom photo; see ml/CLASSROOM-PHOTO-PROTOCOL.md for that set.

Usage:
  python ml/make_eval_sets.py --chemeq ml/datasets/chemeq25-raw/ChemistryLabApparatus-25 \
      --coco-labels ml/datasets/coco-raw/coco/labels/val2017 --out ml/datasets/scan-eval
"""
from __future__ import annotations

import argparse
import json
import random
import shutil
import urllib.request
from pathlib import Path

COCO_NAMES = {39: "bottle", 40: "wine glass", 41: "cup", 44: "spoon", 45: "bowl", 75: "vase", 76: "scissors"}
SEED = 20261207
ROOT = Path(__file__).resolve().parent.parent


def full_kit(src: Path, out: Path) -> None:
    (out / "images").mkdir(parents=True, exist_ok=True)
    (out / "labels").mkdir(parents=True, exist_ok=True)
    for img in sorted((src / "test" / "images").iterdir()):
        shutil.copy2(img, out / "images" / img.name)
        lbl = src / "test" / "labels" / img.with_suffix(".txt").name
        if lbl.exists():
            shutil.copy2(lbl, out / "labels" / lbl.name)
    shutil.copy2(src / "data.yaml", out / "data.yaml")


def improvised(labels: Path, out: Path, n: int) -> None:
    (out / "images").mkdir(parents=True, exist_ok=True)
    (out / "labels").mkdir(parents=True, exist_ok=True)
    picks = []
    for f in sorted(labels.glob("*.txt")):
        classes = {int(line.split()[0]) for line in f.read_text().splitlines() if line.strip()}
        if classes & COCO_NAMES.keys():
            picks.append(f)
    random.Random(SEED).shuffle(picks)
    for f in picks[:n]:
        name = f.with_suffix(".jpg").name
        dest = out / "images" / name
        if not dest.exists():
            urllib.request.urlretrieve(f"http://images.cocodataset.org/val2017/{name}", dest)
        shutil.copy2(f, out / "labels" / f.name)
    # All 80 COCO names (the shipped model's own label file), so an orange the model finds
    # is scored against the orange in the labels, not counted as a false positive.
    model_labels = ROOT / "apps/web/public/models/sinag-detector-v0-coco-320.labels.json"
    coco_labels = json.loads(model_labels.read_text(encoding="utf-8"))["labels"]
    names = "\n".join(f"  {i}: {n}" for i, n in enumerate(coco_labels))
    (out / "data.yaml").write_text(f"names:\n{names}\n", encoding="utf-8")


def boxes(label_file: Path, w: int, h: int):
    for line in label_file.read_text().splitlines():
        p = line.split()
        if len(p) < 5:
            continue
        c = [float(v) for v in p[1:]]
        if len(c) == 4:
            cx, cy, bw, bh = c
            x1, y1, x2, y2 = cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2
        else:
            xs, ys = c[::2], c[1::2]
            x1, y1, x2, y2 = min(xs), min(ys), max(xs), max(ys)
        yield int(p[0]), (int(x1 * w), int(y1 * h), int(x2 * w), int(y2 * h))


def pans(sets: list[tuple[Path, dict[int, str]]], out: Path, videos: int) -> None:
    import cv2
    import numpy as np

    out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(SEED)
    crops = []
    for root, names in sets:
        for lbl in sorted((root / "labels").glob("*.txt")):
            img = root / "images" / lbl.with_suffix(".jpg").name
            if not img.exists():
                continue
            im = cv2.imread(str(img))
            if im is None:
                continue
            h, w = im.shape[:2]
            for cls, (x1, y1, x2, y2) in boxes(lbl, w, h):
                if cls not in names or (x2 - x1) < 80 or (y2 - y1) < 80:
                    continue
                crops.append((names[cls], im[max(0, y1):y2, max(0, x1):x2]))
    rng.shuffle(crops)
    view_w, view_h, table_w = 640, 480, 2200
    for v in range(videos):
        table = np.full((view_h, table_w, 3), (196, 204, 210), np.uint8)
        k = rng.randint(3, 6)
        chosen = [crops.pop() for _ in range(min(k, len(crops)))]
        x = 60
        count: dict[str, int] = {}
        for label, crop in chosen:
            ch, cw = crop.shape[:2]
            s = min(300 / ch, 260 / cw, 1.5)
            crop = cv2.resize(crop, (max(1, int(cw * s)), max(1, int(ch * s))))
            ch, cw = crop.shape[:2]
            if x + cw > table_w - 40:
                break
            y = view_h - 60 - ch
            table[y:y + ch, x:x + cw] = crop
            count[label] = count.get(label, 0) + 1
            x += cw + rng.randint(60, 140)
        path = out / f"pan-{v:02d}.mp4"
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 10, (view_w, view_h))
        span = max(0, min(x, table_w) - view_w)
        steps = list(range(0, span + 1, 30))
        for cam in steps + steps[::-1]:
            writer.write(np.ascontiguousarray(table[:, cam:cam + view_w]))
        writer.release()
        (out / f"pan-{v:02d}.labels.json").write_text(json.dumps({"count": count}), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only-pans", action="store_true", help="rebuild only the pan videos")
    ap.add_argument("--chemeq", type=Path, required=True)
    ap.add_argument("--coco-labels", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--coco-images", type=int, default=200)
    ap.add_argument("--videos", type=int, default=12)
    args = ap.parse_args()
    if not args.only_pans:
        full_kit(args.chemeq, args.out / "full-kit")
        improvised(args.coco_labels, args.out / "improvised", args.coco_images)
    chem_names = [n for n in (args.chemeq / "data.yaml").read_text().split("names:", 1)[1].split("[", 1)[1].split("]", 1)[0].replace("'", "").split(", ")]
    lab = {i: "lab_" + n.lower().replace(" ", "_") for i, n in enumerate(chem_names)}
    pans([(args.out / "improvised", COCO_NAMES)], args.out / "pans-improvised", args.videos)
    pans([(args.out / "full-kit", lab)], args.out / "pans-full-kit", args.videos)
    print("sets in", args.out)


if __name__ == "__main__":
    main()
