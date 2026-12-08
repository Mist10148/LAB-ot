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

Each lesson is played end to end in each supported mode on a phone (412 px, Pixel 7) and a tablet (Galaxy Tab S4), checking step text and order, predictions and reflections, the AI guide's offline answers, kitGuide and challenges, safety notes and adult-supervision and safer-substitute steps, English and Filipino, the bench result (colours, the reaction plays, nothing clips or falls through), Lab Book unlocks and offline use after preparing once. The audit was run in the preview at 375–412 px and tablet size; the demo paths are covered end to end by `e2e/demo.e2e.ts`.

Severity: **S1** demo-blocking · **S2** visible on stage · **S3** polish.

### Findings

| Lesson | Mode | Problem | Severity | Fix |
|---|---|---|---|---|
| red-cabbage-ph | Improvised, Full Kit | `color_in` checks have no by-hand fallback: without a colour reading the steps cannot pass | S1 | Demo it in Virtual only (`demo.modes`); full-lesson fallback is for the owner of the colour reader |
| red-cabbage-ph | Virtual | Extract can only be added on prep-extract; a cup emptied later cannot be refilled | S2 | Demo starts with every cup filled; check failures now ask "Is there extract in it?". Offering extract on every step changes `lessonBenches.test.ts` and is left open |
| red-cabbage-ph | all | pred-D swatch looked green, label said blue | S2 | Swatch made blue; label stays "Blue / blue-green", as the check accepts both |
| red-cabbage-ph | all | No extract recipe; eye note only for soap | S2 | Adult recipe in prep-extract; eye note covers calamansi, vinegar and soap |
| refraction-water | Improvised | Flashlight not scannable | S2 | Phone light counts (`cell phone`), P8-208 |
| refraction-water | Improvised | No way forward without a coin or mug; reflection prompt unclear about multiple answers | S3 | "Skip to the next step" line; "Choose all that apply" |
| separating-mixtures | Virtual | Mixing and waiting take most of the time | S2 | Demo starts pre-mixed (`benchStart`) |
| separating-mixtures | Improvised | No dish material; cutting cloth with no adult note | S3 | Adult-cuts note added. A `dish` material changes the bowl substitute in `substitutes.test.ts` and is left open |
| starch-iodine-test | all | Filipino was English placeholders | S2 | Machine-drafted Filipino, `_review: true`, row in FIL-REVIEW |
| starch-iodine-test | Improvised | No recipe for the samples; drop count unclear; result said "slowly" | S2 | Sample recipes, 5 drops, "right away" |
| baking-soda-balloon | Improvised | No foam, eye-rinse or spare-balloon advice | S2 | Foam note, rinse-the-eyes note, stretch and spare balloon |
| baking-soda-balloon | all | "soda" for baking soda; "touch the bottle" in Virtual | S3 | Wording fixed |
| magnet-properties | Improvised | Coin claim too broad (only 2017+ New Generation coins are steel) | S2 | Result, why-text and AI summary corrected |
| magnet-properties | Improvised | Flat fridge magnets have no clear poles | S3 | Note in do-poles |
| all six | Improvised, Full Kit | Kit check asked to scan items no shipped model knows | S1 | Only shipped classes count as scannable; "What's in it?" for liquids and powders; "Tick it by hand" rows (P8-208 to P8-210) |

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

| Lesson | Material | Tier · class | Tested how |
|---|---|---|---|
| refraction-water | cup | a · cup, wine glass, lab_beaker | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| refraction-water | water | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| refraction-water | pencil | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| refraction-water | coin | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| refraction-water | bowl | a · bowl | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| refraction-water | flashlight | a · cell phone | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | container | a · cup, wine glass, lab_beaker | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | extract | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | acid1 | a · orange | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | acid2 | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | neutral | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | base1 | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | base2 | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | stirrer | a · spoon | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| red-cabbage-ph | card | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | cups | a · cup, wine glass, lab_beaker | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | sand | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | salt | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | water | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | cloth | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | funnel | a · lab_funnel | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| separating-mixtures | spoon | a · spoon | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | cups | a · cup, wine glass, lab_beaker | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | iodine | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | rice | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | kamote | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | water | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | sugar | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| starch-iodine-test | spoon | a · spoon | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | bottle | a · bottle | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | soda | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | vinegar | b · What's in it? | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | balloon | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | spoon | a · spoon | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| baking-soda-balloon | funnel | a · lab_funnel | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | magnet | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | clips | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | coins | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | spoon | a · spoon | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | plastic-spoon | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | pencil | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | cloth | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |
| magnet-properties | foil | hand | unit: `scanRoute.test.ts`; kit check: `KitCheck.test.tsx` |

### Tier c (✂)

