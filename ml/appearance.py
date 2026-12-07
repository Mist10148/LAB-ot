"""Colour signature per detected box, the Python twin of
apps/web/src/features/detection/appearance.ts (P8-127). Same bins, same sampling, same
rounding, so eval_dump.py writes what the app's worker computes; ml/tests/test_appearance.py
checks both against one fixture. Pure Python + numpy; no image is kept.
"""
from __future__ import annotations

import math

import numpy as np

SIG_BINS = 28
HUES = 12
GREYS = 4
INNER = 0.6
GRID = 16


def bin_of(r: int, g: int, b: int) -> int:
    mx = max(r, g, b)
    mn = min(r, g, b)
    v = mx / 255
    s = 0 if mx == 0 else (mx - mn) / mx
    if s < 0.2 or v < 0.15:
        return HUES * 2 + min(GREYS - 1, math.floor(v * GREYS))
    d = mx - mn
    if mx == r:
        h = ((g - b) / d + 6) % 6
    elif mx == g:
        h = (b - r) / d + 2
    else:
        h = (r - g) / d + 4
    hue = min(HUES - 1, math.floor((h / 6) * HUES))
    return hue * 2 + (0 if s < 0.5 else 1)


def _round_js(x: float) -> int:
    """JavaScript's Math.round (halves round up), not Python's banker's rounding."""
    return math.floor(x + 0.5)


def signature(rgb: np.ndarray, box: tuple[float, float, float, float]) -> list[float]:
    """`rgb`: H×W×3 uint8 letterboxed image (square); `box`: x1, y1, x2, y2 in its pixels."""
    size = rgb.shape[0]
    x1, y1, x2, y2 = box
    out = [0] * SIG_BINS
    w, h = x2 - x1, y2 - y1
    x0 = x1 + (w * (1 - INNER)) / 2
    y0 = y1 + (h * (1 - INNER)) / 2
    nx = max(1, min(GRID, _round_js(w * INNER)))
    ny = max(1, min(GRID, _round_js(h * INNER)))
    n = 0
    for j in range(ny):
        y = math.floor(y0 + ((j + 0.5) * h * INNER) / ny)
        if y < 0 or y >= size:
            continue
        for i in range(nx):
            x = math.floor(x0 + ((i + 0.5) * w * INNER) / nx)
            if x < 0 or x >= size:
                continue
            r, g, b = (int(c) for c in rgb[y, x, :3])
            out[bin_of(r, g, b)] += 1
            n += 1
    if n:
        return [_round_js(v / n * 1000) / 1000 for v in out]
    return [0.0] * SIG_BINS


def test_image(size: int) -> np.ndarray:
    """The same deterministic image as appearance.ts `testImage`."""
    y, x = np.mgrid[0:size, 0:size]
    return np.stack([(x * 7 + y * 3) % 256, (x * 2 + y * 11) % 256, (x * 13 + y * 5) % 256], axis=-1).astype(np.uint8)
