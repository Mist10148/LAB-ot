"""Phone-like augmentation keeps boxes inside the image and with their item (§4)."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from augment import augment_yolo  # noqa: E402


class Augment(unittest.TestCase):
    def test_boxes_stay_valid_and_follow_the_item(self):
        img = np.full((480, 640, 3), 200, np.uint8)
        img[200:300, 300:400] = (30, 60, 200)  # a blue item
        line = "3 0.546875 0.520833 0.156250 0.208333"
        for seed in range(30):
            out, lines = augment_yolo(img, [line], seed=seed)
            h, w = out.shape[:2]
            for l in lines:
                c, cx, cy, bw, bh = l.split()
                self.assertEqual(c, "3")
                for v in (cx, cy, bw, bh):
                    self.assertTrue(0 <= float(v) <= 1)
                # The box still covers mostly blue pixels when the item is not hidden.
                x1, y1 = int((float(cx) - float(bw) / 2) * w), int((float(cy) - float(bh) / 2) * h)
                x2, y2 = int((float(cx) + float(bw) / 2) * w), int((float(cy) + float(bh) / 2) * h)
                patch = out[y1:y2, x1:x2].reshape(-1, 3).astype(int)
                if len(patch):
                    self.assertGreater((patch[:, 2] - patch[:, 0]).mean(), 20)

    def test_same_seed_same_result(self):
        img = np.random.default_rng(0).integers(0, 255, (320, 320, 3), dtype=np.uint8)
        a, _ = augment_yolo(img, [], seed=5)
        b, _ = augment_yolo(img, [], seed=5)
        self.assertTrue(np.array_equal(a, b))


if __name__ == "__main__":
    unittest.main()