- Data: Open Images V7 (annotations CC BY 4.0, images CC BY 2.0 per image), COCO (none of these classes), Roboflow Universe (CC BY 4.0 sets). Images with people are dropped (`label_map.yaml` → `people`). At most 500 images per class and 1.5 GB in all; `ml/datasets/` is never committed. Licences and counts go in the data report below and in `CREDITS.md`.
- Synthetic images from `apps/web/scripts/synth-render.ts`.
- Fine-tune with `ml/train.py` from the pretrained weights; compare with `ml/compare.py` on today's cases plus a small held-out set of the new classes.
- CPU only before Dec 10: the v1 run (10 epochs) lost to today's pair on Full Kit stills (74.7% vs 96.7%). Expect the new candidate to ship behind a setting; a GPU run and classroom photos are follow-ups.
- Coin circle check (P8-221): only if tests show few false positives (< 5% on round non-coins).

### Data report

| Class | Source | Licence | Images | Boxes |
|---|---|---|---|---|
| coin | Open Images V7 train (`fetch_openimages.py --only coin,flashlight --train`) | Annotations CC BY 4.0; images CC BY 2.0, credited per image in `source.csv` | 492 (+8 held out) | 1,010 |
| flashlight | Open Images V7 train (same run) | Same | 65 (+8 held out) | 96 |
| pencil | None used: Open Images has only "Pencil case"; LVIS v1 (`fetch_lvis.py`) found 16 images | | 0 | 0 |
| paper clip | None used: no Open Images class; LVIS "clip" (which also covers binder and bag clips) found 5 | | 0 | 0 |
| magnet | None used: no Open Images class; LVIS found 27 | | 0 | 0 |

LVIS also found 2 flashlight images. Its counts are too thin to train on, and reading its 1.2 GB annotation file needs more memory than this machine has, so the LVIS part was not merged.

191 candidate images were dropped for showing people. The merged set (`ml/datasets/sinag-v2`, never committed) has coin in 510 training and 88 validation images and flashlight in 80 and 3 (phone-like copies included), next to every v1 class.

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

- **P8-211** done: `e2e/scan-fixtures.e2e.ts` runs the kit check for refraction, starch, balloon and magnet in Improvised with recorded boxes (`e2e/fixtures/detections/`) through a test-only stand-in for the detector worker (`fixtureWorker.ts`, only in builds with `VITE_E2E_DETECTIONS=true`; `check:flags` fails if the default build carries it).
- **P8-216** done at the rules level: `e2e/demo.e2e.ts` runs each Virtual demo path in Quirky (the same `simple` backend physics-off uses), Realistic and Buttons, and the vessel states after every step must match. The mat under stage light and the camera-blocked recovery still need a real phone.
- **P8-217** done: `features/rules/handOnly.test.ts` walks every Improvised lesson with hand ticks and no camera, and every step passes; no Improvised check reads a colour. Iodine's stain note now says to use a tray.
- Red cabbage in Virtual: extract is still offered only on prep-extract, on purpose. Offering it on every colour step would make it the first (default) source there, so a stage demo would pour extract unless someone re-picks the bottle, and reordering the sources would move the bench layout. The demo starts with every cup filled. Separating mixtures now has a dish (saucer or small plate, ticked by hand, bowl as its substitute).
- **P8-219** data: coin and flashlight from Open Images (report above). Pencil, paper clip and magnet have no data yet: LVIS needs a machine with more memory, or classroom photos. **P8-220** done, not shipped: a 15-epoch CPU run (`ml/runs/v2`, 2 h 40 min) on the merged set; results below. **P8-221** coin circle check: cut. A coin class in the detector covers the same need, and the spike was never run, so there is no false-positive rate to report.
- **P8-228** done: supabase-js now loads on first use (`loadSupabase()` in `lib/backend.ts`). Start-up JS went from 350.3 to 295.4 KB gzipped (−54.9 KB), with or without a project configured. Auth, sync and class logic are unchanged, and the learner-account, solo-AI and Teacher e2e pass on the fake-Supabase build.

- **P8-220 result** (`ml/compare.py --name v2 --holdout`, report in `ml/datasets/scan-eval/results/compare-v2.md`, not committed):

  | | Today's pair | v2 |
  |---|---|---|
  | Full Kit stills, count exactly right | 96.7% | 77.3% |
  | Full Kit stills, recall / precision | 97.9% / 97.6% | 71.9% / 93.9% |
  | Improvised stills, recall / precision | 13.5% / 82.7% | 13.2% / 68.3% |
  | Full Kit pans, count exactly right | 66.7% | 16.7% |
  | Download / CPU per frame | 21.2 MB / 35 ms | 10.6 MB / 27 ms |
  | Tier-c hold-out, coin (19 boxes) | 0% | 89% found, 53% right |
  | Tier-c hold-out, flashlight (17 boxes) | 0% | 71% found, 86% right |

  v2 learns the new items but loses a quarter of the Full Kit recall, like v1 before it. It is **not shipped**, not even behind a setting: an experimental switch would add a model file to `public/models` and a loader path in the lab detector (both Francis's), the day before the cut-off, for a model whose coin calls are wrong half the time. Coin and flashlight stay hand ticks. Next: a GPU run from the v1 weights with more epochs, and classroom photos for pencil, paper clip and magnet.

- Real-phone checks of every demo path, the printed mat at 100% A4 under stage lighting, and offline after one preparation.
- Classroom photos and a GPU run for the new classes.
