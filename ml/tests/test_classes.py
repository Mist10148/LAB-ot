"""Every class of the fine-tuned detector means something to the app, and every mapped
dataset label lands on one of our classes (docs/plans/detection-data.md §1)."""
import json
import sys
import unittest
from pathlib import Path

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))

from data.common import classes, label_map, lab_name, map_label, yolo_line  # noqa: E402

ROOT = ML.parent


class ClassList(unittest.TestCase):
    def test_no_duplicates(self):
        self.assertEqual(len(classes()), len(set(classes())))

    def test_every_class_means_something_to_the_app(self):
        materials = json.loads((ROOT / "lessons/materials.json").read_text(encoding="utf-8"))
        known = {c for m in materials["materials"] for c in m.get("detectClasses", [])}
        known |= {f["detectClass"] for f in materials["forbidden"]}
        lab = json.loads((ROOT / "apps/web/public/models/sinag-detector-lab-320.labels.json").read_text(encoding="utf-8"))
        known |= set(lab["labels"])
        self.assertEqual([c for c in classes() if c not in known], [])

    def test_mapped_labels_are_our_classes(self):
        ours = set(classes())
        for source, table in label_map().items():
            if source == "people" or not isinstance(table, dict):
                continue
            for label, target in table.items():
                if label.startswith("_"):
                    continue
                self.assertIn(target, ours, f"{source}:{label}")

    def test_chemeq_names(self):
        self.assertEqual(lab_name("Porcelain_Mortar Pestle"), "lab_porcelain_mortar_pestle")
        self.assertEqual(map_label("chemeq25", "Beaker"), "lab_beaker")
        self.assertIsNone(map_label("coco", "toaster"))

    def test_yolo_line_clips_to_the_image(self):
        self.assertEqual(yolo_line(3, (-10, 0, 50, 100), 100, 100), "3 0.250000 0.500000 0.500000 1.000000")


if __name__ == "__main__":
    unittest.main()
