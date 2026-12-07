"""ChemEq25's train and valid splits from the archive already on disk, in our classes
(docs/plans/detection-data.md §2). The test split is the scan evaluation's Full Kit set and
never goes into training. Polygons become boxes. CC BY 4.0 (CREDITS.md).

  python ml/data/extract_chemeq.py [--archive ml/datasets/downloads/chemeq25.rar]
Writes ml/datasets/parts/chemeq25/{train,val}/{images,labels}/ and source.csv.
"""
from __future__ import annotations

import argparse
import csv
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from data.common import DATASETS, classes, map_label  # noqa: E402

NAMES = ['Beaker', 'Buchner_Funnel', 'Burette_Stands', 'Calorimeter', 'Conical_Flask', 'Funnel', 'Glass_Rod',
         'Measuring_Cylinder', 'Mechanical_Balance_Scale', 'Nessler_Reagent_Bottle', 'Pipette', 'Porcelain_Mortar Pestle',
         'Precision_Weight_Scale', 'Reagent_Bottle', 'Round_Bottom_Flask_Borosilicate_Glass_1_Neck',
         'Round_Bottom_Flask_Borosilicate_Glass_2_Neck', 'Round_Bottom_Flask_Borosilicate_Glass_3_Neck',
         'Separating_Funnel', 'Spirit_Lamp', 'TestTube_Holder', 'Test_Tube', 'Volumetric_Flask', 'Volumetric_Pipet',
         'Wash_Bottle', 'Weighing_Bottle']
SOURCE = "ChemEq25 / Chemistry Lab Image Dataset v3 (Hossain, Haque et al.), doi:10.6084/m9.figshare.29110433"


def convert_line(line: str, ours: list[str]) -> str | None:
    """One ChemEq25 label line (box or polygon) as a YOLO box line in our class ids."""
    p = line.split()
    if len(p) < 5:
        return None
    target = map_label("chemeq25", NAMES[int(p[0])])
    if target is None:
        return None
    c = [float(v) for v in p[1:]]
    if len(c) == 4:
        cx, cy, bw, bh = c
    else:
        xs, ys = c[::2], c[1::2]
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        bw, bh = max(xs) - min(xs), max(ys) - min(ys)
    return f"{ours.index(target)} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--archive", type=Path, default=DATASETS / "downloads/chemeq25.rar")
    args = ap.parse_args()
    raw = DATASETS / "chemeq25-raw"
    tar = Path("C:/Windows/System32/tar.exe")
    for split in ("train", "valid"):
        if not (raw / "ChemistryLabApparatus-25" / split).exists():
            subprocess.run([str(tar if tar.exists() else "tar"), "-xf", str(args.archive), "-C", str(raw),
                            f"ChemistryLabApparatus-25/{split}"], check=True)
    ours = classes()
    out = DATASETS / "parts/chemeq25"
    rows = []
    for split, dst in (("train", "train"), ("valid", "val")):
        src = raw / "ChemistryLabApparatus-25" / split
        (out / dst / "images").mkdir(parents=True, exist_ok=True)
        (out / dst / "labels").mkdir(parents=True, exist_ok=True)
        for img in sorted((src / "images").glob("*.jpg")):
            lbl = src / "labels" / (img.stem + ".txt")
            lines = [l for l in (convert_line(x, ours) for x in lbl.read_text().splitlines()) if l] if lbl.exists() else []
            name = f"chemeq25_{img.name}"
            shutil.copyfile(img, out / dst / "images" / name)
            (out / dst / "labels" / (Path(name).stem + ".txt")).write_text("\n".join(lines) + ("\n" if lines else ""))
            rows.append([f"{dst}/images/{name}", "chemeq25", img.name, "CC BY 4.0", SOURCE, ""])
    with (out / "source.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([["file", "source", "original", "licence", "author", "url"], *rows])
    print(f"chemeq25: {len(rows)} images")


if __name__ == "__main__":
    main()
