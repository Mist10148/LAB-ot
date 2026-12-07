"""The Python signature equals the app's (apps/web/src/features/detection/appearance.ts)."""
import json
import sys
import unittest
from pathlib import Path

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))

from appearance import signature, test_image  # noqa: E402

FIXTURE = ML.parent / "apps/web/src/features/detection/appearance.fixture.json"


class AppearanceParity(unittest.TestCase):
    def test_matches_typescript(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        img = test_image(320)
        for box, want in zip(data["boxes"], data["sigs"]):
            got = signature(img, (box["x1"], box["y1"], box["x2"], box["y2"]))
            self.assertEqual(got, want)


if __name__ == "__main__":
    unittest.main()
