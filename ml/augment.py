"""Phone-like augmentation for training images (docs/plans/detection-data.md §4): what a
classroom phone does to a picture. Motion blur (a moving hand), low light, glare (a bright
patch from a window or lamp), sensor noise and JPEG compression, items cut by the frame's
edge (a crop) and items partly hidden (dropout). Boxes follow every change.

Albumentations 2.0.8 (MIT; the newer AlbumentationsX is AGPL, so it is pinned).

  from augment import phone_like, augment_yolo
  img2, lines2 = augment_yolo(img, lines, seed=1)
"""
from __future__ import annotations

import albumentations as A
import numpy as np


def phone_like(seed: int | None = None) -> A.Compose:
    return A.Compose(
        [
            # Items cut by the frame's edge: a random crop keeping most of the picture.
            A.RandomSizedBBoxSafeCrop(height=640, width=640, erosion_rate=0.2, p=0.3),
            A.OneOf([A.MotionBlur(blur_limit=(5, 13)), A.GaussianBlur(blur_limit=(3, 7))], p=0.35),
            # Low light (darker, less contrast) or a bright room.
            A.RandomBrightnessContrast(brightness_limit=(-0.45, 0.25), contrast_limit=(-0.3, 0.2), p=0.6),
            # Glare: a bright patch.
            A.RandomSunFlare(flare_roi=(0, 0, 1, 0.6), src_radius=120, num_flare_circles_range=(1, 3), p=0.15),
            A.ISONoise(color_shift=(0.01, 0.05), intensity=(0.1, 0.5), p=0.3),
            A.ImageCompression(quality_range=(35, 85), p=0.5),
            # Partly hidden items: a few grey patches.
            A.CoarseDropout(num_holes_range=(1, 4), hole_height_range=(0.05, 0.15),
                            hole_width_range=(0.05, 0.15), fill=114, p=0.25),
        ],
        bbox_params=A.BboxParams(format="yolo", label_fields=["classes"], min_visibility=0.3, clip=True),
        seed=seed,
    )


def augment_yolo(img: np.ndarray, lines: list[str], seed: int | None = None) -> tuple[np.ndarray, list[str]]:
    """An image (H×W×3 uint8) and its YOLO label lines, augmented together."""
    boxes, cls = [], []
    for line in lines:
        p = line.split()
        if len(p) == 5:
            cls.append(int(p[0]))
            boxes.append([float(v) for v in p[1:]])
    out = phone_like(seed)(image=img, bboxes=boxes, classes=cls)
    new = [f"{int(c)} {b[0]:.6f} {b[1]:.6f} {b[2]:.6f} {b[3]:.6f}" for c, b in zip(out["classes"], out["bboxes"])]
    return out["image"], new
