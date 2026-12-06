# Module 1: Natural pH Indicator — Red Cabbage

| | |
|---|---|
| **Subject** | Chemistry |
| **Grade levels** | Grade 7 (primary); Grade 10 (review/extension) |
| **Duration** | 45–60 minutes (extract prepared beforehand) |
| **Modes** | Improvised (main) · Full Kit (standard equipment, when present) · Virtual |
| **Group size** | 3–6 learners, one phone |
| **Status** | MVP module (built for the hackathon) |

> Related: [LESSON-SPEC](../LESSON-SPEC.md) · [COMPUTER-VISION §5](../COMPUTER-VISION.md#5-color-reading-ph) · [ASSESSMENT](../ASSESSMENT.md)

---

## 1. Why this experiment

- **Safe:** it uses household materials that students handle every day.
- **Cheap:** a quarter of a red cabbage and a few kitchen items, under ₱150 for a whole class (estimate).
- **Visual:** strong color changes are easy for students to see and for the camera to verify.
- **Curriculum-aligned:** natural indicators and acids/bases appear in Grade 7 and Grade 10 science (see §3).

## 2. Learning objectives

By the end of the lesson, students should be able to:

1. Prepare a natural indicator from red cabbage (with teacher help for hot water).
2. Predict and observe the color of the indicator in acidic, neutral, and basic household solutions.
3. Classify household solutions as **acidic**, **neutral**, or **basic** using the color chart.
4. Arrange the solutions in order of increasing pH.
5. Follow safe laboratory procedures throughout.

## 3. Curriculum alignment

| Framework | Grade / Quarter | Competency | Note |
|-----------|-----------------|------------|------|
| K to 12 (MELC-era) | Grade 7 | **S7MT-Ii-6**: Investigate properties of acidic and basic mixtures using natural indicators [R12] | Code from DepEd LR portal |
| MATATAG | Grade 7, Q1 | Identify solutions found at home and in school that react with an indicator [R11] | Verify the exact wording against the official curriculum guide |
| MATATAG | Grade 10, Q3 | Learners explain that there are different indicators for classifying substances as acids, bases, or salts [R11] | Verify |

## 4. Background science (for students and the AI Lab Guide)

- Red cabbage contains **anthocyanins**, pigments that change color depending on how acidic or basic a solution is.
- **Acids** (like calamansi juice and vinegar) turn the indicator **pink to red**.
- **Neutral** solutions (like clean water) keep it **purple**.
- **Bases** (like baking soda solution and soap) turn it **blue, green, or even yellow** for strong bases.
- The color shows an approximate **pH range**, not an exact number. Exact colors depend on how strong the extract is [R23][R24][R25].

## 5. Materials by mode

| Role (lesson material ID) | Standard equipment | Improvised | Virtual | Qty | Est. cost (PHP) |
|---------------------------|----------|------------|---------|-----|-----------------|
| `indicator` Red cabbage extract | Extract in a beaker | Extract in a cup/jar | 3D jar | ~250 mL | 40 (¼ head cabbage) |
| `container` | Beakers or test tubes in a rack | Clear plastic cups labelled A–E | 3D cups | 5 | 25 |
| `transfer_tool` | Dropper / pipette | Teaspoon or straw | 3D dropper | 1–2 | 5 |
| `acid_source_1` | Calamansi juice | Calamansi juice | Virtual calamansi | 3–4 pcs | 20 |
| `acid_source_2` | Vinegar | Vinegar (cane/coconut) | Virtual vinegar | 2 tbsp | 10 |
| `neutral` | Distilled water | Clean drinking water | Virtual water | 2 tbsp | 0 |
| `base_source_1` | Baking soda solution | Baking soda + water | Virtual baking soda | 1 tsp | 10 |
| `base_source_2` | Laundry soap solution | Laundry powder (a pinch) or a rub of laundry bar soap + water | Virtual soap | small amount | 10 |
| `reference_card` | Printed LAB-ot card | Printed card (or plain white bond paper) | — | 1 | 2 (print) |
| `labels` | Marker + masking tape | Marker + masking tape | — | — | 10 |

> **Not allowed:** bleach, toilet/drain cleaners, muriatic acid, or any product labelled "corrosive" or "poison". The app has a **blocking safety rule**: the group must confirm no bleach is on the table, and the step is blocked if a bleach bottle is detected (once the custom model has that class; the v0 model warns on any bottle that might be one).

## 6. Preparation (before class — teacher)

1. Chop or grate ¼ head of red cabbage.
2. **Teacher only:** pour hot (not boiling) water over it until just covered. Steep 15–30 minutes until the water is deep purple and cooled to room temperature [R24].
3. Strain into a clean jar. Keep it covered. It keeps for about a day at room temperature, or longer in a fridge.
4. Prepare the base solutions: 1 tsp baking soda in ½ cup water; a pinch of laundry powder (or a rub of laundry bar soap) in ½ cup water. Mild dish liquid is nearly neutral and may only turn the indicator blue.
5. Print one reference card per group (or use plain white bond paper).

## 7. Procedure (student steps in the app)

**Stage 1 — Prepare**

| Step | Instruction | Camera / rule checks | Safety |
|------|-------------|----------------------|--------|
| P1 | Label 5 cups A–E and place them on the reference card slots. | `count(container) ≥ 5`, `present(reference_card)` | — |
| P2 | Pour the same amount of cabbage extract (about 3 tablespoons) into each cup. | `color_in(cupA..E, purple)` | Do not taste |
| P3 | Gather the five test liquids. | `present` checks or manual confirm; missing → documented substitute (Improvised) or Virtual mode | No bleach (blocking) |

**Stage 2 — Predict**

| Step | Instruction | Input |
|------|-------------|-------|
| PR1 | Predict the color of each cup after adding: A calamansi, B vinegar, C water, D baking soda, E soap. | Color choice per cup |

**Stage 3 — Do**

| Step | Instruction | Expected result | Checks |
|------|-------------|-----------------|--------|
| D1 | Add 1 teaspoon of calamansi juice (about 2 squeezed calamansi) to cup A. Swirl gently. | Pink-red | `color_in(cupA, [red, red_pink])` |
| D2 | Add 1 teaspoon of vinegar to cup B. Swirl gently. | Pink-red | `color_in(cupB, [red, red_pink])` |
| D3 | Add 1 teaspoon of clean water to cup C. Swirl gently. | Stays purple | `color_in(cupC, [purple, violet, blue])` |
| D4 | Add 1 teaspoon of baking soda solution to cup D. Swirl gently. | Blue | `color_in(cupD, [blue, blue_green, green])` |
| D5 | Add 1 teaspoon of laundry soap solution to cup E. Swirl gently. | Blue-green to green | `ack(eyes)`, `color_in(cupE, [blue, blue_green, green])` |

Each step shows a safety acknowledgement before it, then a prediction comparison after it.

**Stage 4 — Observe**

| Step | Instruction |
|------|-------------|
| O1 | Hold the phone steady over all five cups and tap **Read colors**. The app records each cup's color and pH range. |
| O2 | Compare your predictions with the results. Which surprised you? |

**Stage 5 — Explain**

| # | Reflection question | Type |
|---|---------------------|------|
| E1 | Arrange cups A–E from most acidic to most basic. | Ordering (auto-checked) |
| E2 | Which household liquids are acids? Which are bases? | Multiple select |
| E3 | Why do you think water did not change the color? | Short answer (teacher-reviewed; AI Lab Guide gives feedback but no answer) |
| E4 (G10) | Name another natural indicator you could find at home. | Short answer |

## 8. Expected results and color table

| Cup | Liquid | Typical pH (approx.) | Expected indicator color | Class |
|-----|--------|----------------------|--------------------------|-------|
| A | Calamansi juice | ~2–3 [R26] | Red to pink-red | Acidic |
| B | Vinegar | ~2.5–3 [R27] | Pink-red | Acidic |
| C | Water | ~7 | Purple (unchanged) | Neutral |
| D | Baking soda solution | ~8 | Blue | Basic (weak) |
| E | Laundry soap solution | ~10 (varies by brand) | Blue-green to green | Basic |

**Reference color bands** (used by the color reader; Lab values are calibrated with our own extract):

| Label | Approx. pH range | Typical color |
|-------|------------------|---------------|
| `red` | 1–2 | Red |
| `red_pink` | 3–4 | Pink-red |
| `violet` | 5–6 | Violet |
| `purple` | 7 | Purple |
| `blue` | 8 | Blue |
| `blue_green` | 9–10 | Blue-green |
| `green` | 11–12 | Green |
| `yellow` | 13–14 | Yellow (strong base — **not** used with students) |

Sources disagree slightly on the exact pH for each color [R23][R24][R25]. The app therefore reports **ranges** and the words "acidic / neutral / basic".

## 9. Safety

| Hazard | Control | Enforced in app |
|--------|---------|-----------------|
| Hot water during extract prep | Teacher only; prepare before class | `teacherOnly` step |
| Tasting solutions | "Never taste" acknowledgement | `ack` rule |
| Eye splash (soap, vinegar) | Swirl gently; goggles recommended; rinse with water if splashed | Safety card |
| Mixing cleaners | Only listed liquids; **no bleach** (bleach + acid releases chlorine gas) [R28] | `absent(bleach_bottle)` blocking rule |
| Spills / slipping | Wipe spills immediately | Safety card |
| Glass breakage (Standard equipment) | Use plastic cups where possible | Safety card |

## 10. Virtual Mode behavior

- Five virtual cups appear on the desk (or in a 3D view) with purple extract.
- Students drag a virtual dropper from each liquid source into a cup. The liquid color animates to the result from §8.
- Predictions, safety acknowledgements, observations, and reflections work the same way as in the other modes.
- **Virtual mode only:** virtual liquids and their simulated observations (marked "virtual") belong to Virtual mode. In Full Kit or Improvised a missing liquid is confirmed by hand or, in Improvised, covered by a documented substitute; it is never added virtually over a real cup (P5-13).

## 11. AI Lab Guide notes for this lesson

- **Key concepts:** acid, base, neutral, indicator, anthocyanin, pH scale.
- **Common misconceptions:**
  - "All acids are dangerous" (calamansi is an acid we eat).
  - "The color change means the cabbage was destroyed."
  - "Water is basic/acidic because it changed slightly" (tap water can vary a little).
- **Guiding questions bank:**
  - "Which cups look similar? What do those liquids have in common?"
  - "What do you notice about how sour calamansi and vinegar taste? (Remember: we don't taste in lab!)"
  - "If you added more baking soda, what might happen to the color?"

## 12. Assessment emphasis

| Criterion | Lesson-specific evidence |
|-----------|-------------------------|
| Safety | Acknowledged "no taste", "no bleach", and spill notes; no forbidden items |
| Procedure | Cups labelled, equal extract amounts, liquids added to the correct cups |
| Prediction | All five predictions made before each step |
| Observation | All five colors recorded with the reference card |
| Explanation | Correct ordering (E1), correct classification (E2) |

## 13. Extensions

- Test other liquids that are safe at home: soft drinks, tomato juice, milk, and toothpaste solution.
- Make **indicator paper** by soaking strips of bond paper in the extract and drying them.
- Compare with other natural indicators: turmeric (luyang dilaw), and gumamela (hibiscus) or other colored flowers.
