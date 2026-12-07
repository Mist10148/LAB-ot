"""Dump both bundled detectors' raw boxes for the scan evaluation (docs/plans/scan-accuracy.md §9).

Runs the same ONNX files the app ships (apps/web/public/models), with the same 320 px
letterbox (grey 114 padding, RGB, 0-1), and writes one JSON line per image or video frame:
  {"source": "...", "frame": 0, "width": W, "height": H,
   "coco": [[x1, y1, x2, y2, score, label, signature], ...], "lab": [...], "truth": [[x1, y1, x2, y2, label], ...]}
Each box carries its colour signature (28 numbers, appearance.py, the same as the app's
worker computes, P8-127).
Boxes are in source pixels; `truth` comes from YOLO .txt labels next to the image (or from
a `labels.json` beside a video). The app's own TypeScript pipeline replays these files in
apps/web/scripts/eval-scan.ts, so the numbers measure exactly what ships.

Usage:
  python ml/eval_dump.py IMAGES_OR_VIDEOS... --out dump.jsonl [--classes data.yaml] [--min 0.2]
         [--jitter SEED]   shift each frame by up to 2% and change its brightness by up to
                           15% (seeded), for the repeatability test (P8-132)
         [--tiles]         also the household model on each tile of a 2x2 grid with 20%
                           overlap (as the app on fast devices, tiles.ts): "tiles": [{"rect":
                           [x, y, w, h], "boxes": [...]}] with boxes in the tile's pixels
         [--flip]          also the household model on the mirrored image, boxes mapped
                           back ("flip"): test-time augmentation for Scan once (P8-133)
         [--model x.onnx]  one other model instead of the two bundled ones (a fine-tuned
                           candidate, P8-145): its lab_* boxes go to "lab", the rest to "coco",
                           so eval-scan.ts --single replays it on the same sets
Frames never leave this computer.
"""
from __future__ import annotations

import argparse
import ast
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

from appearance import signature

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / "apps/web/public/models"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}


def load(name: str, path: Path | None = None):
    onnx = path or MODELS / f"{name}.onnx"
    meta = json.loads(onnx.with_suffix(".labels.json").read_text(encoding="utf-8"))
    sess = ort.InferenceSession(str(onnx), providers=["CPUExecutionProvider"])
    return sess, meta["labels"], meta["imgsz"]


def letterbox(img: Image.Image, size: int):
    w, h = img.size
    r = min(size / w, size / h)
    nw, nh = round(w * r), round(h * r)
    dx, dy = (size - nw) / 2, (size - nh) / 2
    canvas = Image.new("RGB", (size, size), (114, 114, 114))
    canvas.paste(img.resize((nw, nh), Image.BILINEAR), (int(dx), int(dy)))
    rgb = np.asarray(canvas, dtype=np.uint8)
    x = rgb.astype(np.float32).transpose(2, 0, 1)[None] / 255.0
    return x, r, dx, dy, rgb


def run(sess, labels, size, img: Image.Image, min_score: float):
    x, r, dx, dy, rgb = letterbox(img, size)
    out = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]  # [300, 6]
    boxes = []
    for x1, y1, x2, y2, score, cls in out:
        if score < min_score:
            continue
        boxes.append([
            round(float((x1 - dx) / r), 1), round(float((y1 - dy) / r), 1),
            round(float((x2 - dx) / r), 1), round(float((y2 - dy) / r), 1),
            round(float(score), 4), labels[int(cls)],
            signature(rgb, (float(x1), float(y1), float(x2), float(y2))),
        ])
    return boxes


def tile_rect(i: int, w: int, h: int, overlap: float = 0.2):
    """tiles.ts tileRect: tile i (0-3, row by row), overlapping its neighbours."""
    tw = round((w * (1 + overlap)) / 2)
    th = round((h * (1 + overlap)) / 2)
    col, row = i % 2, (i // 2) % 2
    return [w - tw if col else 0, h - th if row else 0, tw, th]


def jittered(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    """A phone held a little differently: shifted up to 2%, brightness within 15%."""
    w, h = img.size
    dx = int(rng.uniform(-0.02, 0.02) * w)
    dy = int(rng.uniform(-0.02, 0.02) * h)
    k = rng.uniform(0.85, 1.15)
    a = np.asarray(img, dtype=np.float32) * k
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    return out.transform(out.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy), fillcolor=(114, 114, 114))


def yolo_truth(label_file: Path, names: list[str], w: int, h: int):
    if not label_file.exists():
        return []
    truth = []
    for line in label_file.read_text(encoding="utf-8").splitlines():
        p = line.split()
        if len(p) < 5:
            continue
        cls = int(p[0])
        c = [float(v) for v in p[1:]]
        if len(c) == 4:
            cx, cy, bw, bh = c
        else:  # polygon -> box
            xs, ys = c[::2], c[1::2]
            cx, cy, bw, bh = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)
        truth.append([round((cx - bw / 2) * w, 1), round((cy - bh / 2) * h, 1),
                      round((cx + bw / 2) * w, 1), round((cy + bh / 2) * h, 1), names[cls]])
    return truth


