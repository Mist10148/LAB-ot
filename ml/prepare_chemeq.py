"""Convert ChemEq25's mixed polygon/box labels to a YOLO detection dataset.

Usage: python ml/prepare_chemeq.py SOURCE OUTPUT
SOURCE is the extracted ChemistryLabApparatus-25 directory. OUTPUT must be new.
"""
from __future__ import annotations

import argparse
import ast
from collections import Counter
from pathlib import Path
import shutil


def prepare(source: Path, output: Path) -> None:
    source, output = source.resolve(), output.resolve()
    if output.exists():
        raise SystemExit(f"Output already exists: {output}")
    yaml = (source / "data.yaml").read_text(encoding="utf-8")
    names = ast.literal_eval(yaml.split("names: ", 1)[1].splitlines()[0])
    counts = Counter()
    for split in ("train", "valid", "test"):
        images = {p.stem: p for p in (source / split / "images").iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}}
        labels = {p.stem: p for p in (source / split / "labels").glob("*.txt")}
        if images.keys() != labels.keys():
            raise ValueError(f"{split}: {len(images.keys() - labels.keys())} images and {len(labels.keys() - images.keys())} labels unmatched")
        for stem, image in images.items():
            converted = []
            for line in labels[stem].read_text(encoding="utf-8").splitlines():
                parts = line.split()
                cls = int(parts[0])
                coords = [float(v) for v in parts[1:]]
                if not (0 <= cls < len(names) and all(0 <= v <= 1 for v in coords)):
                    raise ValueError(f"Invalid class or coordinates: {labels[stem]}: {line}")
                if len(coords) == 4:
                    x, y, w, h = coords
                elif len(coords) >= 6 and len(coords) % 2 == 0:
                    xs, ys = coords[::2], coords[1::2]
                    x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
                    w, h = max(xs) - min(xs), max(ys) - min(ys)
                    counts["polygons"] += 1
                else:
                    raise ValueError(f"Invalid annotation: {labels[stem]}: {line}")
                if not (w > 0 and h > 0 and x-w/2 >= -1e-6 and y-h/2 >= -1e-6 and x+w/2 <= 1+1e-6 and y+h/2 <= 1+1e-6):
                    raise ValueError(f"Invalid box: {labels[stem]}: {line}")
                converted.append(f"{cls} {x:.8f} {y:.8f} {w:.8f} {h:.8f}")
                counts[f"class_{cls}"] += 1
            for folder in ("images", "labels"):
                (output / split / folder).mkdir(parents=True, exist_ok=True)
            shutil.copyfile(image, output / split / "images" / image.name)
            (output / split / "labels" / f"{stem}.txt").write_text("\n".join(converted) + ("\n" if converted else ""), encoding="utf-8")
            counts[split] += 1
    data = f"path: '{output.as_posix().replace(chr(39), chr(39)*2)}'\ntrain: train/images\nval: valid/images\ntest: test/images\nnames:\n"
    data += "".join(f"  {i}: '{name.replace(chr(39), chr(39)*2)}'\n" for i, name in enumerate(names))
    (output / "data.yaml").write_text(data, encoding="utf-8")
    print(dict(counts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.output)
