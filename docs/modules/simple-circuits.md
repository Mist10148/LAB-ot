# Module 2: Simple Electric Circuits

| | |
|---|---|
| **Subject** | Physics |
| **Grade levels** | Grade 5 (primary); Grade 9 (series/parallel extension) |
| **Duration** | 45–60 minutes |
| **Modes** | Improvised · Virtual (circuit board) · standard equipment recognized when present · Paper (possible later extension, FR-65) |
| **Group size** | 3–6 learners, one phone |
| **Status** | **Built** (December 2026): `lessons/simple-circuits/lesson.json`, the DC solver `features/circuits/mna.ts` and the tap-to-build circuit board. Paper Mode centers on chemistry setups; drawn circuits are a possible later extension. |

> Related: [COMPUTER-VISION §6](../COMPUTER-VISION.md#6-paper-mode-chemistry-setups-optional-and-off-by-default) · [LESSON-SPEC](../LESSON-SPEC.md) · PRD FR-63–FR-65

---

## 1. Why this experiment

- Circuits are a core physics topic, and the components are easy to recognize.
- Drawn circuits could later join **Paper Mode** (FR-65), which starts with chemistry setups: students *draw* a circuit and watch it work. The circuit board built for Virtual Mode would be the offline fallback.
- Improvised versions (fruit cells, foil wires) work without a lab.

## 2. Learning objectives

1. Assemble and draw a simple circuit with a cell, wires, a switch, and a bulb or LED.
2. Explain why a circuit must be **closed** for current to flow.
3. Identify materials that **conduct** electricity and materials that do not.
4. (Grade 9) Compare **series** and **parallel** connections of bulbs.

## 3. Curriculum alignment

| Framework | Grade / Quarter | Competency | Note |
|-----------|-----------------|------------|------|
| MATATAG | Grade 5, Q3 | Assemble and draw a simple circuit using batteries, wires, switch, and bulb and/or toy motor or buzzer [R11] | Verify wording |
| MATATAG | Grade 5, Q3 | Design and construct a simple electrical circuit to identify what materials will conduct electricity [R11] | Verify wording |
| MATATAG | Grade 9, Q1 | Assemble series and parallel circuits… infer the relationship among current, voltage, and resistance [R11] | Verify wording |

## 4. Materials by mode

| Role | Standard equipment | Improvised | Paper | Virtual |
|------|----------|------------|-------|---------|
| Power source | AA cells + holder | AA cells, or **fruit cells** (calamansi/lemon with copper + zinc/galvanized nail) | Drawn cell symbol | 3D cell |
| Conductor | Insulated wires with clips | **Aluminium foil strips** (taped), wires from old chargers (stripped by teacher) | Drawn lines on grid | 3D wires |
| Load | Flashlight bulb in holder, LED | LED (low current), small buzzer | Drawn bulb/LED symbol | 3D bulb |
| Switch | Switch | Paper clip across two foil strips taped to cardboard | Drawn switch symbol | 3D switch |
| Test materials (conductors) | Coin, eraser, nail, plastic, pencil lead | Same | — | Virtual items |
| Paper template | — | — | **Printed LAB-ot grid sheet** with ArUco corners | — |

### 4.1 Fruit cells: what to expect

- One lemon-type cell (copper + zinc electrodes) gives about **0.9 V** and very little current (about 1 mA or less) [R29].
- Lighting an LED usually needs **about 4 cells in series** (about 2.5–3 V), and even then the glow is **dim** [R30]. A flashlight bulb will **not** light from fruit cells.
- Calamansi cells are expected to behave like lemon cells (unverified, so measure in class).
- The app's prediction step teaches this honestly: *"Will one calamansi light the LED?"*

## 5. Procedure (summary)

**Prepare.** Scan the components (Standard equipment or Improvised) or print the grid sheet (Paper).

**Predict.** "Will the bulb light if the switch is open? Closed?" and "Which of these materials will let the bulb light?"

**Do.**

| Step | Instruction | Checks |
|------|-------------|--------|
| D1 | Build or draw a circuit: cell → switch → bulb → back to cell. | Standard equipment/Improvised: `present(cell, wire, bulb, switch)`. Paper: netlist has a closed loop through the load |
| D2 | Close the switch. | Standard equipment: bulb lit (brightness check in region) or self-report. Paper: the simulation shows the bulb lit |
| D3 | Open the switch. What happens? | Self-report / simulation |
| D4 | Replace one wire with a test material (coin, eraser, nail, plastic). Record whether the bulb lights. | Observation table |
| D5 (G9) | Add a second bulb in **series**, then in **parallel**. Compare brightness. | Paper: solver currents; Standard equipment: self-report + photo |

**Observe.** Fill in the conductor/insulator table, and compare series and parallel brightness.

**Explain.** Why must the circuit be closed? Why is a metal a conductor? (G9) Why are bulbs dimmer in series?

## 6. Paper Mode flow for circuits (possible later extension)

> Not part of the hackathon build. Paper Mode itself centers on chemistry setups ([COMPUTER-VISION §6](../COMPUTER-VISION.md#6-paper-mode-chemistry-setups-optional-and-off-by-default)); this flow describes how drawn circuits could follow later. What is built: step 7 below (the tap-to-build board) and the solver in §6.1, used by the lesson's Virtual Mode. In the built lesson, each circuit step has a goal (`bench.circuit`: closed, open, test, series) that the solver checks, and Improvised Mode uses self-report checks because the detector has no circuit classes yet (P7-09).

1. The student draws on the **grid sheet**: component symbols sit between grid dots, and wires follow grid lines.
2. The student taps **Scan drawing**. The app finds the four corner markers, straightens the page, and sends the cropped image to the vision AI. The AI returns a JSON netlist.
3. The app shows the **recognized circuit** as a clean diagram. The student checks it and taps any component to fix its type or connections.
4. The **DC solver** computes node voltages and branch currents.
5. **AR overlay** on the paper: the bulb glows (brightness ∝ power), arrows show current, and an open switch shows "no current".
6. **Errors explained:** an open circuit ("The path is broken here") or a **short circuit** ("Current skips the bulb, and the cell would get hot!").
7. **Offline:** students build the netlist by tapping components onto a digital grid that matches their drawing.

### 6.1 Solver model (simplified)

| Component | Model |
|-----------|-------|
| Cell / battery | Ideal voltage source (1.5 V per AA; 0.9 V per fruit cell) with small internal resistance (fruit cell: high internal resistance) |
| Wire | 0 Ω (tiny resistance for numerical stability) |
| Bulb | Resistor (~10 Ω for a flashlight bulb) |
| LED | Red LED as a piecewise-linear diode (built, P7-06): off (open) below 1.8 V forward or when backwards; on as 1.8 V + 20 Ω. One AA stays dark, two in series glow. The board warns when an LED is backwards, needs more voltage, or would take more than 30 mA without a resistor. The solver iterates each LED's on/off state until it is consistent. |
| Switch | 0 Ω when closed; open = removed |
| Test material | Conductor = 0 Ω; insulator = open |

## 7. Safety

| Hazard | Control |
|--------|---------|
| Mains electricity | **Never** use wall outlets or chargers plugged in. Only cells/batteries. Shown on every step card. |
| Short circuit heating (foil across a battery) | Warn before the step; "do not hold foil across the battery ends"; the app flags shorts in Paper/Virtual mode |
| Sharp nails, stripped wires | Teacher prepares stripped wires; handle nails carefully |
| Damaged or leaking batteries | Do not use; tell the teacher |
| Fruit after use | Do not eat fruit used as cells (metal electrodes) |

## 8. Assessment emphasis

| Criterion | Evidence |
|-----------|----------|
| Safety | No-mains acknowledgement; short-circuit warning acknowledged |
| Procedure | Closed loop built; switch tested in both states |
| Prediction | Predictions before switching and before conductor tests |
| Observation | Conductor/insulator table filled |
| Explanation | Closed-circuit explanation; series vs parallel (G9) |