def names_from(yaml_path: Path | None) -> list[str]:
    if not yaml_path:
        return []
    text = yaml_path.read_text(encoding="utf-8")
    if "names:" not in text:
        return []
    tail = text.split("names:", 1)[1].strip()
    if tail.startswith("["):
        return ast.literal_eval(tail.splitlines()[0])
    names = {}
    for line in tail.splitlines():
        if ":" not in line:
            break
        k, v = line.split(":", 1)
        names[int(k.strip())] = v.strip().strip("'\"")
    return [names[i] for i in sorted(names)]


def frames(path: Path):
    if path.suffix.lower() in IMAGE_EXT:
        yield 0, Image.open(path).convert("RGB")
        return
    import cv2  # videos only

    cap = cv2.VideoCapture(str(path))
    i = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        yield i, Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        i += 1


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--classes", type=Path, help="data.yaml with the label names of the YOLO .txt files")
    ap.add_argument("--min", type=float, default=0.2, help="lowest score kept (the app decodes at 0.2)")
    ap.add_argument("--jitter", type=int, default=None, help="seed: shift and brighten each frame a little")
    ap.add_argument("--tiles", action="store_true", help="also run the household model on 2x2 tiles")
    ap.add_argument("--flip", action="store_true", help="also run the household model on the mirrored image")
    ap.add_argument("--model", type=Path, default=None, help="one candidate model instead of the two bundled ones")
    args = ap.parse_args()
    rng = np.random.default_rng(args.jitter) if args.jitter is not None else None
    single = load("", args.model) if args.model else None
    coco = single or load("sinag-detector-v0-coco-320")
    lab = single or load("sinag-detector-lab-320")
    names = names_from(args.classes)
    files: list[Path] = []
    for p in args.inputs:
        files += sorted(q for q in p.rglob("*") if q.is_file()) if p.is_dir() else [p]
    files = [f for f in files if f.suffix.lower() in IMAGE_EXT | {".mp4", ".webm", ".mov", ".y4m"}]
    with args.out.open("w", encoding="utf-8") as out:
        for f in files:
            video_truth = None
            lbl = f.with_suffix(".labels.json")
            if lbl.exists():
                video_truth = json.loads(lbl.read_text(encoding="utf-8"))
            for i, img in frames(f):
                if rng is not None:
                    img = jittered(img, rng)
                w, h = img.size
                if video_truth is not None:
                    truth = video_truth.get("frames", {}).get(str(i), video_truth.get("all", []))
                else:
                    label_file = f.parent.parent / "labels" / f.with_suffix(".txt").name
                    if not label_file.exists():
                        label_file = f.with_suffix(".txt")
                    truth = yolo_truth(label_file, names, w, h)
                if single:
                    both = run(*single, img, args.min)
                    found = {"coco": [b for b in both if not b[5].startswith("lab_")],
                             "lab": [b for b in both if b[5].startswith("lab_")]}
                else:
                    found = {"coco": run(*coco, img, args.min), "lab": run(*lab, img, args.min)}
                rec = {"source": f.as_posix(), "frame": i, "width": w, "height": h, **found, "truth": truth}
                if args.tiles:
                    rec["tiles"] = []
                    for t in range(4):
                        x, y, tw, th = tile_rect(t, w, h)
                        rec["tiles"].append({"rect": [x, y, tw, th], "boxes": run(*coco, img.crop((x, y, x + tw, y + th)), args.min)})
                if args.flip:
                    mirrored = run(*coco, img.transpose(Image.FLIP_LEFT_RIGHT), args.min)
                    rec["flip"] = [[round(w - b[2], 1), b[1], round(w - b[0], 1), b[3], *b[4:]] for b in mirrored]
                if video_truth is not None:
                    rec["count"] = video_truth.get("count", {})
                out.write(json.dumps(rec) + "\n")
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
