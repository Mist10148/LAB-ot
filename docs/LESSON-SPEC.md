# Lesson Specification

Every experiment in LAB-ot is a **lesson file**: a versioned JSON document. A lesson defines materials, steps, rule checks, predictions, safety notes, hints, and curriculum links for **all modes and languages**. The app is a lesson *player*. Adding a new experiment means writing data, not code.

> Related: [ARCHITECTURE](ARCHITECTURE.md) · [modules/red-cabbage-ph.md](modules/red-cabbage-ph.md) · [ASSESSMENT](ASSESSMENT.md) · PRD FR-01–FR-06, FR-80–FR-84

---

## 1. Lesson structure

Every lesson follows the same five **stages**, so students learn one routine:

| Stage | Purpose | Typical content |
|-------|---------|-----------------|
| **Prepare** | Gather and recognize materials | Materials check, material scan, documented substitutes (Improvised) |
| **Predict** | Commit to an expectation | Multiple choice or color pick |
| **Do** | Perform steps with checks | Step cards, "Check my step", safety acknowledgements |
| **Observe** | Record what happened | Color readings, comparison with prediction |
| **Explain** | Make sense of results | Reflection questions, summary |

## 2. File layout

```
lessons/
├─ schema/lesson.schema.json        # JSON Schema (validated in CI)
├─ materials.json                   # material ontology (ids, detector classes, substitutes)
├─ catalog.json                     # Experiment Finder catalog (27 experiments)
├─ missions.json                    # Challenge Mode mission path
├─ minigames.json                   # Safe or Not? and Colour Detective data
├─ almanac.json                     # Lab Almanac facts
├─ hazards.json                     # forbidden products and never-mix pairs
├─ red-cabbage-ph/lesson.json       # the seven guided lessons
├─ baking-soda-balloon/lesson.json
├─ solubility-rate/lesson.json
├─ separating-mixtures/lesson.json
├─ magnet-properties/lesson.json
├─ refraction-water/lesson.json
└─ simple-circuits/lesson.json
```

Step illustrations are drawn in code (`StepIllustration`, one per stage) and the 3D bench is procedural, so lessons need no `media/` folder today. The `image`, `virtual.model` and narration `audio/` fields below are supported by the format for future original artwork and pre-recorded clips.

## 3. Top-level fields

```jsonc
{
  "id": "red-cabbage-ph",            // stable slug
  "version": 1,                       // bump on any change
  "title": { "en": "...", "fil": "..." },
  "subject": "chemistry",             // chemistry | physics | biology
  "gradeLevels": [7, 10],
  "durationMinutes": 45,
  "competencies": [ /* §4 */ ],
  "modes": ["full_kit", "improvised", "virtual"],   // supported modes
  "materials": [ /* §5 */ ],
  "colorTable": [ /* §8, optional */ ],
  "stages": [ /* §6 */ ],
  "safety": { /* §9 */ },
  "aiTeacher": { /* §10 */ },
  "kitGuide": [ /* §11 */ ],
  "challenges": [ /* §14, optional: bug hunts for Challenge Mode */ ]
}
```

All user-facing text is a **localized string** object: `{ "en": "...", "fil": "..." }`. English is required; when Filipino is missing, the player falls back to `en`.

## 4. Competencies

```json
"competencies": [
  {
    "framework": "MATATAG",
    "grade": 7,
    "quarter": 1,
    "text": "Identify solutions found at home and in school that react with an indicator (verify wording)",
    "code": null
  },
  {
    "framework": "K12-MELC",
    "grade": 7,
    "code": "S7MT-Ii-6",
    "text": "Investigate properties of acidic and basic mixtures using natural indicators"
  }
]
```

## 5. Materials

Each material describes **what role it plays** and how each mode provides it.

```json
{
  "id": "container",
  "materialIds": ["container_clear"],
  "name": { "en": "Container (beaker)", "fil": "Lalagyan (beaker)" },
  "quantity": 5,
  "required": true,
  "byMode": {
    "full_kit":   { "detectClasses": ["beaker", "test_tube"] },
    "improvised": { "detectClasses": ["cup_clear"], "label": { "en": "Cup → beaker" } },
    "virtual":    { "model": "media/beaker.glb" }
  },
  "substitutes": [
    { "en": "Clear plastic cup", "fil": "Malinaw na plastik na baso" },
    { "en": "Clear drinking glass" }
  ],
  "virtualFallback": "media/cup.glb",
  "estimatedCostPHP": 10
}
```

