# Demo-safe lessons (P8-205 to P8-222)

**Goal:** eight lessons that are safe to show on stage and feel finished. The demo is 5 minutes for two experiments, one Improvised (real household items) and one Virtual, about 2 minutes each. Each lesson gets a short demo path (one prediction, the key action, one reflection), the scan recognises or honestly asks about each lesson's own materials, and a runbook says what to bring, what to click and what to do when something fails.

**Non-goals:** no change to the chemistry outcomes or the grading of the full lessons; no new stored or sent data; no faces in any training data; no change to Paper Mode, Shared AR or Hand mode (it stays off); no change to the bench, 3D, physics or lab-detector code or to the bench assets and the UI design system (those belong to their owners: anything found there is logged "for owner").

| Lesson | Improvised | Virtual | Full Kit | Paper Mode |
|---|---|---|---|---|
| refraction-water | ✓ | | ✓ | |
| starch-iodine-test | ✓ | ✓ | | ✓ (not touched) |
| baking-soda-balloon | ✓ | ✓ | ✓ | |
| magnet-properties | ✓ | | ✓ | ✓ (not touched) |
| red-cabbage-ph | ✓ | ✓ (+ mat AR, Shared AR) | ✓ | |
| separating-mixtures | ✓ | ✓ | ✓ | |

## Order and cut line

Most demo-critical first. ✂ marks work that can be cut without hurting the demo.

1. Audit refraction (Improvised) and red-cabbage (Virtual with the mat), fix what they show (P8-205, P8-206).
2. Scanning tiers a and b and the "tick it by hand" rows (P8-208 to P8-210).
3. Demo path: schema, content, the Demo list (P8-212 to P8-214); the runbook `docs/DEMO.md` (P8-218).
4. Audit and fix the other six lessons; Virtual and Improvised polish (P8-207, P8-216, P8-217).
5. e2e: recorded detection fixtures and every demo path (P8-211, P8-215).
6. ✂ Tier c training (P8-219, P8-220); ✂ coin circle check (P8-221, likely cut).
7. Checks, snapshots, docs (P8-222).

## Decisions

- **The camera only names what it can honestly see.** Liquids and powders look alike (water, vinegar, rice water, sugar water; salt, sand, baking soda), so they are never "detected". When a cup, bowl or bottle is confirmed, the kit check asks **"What's in it?"** with a short picker of this lesson's liquids or powders. The answer counts as the material and is logged as group-confirmed through the existing answer event (`{source:'manual', confirmedBy:'group', question, answer}`), never as camera-detected.
- **Hazards stay strict.** Once a container is named as iodine (or another material with `supervision`), its safety card and the adult's confirmation show for the rest of the lesson, whatever the camera says next.
- **Scannable means a shipped model has the class.** `materials.json` keeps future class names (so a new model picks them up), but the kit check and the Lab Book only offer a scan when the running model's labels contain one of the material's classes. Everything else gets a "Tick it by hand" row instead of looking missing.
- **A demo path is content, not a copy.** An optional `demo` block in `lesson.json` lists the steps, one prediction and one reflection from the full lesson, the modes it supports, and an optional starting state. The player opens it with `?demo=1`; the full lesson is unchanged and stays the default. Demo runs are marked like the dashboard's demo sessions, so they never count towards progress, the dashboard or Challenge.
- **The Demo list is hidden.** Settings → Teaching → "Show demo list" (off by default) adds a link to `/demo`, which lists the eight lessons with a button per mode.
- **A new detector never replaces today's pair by default** unless it is at least as good on every existing class and holds the phone speed budget, and the owners agree. Otherwise it ships behind a setting, off by default and not precached.

## 1. Audit (P8-205)

Each lesson is played end to end in each supported mode on a phone (412 px, Pixel 7) and a tablet (Galaxy Tab S4), checking step text and order, predictions and reflections, the AI guide's offline answers, kitGuide and challenges, safety notes and adult-supervision and safer-substitute steps, English and Filipino, the bench result (colours, the reaction plays, nothing clips or falls through), Lab Book unlocks and offline use after preparing once. Screenshots are in `docs/img/demo-audit/`.

Severity: **S1** demo-blocking · **S2** visible on stage · **S3** polish.

### Findings

| Lesson | Mode | Problem | Severity | Fix |
|---|---|---|---|---|
| (filled in by P8-205) | | | | |

## 2. Scanning gaps (P8-208 to P8-211, P8-219 to P8-221)

