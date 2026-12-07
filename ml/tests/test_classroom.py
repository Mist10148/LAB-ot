"""Classroom tooling (ml/classroom/README.md): the label checker and the day/phone split."""
import sys
import unittest
from pathlib import Path

ML = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML))
sys.path.insert(0, str(ML / "classroom"))

from check_labels import check_file  # noqa: E402
from split import assign  # noqa: E402


class CheckLabels(unittest.TestCase):
    def test_a_good_file_has_no_problems(self):
        self.assertEqual(check_file("0 0.5 0.5 0.2 0.3\n41 0.1 0.1 0.1 0.1\n", 46), [])

    def test_problems_are_named(self):
        text = "# prelabelled\n99 0.5 0.5 0.2 0.2\n0 0.95 0.5 0.2 0.2\n0 0.5 0.5 0.001 0.2\n0 0.5\n"
        problems = check_file(text, 46)
        self.assertTrue(any("pre-labelled" in p for p in problems))
        self.assertTrue(any("unknown class 99" in p for p in problems))
        self.assertTrue(any("outside" in p for p in problems))
        self.assertTrue(any("too small" in p for p in problems))
        self.assertTrue(any("5 numbers" in p for p in problems))


class Split(unittest.TestCase):
    def test_whole_groups_go_to_one_split(self):
        groups = [f"2026-12-0{d}/{p}" for d in range(1, 6) for p in ("tecno", "samsung")]
        where = assign(groups, test=0.2, val=0.2)
        self.assertEqual(set(where), set(groups))
        self.assertEqual(sorted(set(where.values())), ["test", "train", "val"])
        self.assertEqual(list(where.values()).count("test"), 2)

    def test_same_seed_same_split(self):
        groups = ["a/x", "a/y", "b/x", "b/y"]
        self.assertEqual(assign(groups, 0.25, 0.25), assign(list(reversed(groups)), 0.25, 0.25))


if __name__ == "__main__":
    unittest.main()