| Field | Meaning |
|-------|---------|
| `materialIds` | One or more generic IDs from the shared ontology `lessons/materials.json` that satisfy this material. The Experiment Finder and the detector mapping use these IDs (see [EXPERIMENT-FINDER §3](EXPERIMENT-FINDER.md#3-material-ontology)) |
| `required` | If true, the lesson cannot proceed without it: confirmed physically (Full Kit), confirmed or covered by an accepted documented substitute (Improvised), or virtual (Virtual mode only) |
| `byMode.*.detectClasses` | Detector classes that satisfy this material in that mode |
| `substitutes` | Suggestions shown when the material is missing (Improvised only; the app offers documented substitutes from the catalog and material data). A substitute or material marked with `supervision` in the data makes the step wait for an adult |
| `virtualFallback` | 3D model used for this material in **Virtual mode**. Physical modes never show it in place of a missing item |
| `estimatedCostPHP` | For the printable kit guide |

**What the scan can see.** A material counts as scannable only when one of its `detectClasses` (in `lessons/materials.json`) is a class of a model the app ships (`features/detection/shippedLabels.ts`). Liquids and powders carry `containedIn` instead (for example `["cup", "bowl", "bottle"]`): when the group confirms one of those containers, the kit check asks "What's in it?" and logs the answer as a group confirmation, never as a detection. Anything else gets a "Tick it by hand" row. The validator checks that every `containedIn` class is some material's detect class.

## 6. Stages and steps

```json
{
  "stage": "do",
  "steps": [
    {
      "id": "add-acid",
      "title": { "en": "Add calamansi juice to cup A" },
      "instruction": { "en": "Squeeze 10 drops of calamansi juice into cup A. Swirl gently." },
      "image": "media/add-acid.webp",
      "materials": ["container", "acid_source", "indicator"],
      "prediction": "predict-acid",
      "safetyNotes": ["no-taste", "wipe-spills"],
      "checks": [ /* §7 */ ],
      "result": { "regions": { "cupA": "red_pink" } },
      "offlineHints": { /* see AI-LAB-GUIDE §8 */ },
      "teacherOnly": false,
      "evidencePhoto": false,
      "bench": { "inflates": true }
    }
  ]
}
```

### 6.1 Predictions

```json
"predictions": [
  {
    "id": "predict-acid",
    "type": "color_choice",
    "prompt": { "en": "What color will cup A turn after adding calamansi?" },
    "options": ["red_pink", "purple", "blue", "green", "yellow"],
    "answer": "red_pink",
    "explain": { "en": "Acids turn red-cabbage indicator pink to red." }
  }
]
```

> `answer` and `explain` are **never sent to the AI Lab Guide** (see [AI-LAB-GUIDE §4](AI-LAB-GUIDE.md#4-context-payload)).

Optional step fields added for the player:

| Field | Meaning |
|-------|---------|
| `image` | Path of a step illustration (shown next to the instruction when present) |
| `bench` | Hints for the virtual bench. `{ "inflates": true }` marks the step whose virtual action inflates the balloon (non-colour lessons) |

## 7. Rule checks

Rules are small, declarative tests that the rule engine evaluates on **Check my step**.

| Rule type | Parameters | Passes when |
|-----------|-----------|-------------|
| `present` | `material`, `minConfidence?` | Material is confirmed (detected, manually confirmed, or virtual) |
| `count` | `material`, `min`, `max?` | Median detected count is in range |
| `absent` | `detectClass` | A forbidden item is **not** present (e.g. bleach bottle) |
| `color_in` | `region`, `labels[]` | Corrected color reading matches one of the labels |
| `color_changed` | `region`, `from` | Color differs from the previous reading by ΔE > threshold |
| `order` | `before`, `after` | Step `before` was completed before step `after` |
| `ack` | `safetyNote` | Student acknowledged the safety note |
| `self_report` | `question` | Student confirms (with optional photo) |

```json
"checks": [
  { "id": "cupA-present", "type": "present", "material": "container",
    "fail": { "en": "I can't see the cups. Move the phone back a little." } },
  { "id": "cupA-color-acidic", "type": "color_in", "region": "cupA",
    "labels": ["red_pink", "pink"],
    "fail": { "en": "Cup A is not pink yet. Did you add enough juice?" } },
  { "id": "no-bleach", "type": "absent", "detectClass": "bleach_bottle",
    "severity": "unsafe",
    "fail": { "en": "Stop! Bleach is not allowed. Call your teacher." } }
]
```

**Evaluation order:** `severity: "unsafe"` rules first → all others. Result:

- any unsafe rule fails → **Unsafe** (blocks the step)
- any other rule fails → **Not yet** (shows the first failed message and offers a hint)
- all rules pass → **Correct**

## 8. Color table (for color-based lessons)

```json
"colorTable": [
  { "label": "red",       "phRange": "1-2",   "lab": [45, 60, 25],  "name": { "en": "Red" } },
  { "label": "red_pink",  "phRange": "2-4",   "lab": [55, 50, 5],   "name": { "en": "Pink-red" } },
  { "label": "purple",    "phRange": "5-7",   "lab": [40, 30, -25], "name": { "en": "Purple" } }
]
```

The Lab values above are **placeholders**. They are replaced by calibrated values measured from our own extract (see [COMPUTER-VISION §5.3](COMPUTER-VISION.md#53-reference-colors)).

## 9. Safety

```json
"safety": {
  "notes": {
    "no-taste":    { "en": "Never taste or drink any solution.", "icon": "no-mouth" },
    "wipe-spills": { "en": "Wipe spills right away.", "icon": "spill" },
    "hot-water":   { "en": "Only the teacher handles hot water.", "icon": "hot", "teacherOnly": true }
  },
  "forbidden": [
    { "detectClass": "bleach_bottle", "reason": { "en": "Bleach with acids releases toxic chlorine gas." } }
  ],
  "ppe": ["goggles_recommended"]
}
```

## 10. AI Lab Guide options

```json
"aiTeacher": {
  "defaultHintLevel": "balanced",
  "allowVoice": true,
  "topicSummary": "Natural acid-base indicator using anthocyanin from red cabbage",
  "keyConcepts": ["acid", "base", "neutral", "indicator", "pH scale"],
  "misconceptions": [
    "All acids are dangerous",
    "Color change means a new substance is always formed"
  ]
}
```

These options help the AI Lab Guide stay on topic. Teachers can override `defaultHintLevel` and `allowVoice` when assigning the lesson.

## 11. Kit guide

```json
"kitGuide": [
  { "item": { "en": "Red cabbage (1/4 head)" }, "estimatedCostPHP": 40, "where": { "en": "Market" } },
  { "item": { "en": "Clear plastic cups (5)" }, "estimatedCostPHP": 25, "where": { "en": "Sari-sari store" } }
]
```

Prices are **estimates** and should be updated per locality.

## 12. Catalog entries (Experiment Finder)

Every experiment, with or without a full lesson, has an entry in `lessons/catalog.json`:

```json
{
  "id": "baking-soda-balloon",
  "title": { "en": "Baking soda balloon", "fil": "Lobo ng baking soda" },
  "subject": "chemistry",
  "grades": [6, 10],
  "safety": "S1",
  "required": ["bottle", "baking_soda", "vinegar", "balloon", "spoon"],
  "optional": ["funnel"],
  "competency": { "en": "Describe the indicators of a chemical reaction such as the release of gas (G10 Q3)" },
  "summary": { "en": "Mix baking soda and vinegar in a bottle and watch the gas inflate a balloon." },
  "hasLesson": true
}
```

`required` and `optional` contain **material IDs** from `lessons/materials.json`. The Finder scores entries as described in [EXPERIMENT-FINDER §4](EXPERIMENT-FINDER.md#4-scoring-explainable).

## 13. Validation and authoring

- `lessons/schema/lesson.schema.json` is the source of truth. CI validates every `lesson.json` against it with Ajv.
- Additional lint rules:
  - Every `checks[].fail` and every user-facing string has an `en` value.
  - Every material in `materials` has `byMode` for every mode listed in `modes`.
  - Every `prediction` referenced by a step exists.
  - Every safety note referenced by a step exists.
- **Paper Mode is not a mode value.** `modes` lists only `full_kit`, `improvised` and `virtual`. Paper Mode is an optional pathway inside `virtual`, offered only for lessons listed in `PAPER_LESSON_IDS` (`apps/web/src/features/paper/lessons.ts`) that also have a setup model in `PAPER_SETUPS` (`supabase/functions/_shared/paper-setups.ts`); today that is separating-mixtures only (P5-14). A lesson with Virtual but no bench (no `virtual` block, no colour guide and no circuit steps) runs Virtual as plain steps that show each step's `result.text`; every built lesson with Virtual now has a bench or the circuit board.
- Further checks in `scripts/validate-lessons.mjs`: duplicate ids, `order` checks that refer to earlier steps, reflection answers that exist, detector classes that the shipped model knows (it warns and the app falls back to a confirmation when a class like `bleach_bottle` is not in the v0 model), catalog/lesson consistency, and every challenge and mission node.
- **Lesson builder (`/builder`, P7-16):** teachers duplicate a built-in lesson (or import a JSON file) and edit its title, summary, minutes, AI options and step text in EN/FIL. Materials, checks and safety notes stay as in the original. Custom lessons get a `custom-` id, are validated against the same schema at runtime, are saved only on that device (Dexie `lessons`), and can be exported as JSON to share. Because the app's Content-Security-Policy forbids `eval`, the schema is precompiled into a standalone validator (`npm run lessons:validator`, checked for freshness in CI).

## 14. Challenges (bug hunts)

A lesson may include `challenges`: broken setups for Challenge Mode ([ASSESSMENT §7.5](ASSESSMENT.md#75-missions-and-bug-hunts)). The group inspects the scene, taps the item that is wrong and picks the fix.

```jsonc
"challenges": [
  {
    "id": "flat-balloon",
    "title": { "en": "Why won't Paolo's balloon grow?" },
    "story": { "en": "Paolo's group waited, but the balloon stayed flat. Find the three mistakes." },
    "plan":  { "en": "Plan: vinegar in the open bottle · baking soda inside the balloon · …" },
    "scene": [
      { "id": "bottle", "icon": "🍾", "label": { "en": "Bottle" },
        "detail": { "en": "Vinegar inside, cap screwed on tight" } }
      // … items that are fine act as distractors
    ],
    "bugs": [
      {
        "id": "bug-cap",
        "item": "bottle",                                   // a scene item id
        "clue": { "en": "The gas needs a way into the balloon." },   // shown after 2 wrong tries
        "options": [
          { "id": "a", "text": { "en": "Shake the closed bottle harder" } },
          { "id": "b", "text": { "en": "Take the cap off before attaching the balloon" } }
        ],
        "answer": "b",
        "why": { "en": "With the cap on, the gas cannot reach the balloon. Never shake a closed bottle." }
      }
    ]
  }
]
```

Rules: every `bugs[].item` is a scene item, every `answer` is one of its `options`, and a scene has more items than bugs. Planted errors must be **safe to show**: an unsafe item appears only as something to remove, and the `why` text explains the safe practice.

## 15. Mission path

`lessons/missions.json` lists units for the mission path ([ASSESSMENT §7.5](ASSESSMENT.md#75-missions-and-bug-hunts)):

```jsonc
{
  "units": [
    {
      "id": "kitchen-chemistry",
      "title": { "en": "Kitchen Chemistry" },
      "story": { "en": "Barangay San Isidro's science fair is coming…" },
      "nodes": [
        { "id": "m-cabbage", "kind": "lesson", "lessonId": "red-cabbage-ph",
          "story": { "en": "Is calamansi an acid? Make a colour-changing detective potion to find out." } },
        { "id": "m-cabbage-bug", "kind": "bughunt", "lessonId": "red-cabbage-ph",
          "challengeId": "messy-table", "after": ["m-cabbage"] },
        { "id": "m-solubility", "kind": "soon", "catalogId": "solubility-rate", "after": ["m-balloon"] }
      ]
    }
  ]
}
```

A node opens when **any** node in its `after` list is done (default: the node before it), so a unit can branch and groups choose their path. Each node may carry its own short `story`. `soon` nodes point at catalog entries without a full lesson yet and show as "coming soon".

## 16. Virtual bench (`virtual`)

An optional block that says what the virtual bench holds and what each mix makes ([BENCH-ART §1](BENCH-ART.md#1-the-main-rule-chemistry-and-visuals-are-separate)). The rules engine (`features/rules/reactions.ts`) reads it and alone decides every result; the 2D and 3D benches only animate the result it returns.

```jsonc
"virtual": {
  "vessels": {                       // pour targets; a cup keeps its colour-guide region id
    "cupA": { "item": "cup" },
    "bottle": { "item": "bottle", "balloon": true, "label": { "en": "Bottle", "fil": "Bote" } }
  },
  "sources": {                       // keyed by lesson material id
    "extract": { "liquid": "cabbage_extract", "pourMl": 45, "item": "jar" },
    "acid1":   { "liquid": "calamansi", "pourMl": 5, "item": "bottle" }
  },
  "reactions": [
    { "id": "extract+calamansi", "needs": ["cabbage_extract"], "adds": "calamansi",
      "result": "red_pink", "effects": [],
      "timing": { "delayMs": 150, "durationMs": 1200, "settleMs": 400 } }
  ]
}
```

| Field | Meaning |
|---|---|
| `vessels.*.item` | A catalog item ([BENCH-ART §7](BENCH-ART.md#7-real-objects)): `cup`, `dish`, `jar`, `bottle`, `balloon`, `beaker`, `flask` or `testTube`. Its fill line is the most a pour may fill it to: a pour that would overflow is refused ("Cup A is full"). |
| `vessels.*.balloon` | A balloon can go on the mouth and fills when a reaction has the `inflate` effect. When a source with `action: "attach"` puts it there, it shows only from then on; otherwise it is there from the start. |
| `vessels.*.cover` | `{ "kind": "cloth", "fromStep": "<step id>" }`: a cloth over the mouth (a filter), shown from that step on. |
| `vessels.*.start` | `{ liquid, ml }` already in the vessel when the lesson starts. |
| `sources.*` | What one pour adds: a liquid state, its volume in mL (a teaspoon is about 5 mL) and the item it is poured from. Optional `steps` limits which steps offer it, as in the lesson (each red-cabbage liquid only on its own step; gathering pours nothing). A source keyed by a lesson material is offered on every step that lists it; any other key must name its `steps`, and `label` names it on the bench. |
| `sources.*.action` | How it goes in, so the bench shows the right action: `pour` (default; tip a cup or bottle), `spoon` (a spoonful of powder, drawn as falling grains), `drop` (drops from a dropper), `attach` (stretch a balloon over the mouth: what it holds falls in, and the balloon now sits on the vessel) or `stir` (stir what the vessel holds; it changes no amount and marks the vessel stirred until more goes in; the bench draws a button, not a bottle, and a bench check with `"stirred": true` needs it), `sun` (leave the vessel in the sun: adds nothing, only starts a reaction whose `adds` is the source's `liquid`, and is refused when nothing would change). |
| `sources.*.from`, `keep` | Move another vessel's contents instead of a liquid of its own: Cup A poured through the cloth into Cup B (`keep: ["sand"]` stays behind), a little filtrate into a dish (up to `pourMl`), or the filled balloon tipped into the bottle (with `attach`, the vessel leaves the table). Such sources are not drawn as items: the vessel on the bench is what pours. |
| `sources.*.into` | Only these vessels take it (the rice water goes into cup A only); the bench offers no other button, and the engine refuses any other vessel. |
| `reactions[]` | Applies when every liquid in `needs` and the one in `adds` are in the vessel, **in any order**. The most specific match wins, then the reagent there is more of, then the latest pour. `result` is the state the vessel shows: a `colorTable` label or a base liquid. |
| `effects` | Any of `fizz`, `bubbles`, `precipitate` (with `precipitate`: the state of the solid that settles), `inflate` and `evaporate`. They play once, when the reaction first happens. Solids in `SETTLES` (`features/bench/liquids.ts`, sand) are drawn as a layer at the bottom under any liquid. |
| `leaves` | `{ liquid, ml }`: what the vessel holds after the reaction (evaporation leaves only the salt crystals, and the level falls to them). |
| `timing` | `delayMs` before it shows, `durationMs` for the colour fade, fizz or balloon, `settleMs` for bubbles to die down and solids to settle. The benches never hard-code these. |

Liquid states are the lesson's `colorTable` labels plus the base liquids in `features/bench/liquids.ts` (water, vinegar, calamansi, baking-soda solution, soapy water, red-cabbage extract, baking-soda powder, fizzing mixture, cloudy white (`chalk`), sugar water, iodine, iodine–starch, sand, salt, salt water and salt crystals). The validator checks that sources are lesson materials and that every liquid is known; a unit test checks that every state the engine can return has a colour and a name.

**Example: step by step, as in the lesson.** The starch test (`lessons/starch-iodine-test`) starts with empty cups; on the samples step each sample is poured into its own cup (`into`), and on the test step a dropper adds iodine to each cup (`action: "drop"`). Starchy water uses the cloudy white (`chalk`); the reaction with iodine fades slowly to blue-black, and plain or sugar water only take the iodine's amber:

```jsonc
"vessels": { "cupA": { "item": "cup", "label": { "en": "A rice" } },
             "cupD": { "item": "cup", "label": { "en": "D sugar" } } },
"sources": { "rice":   { "liquid": "chalk", "pourMl": 40, "item": "jar", "into": ["cupA"], "steps": ["prep-samples"] },
             "iodine": { "liquid": "iodine", "pourMl": 2, "item": "dropper", "action": "drop", "steps": ["do-drop"] } },
"reactions": [
  { "id": "starch+iodine", "needs": ["chalk"], "adds": "iodine", "result": "iodine_starch",
    "effects": [], "timing": { "delayMs": 300, "durationMs": 4000, "settleMs": 600 } },
  { "id": "sugar+iodine", "needs": ["sugar_water"], "adds": "iodine", "result": "iodine",
    "effects": [], "timing": { "delayMs": 0, "durationMs": 900, "settleMs": 0 } }
]
```

> **Before release, a teacher checks the science and the safety text of every new lesson** (amounts, colours, adult steps, disposal). A lesson whose Filipino fields still hold English placeholders is listed in [FIL-REVIEW](FIL-REVIEW.md).

**Without a `virtual` block**, the engine derives one: colour-guide regions become cups, materials that are liquids become sources, and for an indicator lesson each step's `result.regions` becomes a reaction with the indicator (the indicator alone shows the `neutral` band). Colour always needs the indicator in the cup.

## 17. Demo path (`demo`)

An optional two-minute slice of the lesson for stage demos, opened from the hidden Demo list (Settings → Teaching → Show demo list). The full lesson stays the default and its grading is unchanged. See the [demo runbook](DEMO.md).

```json
"demo": {
  "modes": ["virtual"],
  "steps": ["predict-all", "do-b", "do-d", "explain-all"],
  "predictions": ["pred-B"],
  "reflections": ["refl-acids"],
  "benchStart": { "cupA": { "contents": { "cabbage_extract": 45 }, "state": "purple", "reaction": "extract" } },
  "say": { "en": "…", "fil": "…", "_review": true }
}
```

| Field | Meaning |
|-------|---------|
| `modes` | Modes the demo supports; a subset of the lesson's modes |
| `steps` | Existing step ids, in order. Order checks that point at skipped steps are dropped |
| `predictions`, `reflections` | At most two predictions; each must be asked on a demo step. Other prompts on those steps are hidden |
| `benchStart` | Virtual only: vessels that start filled (contents, state, optional reaction and pours) |
| `say` | The line to say at the result, shown on the Demo list and the demo summary |

A demo run skips the kit check, counts every material as present in physical modes, is never synced (its session id starts with `demo-`), stays out of the dashboard and Challenge, and ends without a score.