Today the app runs `sinag-detector-v0-coco-320` (COCO's 80 classes) and `sinag-detector-lab-320` (25 `lab_*` glassware classes) together. The one-model fine-tune pipeline is in `ml/`; its v1 candidate is not the app default.

### Tiers

| Tier | Materials | How | Why |
|---|---|---|---|
| a | flashlight → phone light | new substitute `phone_light`: `cell phone` | A phone used as a light really is a phone; a real flashlight waits for tier c |
| a | mug, bowl, cups | `cup`, `bowl` (already mapped) | Honest COCO classes |
| a | iodine, vinegar, soap bottles | `bottle` as a **container** only | A bottle can't say what is inside; tier b asks |
| b | water, vinegar, rice water, kamote water, sugar water, diluted iodine, soap solution, salt, sand, baking soda (loose) | "What's in it?" picker when a cup, bowl or bottle is confirmed | They look alike; pretending to detect them would be wrong |
| c | coin, pencil, paper clip, magnet, flashlight (+ povidone-iodine bottle only if the data supports it) | new classes in a fine-tuned candidate | No COCO or lab class |
| hand | cloth, paper, and every tier-c item while the default model lacks it | "Tick it by hand" row | Not scannable |

### Per-lesson coverage

| Lesson | Material | Detected by (class or tier) | Tested how |
|---|---|---|---|
| (filled in by P8-208 to P8-211) | | | |

### Tier c (✂)

- Data: Open Images V7 (annotations CC BY 4.0, images CC BY 2.0 per image), COCO (none of these classes), Roboflow Universe (CC BY 4.0 sets). Images with people are dropped (`label_map.yaml` → `people`). At most 500 images per class and 1.5 GB in all; `ml/datasets/` is never committed. Licences and counts go in the data report below and in `CREDITS.md`.
- Synthetic images from `apps/web/scripts/synth-render.ts`.
- Fine-tune with `ml/train.py` from the pretrained weights; compare with `ml/compare.py` on today's cases plus a small held-out set of the new classes.
- CPU only before Dec 10: the v1 run (10 epochs) lost to today's pair on Full Kit stills (74.7% vs 96.7%). Expect the new candidate to ship behind a setting; a GPU run and classroom photos are follow-ups.
- Coin circle check (P8-221): only if tests show few false positives (< 5% on round non-coins).

### Data report

| Class | Source | Licence | Images | Boxes |
|---|---|---|---|---|
| (filled in by P8-219) | | | | |

## 3. Demo path (P8-212 to P8-215)

One prediction, the key action, one reflection. Separating mixtures starts pre-mixed in Virtual and shows only the filtering.

## 4. Virtual polish (P8-216)

Red cabbage, starch-iodine, baking soda, separating mixtures: the result is clearly visible on a phone; pours are easy in Touch and Buttons; the mat AR bench stands on the paper; camera-blocked and tracking-lost states recover; Quirky, Realistic and `VITE_FEATURE_PHYSICS=false` give the same lesson result.

## 5. Improvised polish (P8-217)

Refraction, starch-iodine, baking soda, magnets: steps match what a student does with household items; no camera check blocks a group that ticked by hand; safety wording is right (iodine: no drinking, it stains, use a tray, an adult handles it; vinegar near the eyes); each lesson finishes without a scan.

## 6. Runbook (P8-218)

`docs/DEMO.md`: one card per lesson and mode (materials with spares, setup, the 2-minute click path, what to say at the wow moment, the fallback, day-before checks) and the best pairs for 5 minutes.

## Task IDs

| ID | Work |
|---|---|
| P8-205 | Audit the eight lessons in every supported mode, phone and tablet; findings table and screenshots |
| P8-206 | Fix the S1/S2 findings in refraction and red cabbage |
| P8-207 | Fix the S1/S2 findings in the other six lessons |
| P8-208 | Tier a: honest class mappings, `phone_light`, scannable from the running model's labels |
| P8-209 | Tier b: "What's in it?" picker, group-confirmed logging, strict hazard cards |
| P8-210 | "Tick it by hand" rows; kit checks, scan-to-bench and Lab Book treat picked and ticked items as manual |
| P8-211 | Recorded detection fixtures and an e2e per lesson table |
| P8-212 | `demo` block: schema, types, validator, server lessons, player `?demo=1` |
| P8-213 | Demo paths for the eight lessons (separating mixtures pre-mixed) |
| P8-214 | Hidden Demo list (`/demo`) behind a Settings switch |
| P8-215 | e2e for every demo path in every supported mode |
| P8-216 | Virtual polish |
| P8-217 | Improvised polish |
| P8-218 | `docs/DEMO.md` runbook and pairs |
| P8-219 | ✂ Tier c data: sources, licences, counts, report, CREDITS |
| P8-220 | ✂ Tier c training, compare, and the setting |
| P8-221 | ✂ Coin circle check (spike, likely cut) |
| P8-222 | Checks, snapshots, docs |

## Still open

- Real-phone checks of every demo path, the printed mat at 100% A4 under stage lighting, and offline after one preparation.
- Classroom photos and a GPU run for the new classes.
