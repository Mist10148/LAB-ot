"""Shared helpers for the data scripts (docs/plans/detection-data.md): the class list,
the label map and YOLO label lines. Pure Python + PyYAML."""
from __future__ import annotations

from pathlib import Path

import yaml

ML = Path(__file__).resolve().parent.parent
DATASETS = ML / "datasets"


def classes() -> list[str]:
    c = yaml.safe_load((ML / "classes.yaml").read_text(encoding="utf-8"))
    return [*c["lab"], *c["household"], *c["new"], *c.get("tierc", [])]


def tierc_materials() -> dict[str, str]:
    """Tier-c class -> the material id in lessons/materials.json it stands for."""
    c = yaml.safe_load((ML / "classes.yaml").read_text(encoding="utf-8"))
    return dict(c.get("tierc_materials", {}))


def label_map() -> dict:
    return yaml.safe_load((ML / "label_map.yaml").read_text(encoding="utf-8"))


def lab_name(chemeq_name: str) -> str:
    """ChemEq25's 'Porcelain_Mortar Pestle' -> the app's 'lab_porcelain_mortar_pestle'."""
    return "lab_" + chemeq_name.lower().replace(" ", "_")


def map_label(source: str, label: str) -> str | None:
    """A dataset's label as one of our classes, or None to drop it."""
    m = label_map()
    if source == "chemeq25":
        name = lab_name(label)
        return name if name in classes() else None
    return m.get(source, {}).get(label)


def has_people(labels: list[str]) -> bool:
    return any(l in set(label_map()["people"]) for l in labels)


def yolo_line(cls: int, box: tuple[float, float, float, float], w: int, h: int) -> str:
    """One YOLO label line from a pixel box (x1, y1, x2, y2), clipped to the image."""
    x1, y1, x2, y2 = box
    x1, x2 = max(0.0, min(w, x1)), max(0.0, min(w, x2))
    y1, y2 = max(0.0, min(h, y1)), max(0.0, min(h, y2))
    cx, cy = (x1 + x2) / 2 / w, (y1 + y2) / 2 / h
    bw, bh = (x2 - x1) / w, (y2 - y1) / h
    return f"{cls} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}"
