# Process-Based Assessment

Sinag Lab assesses **how** students do an experiment, not only their final answer. This document defines what we record, how we score it, how it maps to DepEd competencies, and how stars (Challenge Mode) come from the same data.

> Related: [DATA-MODEL](DATA-MODEL.md) · [LESSON-SPEC](LESSON-SPEC.md) · PRD FR-24, FR-70–FR-77, FR-90–FR-94

---

## 1. Why process-based?

- Practical science competencies (such as *"investigate properties of acidic and basic mixtures using natural indicators"*) are about doing the procedure correctly and safely, not only knowing the answer [R12].
- One teacher with 8–10 groups cannot observe each group's procedure. Sinag Lab records it automatically.
- Students who **notice and fix their own mistakes** show real understanding. Answer-only grading never sees this.

## 2. Principles

1. **Reward good process.** Safety, prediction, careful observation, and self-correction earn points.
2. **Mistakes are learning.** A failed check that is then fixed is *positive* evidence (self-correction).
3. **Asking for help is fine.** Hints lower the score only slightly. Guessing repeatedly lowers it more.
4. **No penalty for missing materials.** Virtual or substitute materials are never penalized.
5. **Transparent.** Students see their process summary. Teachers see each criterion's evidence.
6. **The teacher decides.** Scores are *suggestions*. The teacher can adjust them before exporting.

## 3. Events we record

| Event type | When | Payload (examples) |
|------------|------|--------------------|
| `session_started` | Lesson opened | `mode`, `language` |
| `material_detected` | A material is confirmed | `materialId`, `source` (`detected` / `manual` / `virtual` / `substitute`), `confidence` |
| `gap_filled` | A virtual or substitute material is used | `materialId`, `how` |
| `prediction_made` | The student commits a prediction | `predictionId`, `choice` |
| `prediction_result` | After the step | `predictionId`, `correct` (bool) |
| `safety_ack` | A safety note is acknowledged | `noteId` |
| `safety_violation` | An unsafe rule fails | `ruleId` |
| `check_attempt` | "Check my step" | `attempt` #, `result` (`correct` / `not_yet` / `unsafe`), `failedRules[]` |
| `self_correction` | A `not_yet` followed by `correct` **without** a hint in between | `stepId`, `attempts` |
| `hint_used` | AI Teacher or offline hint shown | `level` (0/1/2), `source` (`ai` / `offline`), `question` (text only) |
| `step_completed` | Step passes | `stepId`, `durationSec` |
| `observation_recorded` | Color reading or note saved | `region`, `label`, `phRange` |
| `reflection_answered` | Explain-stage question answered | `questionId`, `correct` / rubric level |
| `session_completed` | Lesson finished | `durationSec` |

All events are written locally first and synced later ([DATA-MODEL §7](DATA-MODEL.md#7-sync-protocol)).

## 4. Rubric (default, per lesson)

Scores run from 0 to 100. Lessons can change the weights.

| Criterion | Weight | Evidence (events) | Full points when… |
|-----------|--------|-------------------|-------------------|
| **A. Safety** | 25 | `safety_ack`, `safety_violation` | All safety notes acknowledged before the step, with zero violations |
| **B. Procedure** | 25 | `check_attempt`, `step_completed`, order rules | Steps completed in order, with few failed attempts |
| **C. Prediction & reasoning** | 15 | `prediction_made`, `prediction_result` | All predictions made before the step (correctness gives a bonus, but is not required) |
| **D. Observation** | 15 | `observation_recorded`, color checks | All observations recorded and consistent with the readings |
| **E. Self-correction & independence** | 10 | `self_correction`, `hint_used` | Errors fixed independently; hints used sparingly |
| **F. Explanation** | 10 | `reflection_answered` | Reflection questions answered correctly or at a high rubric level |

### 4.1 Scoring formulas (default)

- **A. Safety** = 25 × (acknowledged notes ÷ required notes) − 10 per violation, with a minimum of 0.
- **B. Procedure:** for each step, 1.0 if it passed on the 1st attempt, 0.8 on the 2nd, 0.6 on the 3rd, and 0.5 after that. Average the step values, then multiply by 25.
- **C. Prediction:** 10 × (predictions made ÷ predictions offered) + 5 × (correct ÷ offered).
- **D. Observation** = 15 × (observations recorded ÷ observations expected).
- **E. Independence** = 10 − 1 per level-2 hint − 0.5 per level-1 hint (level-0 guiding questions are free) + 1 per self-correction. Clamped to 0–10.
- **F. Explanation** = 10 × (rubric points ÷ max points).

### 4.2 Performance levels

DepEd-style descriptors are used for reporting:

| Total | Level |
|-------|-------|
| 90–100 | Outstanding |
| 85–89 | Very Satisfactory |
| 80–84 | Satisfactory |
| 75–79 | Fairly Satisfactory |
| < 75 | Did Not Meet Expectations |

> These follow the descriptors commonly used in DepEd report cards. They are **formative** indicators, not final grades.

## 5. Competency mapping

Each lesson lists its competencies ([LESSON-SPEC §4](LESSON-SPEC.md#4-competencies)). Each rubric criterion is tagged with the competency it gives evidence for. For the red-cabbage lesson:

| Competency | Evidence criteria |
|------------|-------------------|
| Investigate properties of acidic and basic mixtures using natural indicators (S7MT-Ii-6) | B, C, D, F |
| Identify solutions found at home that react with indicators (MATATAG G7 Q1, verify) | D, F |
| Practice safe laboratory procedures (cross-cutting) | A |

The dashboard shows, for each competency, the share of groups at Satisfactory or above.

## 6. Teacher dashboard views

| View | Shows |
|------|-------|
| **Live grid** | Each group's current step, time on step, and status (on track / stuck if ≥ 3 failed checks or > 5 min on a step / safety flag) |
| **Group detail** | Timeline of events: checks, hints with question text, predictions, observations |
| **Class summary** | Completion rate, average per criterion, **most-failed rules** (common mistakes), most-asked questions |
| **Competencies** | Share of groups per performance level for each competency |
| **Export** | CSV of all of the above |

## 7. Stars and Challenge Mode

Stars come from the same events. They are a **visible, positive layer** on top of the rubric.

| Star | Earned for |
|------|-----------|
| ⭐ Safety Star | All safety notes acknowledged in a lesson with zero violations |
| ⭐ Scientist Star | Every prediction made before acting |
| ⭐ Sharp Eye Star | All observations recorded |
| ⭐ Fixer Star | At least one self-correction |
| ⭐ Independent Star | Lesson finished using no level-2 hints |

- Up to 5 stars per lesson. **No stars for speed.**
- **Class goals** add up the stars from all groups (e.g. "100 Safety Stars this month"). Progress is shown as one shared bar.
- **No individual or group public leaderboards.**
- **"Fix the broken setup"** puzzles: the lesson loads a setup with one planted error (a missing material, the wrong order, or an unsafe item). Finding and fixing it earns a Fixer Star.

## 8. Fairness notes

- Groups using **Virtual** or **Paper** mode are scored on the same criteria. Checks that cannot apply (e.g. real color reading) are taken out of the denominator.
- Manual confirmations ("I have this") are accepted for materials, and the teacher can see them.
- Process scores belong to the **group**. Individual grading remains the teacher's decision.
