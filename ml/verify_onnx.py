"""Sanity-check an exported Sinag detector with onnxruntime on a sample image.

Usage:
    ml/.venv/Scripts/python ml/verify_onnx.py [image_path]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "apps/web/public/models/sinag-detector-v0-coco-320.onnx"
LABELS = json.loads(MODEL.with_suffix(".labels.json").read_text())["labels"]
SIZE = 320


def letterbox(img: Image.Image) -> tuple[np.ndarray, float, float, float]:
    w, h = img.size
    r = min(SIZE / w, SIZE / h)
    nw, nh = round(w * r), round(h * r)
    dx, dy = (SIZE - nw) / 2, (SIZE - nh) / 2
    canvas = Image.new("RGB", (SIZE, SIZE), (114, 114, 114))
    canvas.paste(img.resize((nw, nh)), (int(dx), int(dy)))
    x = np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1)[None] / 255.0
    return x, r, dx, dy


def main() -> None:
    if len(sys.argv) > 1:
        path = Path(sys.argv[1])
    else:
        import ultralytics

        path = Path(ultralytics.__file__).parent / "assets" / "bus.jpg"
    img = Image.open(path).convert("RGB")
    x, r, dx, dy = letterbox(img)
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    out = sess.run(None, {inp.name: x})[0]
    print(f"input {inp.name} {inp.shape} -> output {out.shape}")
    for x1, y1, x2, y2, score, cls in out[0]:
        if score < 0.25:
            continue
        box = [(x1 - dx) / r, (y1 - dy) / r, (x2 - dx) / r, (y2 - dy) / r]
        print(f"{LABELS[int(cls)]:>12s} {score:.2f} {[round(v) for v in box]}")


if __name__ == "__main__":
    main()
