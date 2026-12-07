"""Compares a fine-tuned candidate with today's two-model setup on the SAME test sets
(docs/plans/detection-data.md §6, P8-145): count accuracy, precision and recall through the
app's own pipeline (apps/web/scripts/eval-scan.ts), model size, and inference time on this
computer's CPU with one thread (a stand-in for a phone; the real phone check is for people).

  python ml/compare.py --model ml/runs/v1/sinag-detector-v1-320.onnx [--name v1]
Writes ml/datasets/scan-eval/results/compare-<name>.md. Dataset numbers, not classroom ones.
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

ML = Path(__file__).resolve().parent
ROOT = ML.parent
WEB = ROOT / "apps/web"
SETS = ML / "datasets/scan-eval"
APP = WEB / "public/models"
PY = sys.executable

# (name, mode, inputs, eval-scan flags, dump flags)
CASES = [
    ("Full Kit stills", "full_kit", "full-kit", [], ["--classes", str(ML / "datasets/chemeq25-raw/ChemistryLabApparatus-25/data.yaml")]),
    ("Improvised stills", "improvised", "improvised", [], ["--classes", str(SETS / "improvised/data.yaml")]),
    ("Full Kit pans", "full_kit", "pans-full-kit", ["--video"], []),
    ("Full Kit pans, slow phone", "full_kit", "pans-full-kit", ["--video", "--every=3"], []),
    ("Improvised pans", "improvised", "pans-improvised", ["--video"], []),
    ("Improvised pans, slow phone", "improvised", "pans-improvised", ["--video", "--every=3"], []),
]
METRICS = ["Count exactly right", "Items missed (total)", "Items counted too many (total)",
           "Precision (all classes)", "Recall (all classes)"]


def scan(mode: str, dump: Path, flags: list[str]) -> dict[str, str]:
    out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "scripts/eval-scan.ts", mode,
                          str(dump), *flags], cwd=WEB, capture_output=True, text=True, check=True).stdout
    found = {}
    for m in METRICS:
        hit = re.search(re.escape(m) + r"\s+(\S+)\s+(\S+)", out)
        if hit:
            found[m] = hit.group(2)  # the "after" column: today's pipeline
    return found


def speed(onnx: Path, size: int, runs: int = 40) -> float:
    """Median ms per frame, CPU, one thread."""
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    sess = ort.InferenceSession(str(onnx), opts, providers=["CPUExecutionProvider"])
    x = np.random.default_rng(0).random((1, 3, size, size), dtype=np.float32)
    name = sess.get_inputs()[0].name
    for _ in range(5):
        sess.run(None, {name: x})
    times = []
    for _ in range(runs):
        t = time.perf_counter()
        sess.run(None, {name: x})
        times.append((time.perf_counter() - t) * 1000)
    return float(np.median(times))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", type=Path, required=True)
    ap.add_argument("--name", default="v1")
    ap.add_argument("--size", type=int, default=320)
    args = ap.parse_args()
    out_dir = SETS / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    lines = [f"# {args.name} against today's two models (same sets; dataset numbers, not classroom)", "",
             "| Set | Measure | Today (household + lab model) | " + args.name + " (one model) |", "|---|---|---|---|"]
    dumped: dict[str, Path] = {}
    for title, mode, inputs, flags, dump_flags in CASES:
        today = SETS / f"{inputs}.app.jsonl"
        cand = dumped.get(inputs)
        if cand is None:
            cand = out_dir / f"{inputs}.{args.name}.jsonl"
            subprocess.run([PY, str(ML / "eval_dump.py"), str(SETS / inputs), "--out", str(cand), "--model",
                            str(args.model), *dump_flags], check=True)
            dumped[inputs] = cand
        a = scan(mode, today, flags)
        b = scan(mode, cand, [*flags, "--single"])
        for m in METRICS:
            if m in a or m in b:
                lines.append(f"| {title} | {m} | {a.get(m, '–')} | {b.get(m, '–')} |")
    coco, lab = APP / "sinag-detector-v0-coco-320.onnx", APP / "sinag-detector-lab-320.onnx"
    t_coco, t_lab, t_new = speed(coco, 320), speed(lab, 320), speed(args.model, args.size)
    mb = lambda p: p.stat().st_size / 1e6  # noqa: E731
    lines += ["", "| | Today | " + args.name + " |", "|---|---|---|",
              f"| Download (MB) | {mb(coco) + mb(lab):.1f} (two files) | {mb(args.model):.1f} |",
              f"| CPU, one thread, per frame (ms) | {t_coco:.0f} household, {t_coco + t_lab:.0f} with the lab model | {t_new:.0f} |",
              f"| Average per frame with the lab model every 3rd frame (ms) | {t_coco + t_lab / 3:.0f} | {t_new:.0f} |"]
    report = out_dir / f"compare-{args.name}.md"
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    print(f"wrote {report}")


if __name__ == "__main__":
    main()
