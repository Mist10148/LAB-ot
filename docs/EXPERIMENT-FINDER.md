# Experiment Finder

> **"What can we do with what we have?"**

The Experiment Finder looks at the materials and equipment a group actually has. It uses what the camera recognizes plus a manual checklist, and **suggests which science experiments the group can do right now**. It also shows which experiments are only one or two items away, with cheap substitutes or a virtual stand-in for the missing items.

It starts from the **lack of resources**, the core problem Sinag Lab addresses. A typical lab tool asks a school to get a kit first. Sinag Lab starts from whatever is on the table.

> Related: [PRD §9.14](PRD.md#914-experiment-finder) · [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md) · [COMPUTER-VISION](COMPUTER-VISION.md) · [LESSON-SPEC](LESSON-SPEC.md)

---

## 1. Why this feature

- About **80% of Philippine public schools lack science laboratory facilities** (PBEd 2017, cited in [R66]). Even in schools with labs, equipment is incomplete [R1][R4].
- Teachers often skip an experiment because *one* item is missing, even though a common household item would work [R67][R68].
- Teachers do not always know **which experiments the materials they already have can support**. The Finder makes that visible.

## 2. User flow

```mermaid
flowchart LR
    A[Open Experiment Finder] --> B[Scan the table with the camera]
    B --> C[Materials inventory<br/>detected + manually added]
    C --> D[Ranked suggestions]
    D --> E1[Ready now]
    D --> E2[Almost: 1-2 missing]
    D --> E3[Virtual only]
    E1 --> F[Start lesson]
    E2 --> G[See substitutes / add virtual material] --> F
    E3 --> H[Run in Virtual Mode]
```

1. **Scan.** The group sweeps the camera across the table. Detected items appear as chips (for example *"Cup → beaker"* or *"Bottle"*).
2. **Review the inventory.** Students add items the camera cannot see or does not know (baking soda, vinegar, salt, balloon, battery) from an illustrated checklist, and remove wrong ones. Manual entries always override the detector.
3. **Get suggestions.** The Finder lists experiments in three tiers, each with a short explanation such as *"You have 4 of 5 items (cup counts as beaker). Missing: balloon → use a small plastic bag."*
4. **Start.** "Start lesson" opens the guided lesson in the best mode for the inventory: Full Kit, Improvised, or Virtual for the missing parts. Catalog entries without a full lesson yet show the materials, the safety notes, and a "Lesson coming soon" badge.

Teachers and coordinators can use the same screen **without the camera**, by ticking the school's inventory. This answers "Which practical lessons can our school run?" (UC-01).

## 3. Material ontology

Every material has a **generic ID**, shared by all lessons (`lessons/materials.json`):

```json
{
  "id": "container_clear",
  "name": { "en": "Clear container", "fil": "Malinaw na lalagyan", "hil": "Matin-aw nga sudlanan" },
  "category": "container",
  "detectClasses": ["cup", "wine glass", "beaker", "cup_clear"],
  "roles": ["beaker"],
  "substitutes": [
    { "id": "bottle_cut", "quality": 0.8 },
    { "id": "bowl", "quality": 0.5 }
  ],
  "virtual": true,
  "estimatedCostPHP": 5
}
```

| Field | Meaning |
|-------|---------|
| `detectClasses` | Detector classes that count as this material. The v0 model uses COCO names such as `cup` and `bottle`; later custom models add `beaker`, `calamansi`, and others. |
| `roles` | Lab equipment this item can stand in for. These roles drive the AR label, e.g. "Cup → beaker". |
| `substitutes` | Other materials that can replace this one, each with a **quality**: `1.0` exact, `0.8` good, `0.5` workable. |
| `virtual` | Whether the app can provide a virtual version (fill the gap). |
| `estimatedCostPHP` | Used for the low-cost kit guide. |

## 4. Scoring (explainable)

For each experiment *e* with required materials *R* and optional materials *O*:

**Availability of a material** *a(m)*, taking the best of:

| Situation | a(m) |
|-----------|------|
| Detected (confirmed over several frames) or ticked by hand | 1.0 |
| A listed substitute is available | substitute quality (1.0 / 0.8 / 0.5) |
| Not available, but the app has a virtual version | 0.3 |
| Not available | 0 |

**Score**

```
coverage = Σ_{m∈R} a(m) / |R|
missing  = number of m ∈ R that are not physically available (no real item, no substitute)
optFrac  = fraction of optional materials physically available
fit      = 1.0 same grade · 0.7 same grade band · 0.4 one grade away · 0.1 otherwise
score    = 0.6·coverage + 0.3·fit + 0.1·optFrac − 0.15·missing
```

**Hard filters (not weights):**

- Experiments above the allowed **safety level** are hidden. S2 (adult supervision) is shown only when the teacher enables it, and S3 is never shown.
- Experiments outside the teacher's selected **grade band** are hidden when a class is active.

**Tiers**

| Tier | Rule | Card shows |
|------|------|-----------|
| ✅ **Ready now** | `missing = 0` | "Start lesson" |
| 🟡 **Almost** | `missing ∈ {1, 2}` | Each missing item with its cheapest substitute and an "Add virtual" option |
| 🔵 **Virtual only** | `missing ≥ 3` and all missing items have a virtual version | "Try in Virtual Mode" |
| (hidden) | Otherwise | — |

Within a tier, results are sorted by score, then by fewer missing items, then by lower safety level.

**Explanation string.** Every card gets a sentence built from the score parts, for example: "4 of 5 items · cup used as beaker · missing: balloon (use a plastic bag) · Grade 6 Q1". Students and teachers can see why an experiment was suggested.

> This "use what you have" ranking is similar to how ingredient-based recipe suggestion works (overlap with the pantry, plus substitutions for missing items) [R70]. We use a simple rule-based score instead of a learned model, so that every suggestion can be explained and checked.

## 5. Detection notes

- The **v0 bootstrap model** is YOLO11n pretrained on COCO. It already recognizes `cup`, `bottle`, `wine glass`, `bowl`, `spoon`, `fork`, `knife`, `scissors`, `banana`, `apple`, `orange`, `broccoli`, `carrot`, `potted plant`, `vase`, `cell phone`, `book`, and `clock`. That covers most containers, utensils, and produce.
- COCO has **no** classes for battery, wire, bulb, magnet, nail, balloon, salt, sugar, baking soda, vinegar, cabbage, mirror, or thermometer. These come from the **manual checklist** until our custom model is trained (see [COMPUTER-VISION](COMPUTER-VISION.md)).
- A material counts as present only after **multi-frame confirmation**, which keeps the list from flickering.

## 6. Requirements

See PRD **FR-130 to FR-136**.

## 7. Offline behavior

The catalog, the material ontology, the detector, and the scoring all run on the device. The Finder works fully offline.
