# Experiment Finder

> **"What can we do with what we have?"**

The Experiment Finder looks at the materials and equipment a group actually has. It uses what the camera recognizes plus a manual checklist, and **suggests which science experiments the group can do right now**. It also shows which experiments are only one or two items away, with cheap substitutes for the missing items, and which ones the group can run in Virtual mode instead. A virtual item is never offered as part of a physical setup (P5-13).

It starts from the **lack of resources**, the core problem LAB-ot addresses. A typical lab tool asks a school to get a kit first. LAB-ot starts from whatever is on the table.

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
    E2 --> G[See substitutes] --> F
    E3 --> H[Start the lesson in Virtual Mode]
```

1. **Scan.** The group sweeps the camera across the table. Detected items appear as chips (for example *"Cup → beaker"* or *"Bottle"*). Each item is tracked and **counted once**, however the camera pans, and the list shows a count per item ("Clear cup or glass × 3") that the group can fix with − and +. When two look-alikes are close, the scan asks: "Is this a beaker or a cup?". **Scan once** takes a two-second look for slow phones. With the printed mat or the size card in view, each chip also shows its size ("≈ 70 × 95 mm · 250 mL beaker"). See the [scan accuracy plan](plans/scan-accuracy.md).
2. **Review the inventory.** Students add items the camera cannot see or does not know (baking soda, vinegar, salt, balloon, battery) from an illustrated checklist, and remove wrong ones. Manual entries always override the detector.
3. **Get suggestions.** The Finder lists experiments in three tiers, each with a short explanation such as *"You have 4 of 5 items (cup counts as beaker). Missing: balloon → use a small plastic bag."*
4. **Start.** "Start lesson" opens the guided lesson, where the group picks Full Kit, Improvised or Virtual. A **Virtual only** card opens it with Virtual selected; it is shown only when the lesson has a Virtual mode and the teacher's assignment (if any) allows it. Catalog entries without a full lesson yet show the materials, the safety notes, and a "Lesson coming soon" badge.

Teachers and coordinators can use the same screen **without the camera**, by ticking the school's inventory. This answers "Which practical lessons can our school run?" (UC-01).

## 3. Material ontology

Every material has a **generic ID**, shared by all lessons (`lessons/materials.json`):

```json
{
  "id": "container_clear",
  "name": { "en": "Clear container", "fil": "Malinaw na lalagyan" },
  "category": "container",
  "detectClasses": ["cup", "wine glass", "beaker", "cup_clear"],
  "roleLabel": { "en": "beaker", "fil": "beaker" },
  "substitutes": [
    { "id": "bottle", "quality": 0.8 },
    { "id": "bowl", "quality": 0.5 }
  ],
  "virtual": true,
  "estimatedCostPHP": 5
}
```

| Field | Meaning |
|-------|---------|
| `detectClasses` | Detector classes that count as this material. The v0 model uses COCO names such as `cup` and `bottle`; later custom models add `beaker`, `calamansi`, and others. |
| `roleLabel` | The lab equipment this item stands in for. It drives the AR label, e.g. "Cup → beaker". |
| `substitutes` | Other materials that can replace this one, each with a **quality**: `1.0` exact, `0.8` good, `0.5` workable. A substitute can add `supervision` when its role needs an adult (a plastic bottle cut into a funnel is `sharp`). |
| `supervision` | `sharp`, `chemical` or `hot` when any step that uses the material needs an adult watching (povidone-iodine, soap, effervescent tablets, an iron nail, scissors, warm water). |
| `virtual` | Whether the app has a virtual version, used on the Virtual mode bench and in the Finder's Virtual tier. Physical modes never use it in place of a missing item. |
| `estimatedCostPHP` | Used for the low-cost kit guide and the "get one more thing" card. |

A catalog entry (`lessons/catalog.json`) can also say **how many** of a required material it needs (`"quantities": { "container_clear": 5 }`) and list **its own substitutes** for a material (`"substitutes": { "pencil": [] }`), which replace the material's general list for that experiment only. A spoon can be the "bent object" in the refraction test, but not stand in for the pencil in the conductor test, where graphite is the point. Lessons whose spoon measures teaspoons or drops a liquid list only a plastic spoon for it, so a fork or butter knife (the general list's stirring substitute) is never offered there.

## 4. Scoring (explainable)

Implemented in `apps/web/src/features/finder/score.ts` and unit-tested.

**What the group has.** Camera detections count as tracked during the scan (3 cups seen while panning = 3, never 6), and a count the group fixed by hand is taken as it is. An item ticked by hand means "we have this" and counts as enough for any experiment.

**Availability of a material** *a(m)*. Required materials are checked in order and **each real item fills one role only** (one bottle can't be both the bottle and the cup):

| Situation | a(m) | Card shows |
|-----------|------|-----------|
| Enough of it (e.g. 5 of 5 cups) | 1.0 | ✓ item ×5 |
| Some, but fewer than needed (3 of 5 cups) | have / need (0.6) | "have 3 of 5" |
| A substitute is available (the experiment's own list first, then the material's) | substitute quality (1.0 / 0.8 / 0.5) | "bottle used as clear container" |
| Not available, but the app has a virtual version | 0.3 | listed as missing (counts toward the Virtual tier only) |
| Not available | 0 | cheapest substitute to get |

**Score**

```
coverage = Σ_{m∈R} a(m) / |R|
gaps     = required items not fully covered (missing, partial, virtual, or a weak substitute < 0.7)
optFrac  = fraction of optional materials available
fit      = 1.0 listed grade · 0.7 inside the grade band or grade unknown · 0.4 one grade outside · 0.1 otherwise
score    = 0.6·coverage + 0.3·fit + 0.1·optFrac − 0.15·gaps
```

**Hard filters (not weights):**

- Experiments above the allowed **safety level** are hidden. S2 (adult supervision, e.g. the teacher pours hot water) follows the Settings switch **Teacher supervision**, which is on by default because the first lesson is S2; turning it off hides S2. S3 is never shown.
- When the group has joined a class, experiments more than one grade outside the grade band are hidden.

**Tiers**

| Tier | Rule | Card shows |
|------|------|-----------|
| ✅ **Ready now** | no gaps | "Start lesson" |
| 🟡 **Almost** | 1–2 gaps **and** at least one required item is on the table | each gap with a cheap fix |
| 🔵 **Try in Virtual Mode** | otherwise, if every gap has a virtual version, the lesson has a Virtual mode and the teacher's assignment allows it (P5-13) | "Not on the table, so this one runs in Virtual mode" and "Try it in Virtual Mode", which starts the lesson in Virtual mode |
| (hidden) | otherwise | — |

An empty table is therefore never "almost ready": with nothing physical, an experiment can only be a virtual one.

**Order.** Tier, then score (rounded to 0.01 so near-ties are equal), then experiments with a guided lesson, then fewer gaps, then lower safety level, then id. Each step is a plain comparison, so the order is always the same.

**Explanation.** Every card lists what the group has (with counts), what stands in for what, and what is still missing with the cheapest fix, plus grade, safety level, time and whether a guided lesson exists. Students and teachers can see why an experiment was suggested.

**Get one more thing.** For each item the group lacks, the Finder tries adding it and counts how many experiments become ready (or move up a tier). The top three appear in a card with a rough price and a **We have it** button, so a teacher knows what to bring next time.

**Custom lessons.** Lessons made with the lesson builder are not in the catalog, so the Finder builds entries for them from their materials, grades and timing (a copy keeps its base lesson's safety level).

> This "use what you have" ranking is similar to how ingredient-based recipe suggestion works (overlap with the pantry, plus substitutions for missing items) [R70]. We use a simple rule-based score instead of a learned model, so that every suggestion can be explained and checked.

## 5. Detection notes

- The **v0 bootstrap model** is YOLO11n pretrained on COCO. It already recognizes `cup`, `bottle`, `wine glass`, `bowl`, `spoon`, `fork`, `knife`, `scissors`, `banana`, `apple`, `orange`, `broccoli`, `carrot`, `potted plant`, `vase`, `cell phone`, `book`, and `clock`. That covers most containers, utensils, and produce.
- COCO has **no** classes for battery, wire, bulb, magnet, nail, balloon, salt, sugar, baking soda, vinegar, cabbage, mirror, or thermometer. These come from the **manual checklist** until our custom model is trained (see [COMPUTER-VISION](COMPUTER-VISION.md)).
- A material counts as present only after **multi-frame confirmation** of a tracked item, which keeps the list from flickering. Thresholds are per class: stricter for look-alikes, looser for hazards ([COMPUTER-VISION §4.1](COMPUTER-VISION.md)).
- The Finder scans in a neutral mode: the lab model's and the household model's boxes of one object are fused, and the label the models are surer of wins (§4.4 there).

## 6. Ask LAB-ot what to try first (optional, online)

When the app is online and the AI Lab Guide is configured, a **Ask LAB-ot what to try first** button sends the Finder's own suggestions (id, title, tier, missing items, grades, minutes) and the inventory names to the `ai-teacher` Edge Function (`kind: "pick"`). The model may only choose among those ids; it returns up to three picks, each with one sentence in the group's language, and anything else is dropped by a strict parser (`supabase/functions/ai-teacher/pick.ts`). Picks move to the top of their tier with the reason on the card. The rule-based list stays the source of truth and works offline; the AI never invents experiments, materials or safety levels.

## 7. Requirements

See PRD **FR-130 to FR-136**.

## 8. Offline behavior

The catalog, the material ontology, the detector, the scoring and the "get one more thing" card all run on the device. The Finder works fully offline; only the optional AI pick needs a connection.
