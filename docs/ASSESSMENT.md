# Process-Based Assessment

LAB-ot assesses **how** students do an experiment, not only their final answer. This document defines what we record, how we score it, how it maps to DepEd competencies, and how stars (Challenge Mode) come from the same data.

> Related: [DATA-MODEL](DATA-MODEL.md) · [LESSON-SPEC](LESSON-SPEC.md) · PRD FR-24, FR-70–FR-77, FR-90–FR-94

---

## 1. Why process-based?

- Practical science competencies (such as *"investigate properties of acidic and basic mixtures using natural indicators"*) are about doing the procedure correctly and safely, not only knowing the answer [R12].
- One teacher with 8–10 groups cannot observe each group's procedure. LAB-ot records it automatically.
- Students who **notice and fix their own mistakes** show real understanding. Answer-only grading never sees this.

## 2. Principles

1. **Reward good process.** Safety, prediction, careful observation, and self-correction earn points.
2. **Mistakes are learning.** A failed check that is then fixed is *positive* evidence (self-correction).
3. **Asking for help is fine.** Hints lower the score only slightly. Guessing repeatedly lowers it more.
4. **No penalty for missing materials.** Documented substitutes (Improvised) and Virtual mode are never penalized.
5. **Transparent.** Students see their process summary. Teachers see each criterion's evidence.
6. **The teacher decides.** Scores are *suggestions*. The teacher can adjust them before exporting.

## 3. Events we record

| Event type | When | Payload (examples) |
|------------|------|--------------------|
| `session_started` | Lesson opened | `mode`, `language` |
| `material_detected` | A material is confirmed; or (sandbox, P8-186) scanned containers are put on the bench | `materialId`, `source` (`detected` / `manual`; older sessions may also hold `virtual` / `substitute`), `confidence`. Scan to bench: `source: 'scan'`, `bench: true`, `itemId` (cup, beaker, jar, testTube, flask, bottle), `count`, and no `materialId` |
| `gap_filled` | A documented substitute is accepted in Improvised | `materialId`, `how: "substitute"`, `substituteId`. Sessions saved before P5-13 may also hold `how: "virtual"` from the retired virtual fill; these are kept and shown as such |
| `prediction_made` | The student commits a prediction | `predictionId`, `choice` |
| `safety_ack` | A safety note is acknowledged | `noteId`. An adult's supervision confirmation uses `supervision:<stepId>`; it is recorded but not scored, like teacher-only notes |
| `safety_violation` | An unsafe rule fails | `ruleId` |
| `check_attempt` | "Check my step" | `attempt` #, `result` (`correct` / `not_yet` / `unsafe`), `failedRules[]` |
| `self_correction` | A `not_yet` followed by `correct` **without** a hint in between | `stepId`, `attempts` |
| `hint_used` | AI Lab Guide or offline hint shown | `level` (0/1/2), `source` (`ai` / `offline`), `question` (text only) |
| `step_completed` | Step passes | `stepId`, `durationSec` |
| `observation_recorded` | Color reading or note saved | `region`, `label`, `phRange` |
| `reflection_answered` | Explain-stage question answered | `questionId`, `correct` / rubric level |
| `session_completed` | Lesson finished | `durationSec` |
| `challenge_started` | A bug hunt opens (Challenge Mode) | `challengeId` |
| `challenge_fixed` | A planted bug is fixed | `challengeId`, `bugId`, `attempts` |
| `minigame_played` | A mini-game round ends (Challenge Mode) | `game`, `correct`, `total`, `group` |
| `kit_challenge_solved` | The weekly Limited Kit Challenge ends | `week`, `correct`, `total`, `hazardSpotted`, `group` |
| `sandbox_explored` | A material is used for the first time in a sandbox session (Sandbox mode) | `materialId` (a material or household-chemical id) |
| `sandbox_found` | The sandbox guide recognises an experiment (Sandbox mode) | `experimentId` (catalog id) |

Challenge Mode events (`challenge_started` to `kit_challenge_solved`) stay **on the device**. They feed the group's own progress and are never queued for sync, so the teacher's process scores are not affected by them. The two sandbox events belong to a sandbox session and **do** sync, so the teacher can see what a group explored and found; a sandbox session is never scored. Medals are **derived** from events every time progress is computed, never stored, so there is no separate "badge earned" event to forge or to drift out of step.

**Correctness is never trusted from the client.** Whether a prediction or reflection was right is recomputed from the lesson's answer key (`predictionCorrect`, `reflectionCorrect` in the shared scoring module), using the observation in the compared region when a step names one. Events are sorted by device time before scoring, events after the first `session_completed` are ignored, and a `self_correction` counts only for a step whose events really show a failed check followed by a passing one.

All events are written locally first and synced later ([DATA-MODEL §7](DATA-MODEL.md#7-sync-protocol)).

## 4. Rubric (default, per lesson)

Scores run from 0 to 100. Lessons can change the weights.

| Criterion | Weight | Evidence (events) | Full points when… |
|-----------|--------|-------------------|-------------------|
| **A. Safety** | 25 | `safety_ack`, `safety_violation` | All safety notes acknowledged before the step, with zero violations |
| **B. Procedure** | 25 | `check_attempt`, `step_completed`, order rules | Steps completed in order, with few failed attempts |
| **C. Prediction & reasoning** | 15 | `prediction_made` + the lesson's answer key | All predictions made before the step (correctness gives a bonus, but is not required) |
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

## 7. Challenge Mode (gamification)

Challenge Mode is a light game layer on top of the rubric, behind `VITE_FEATURE_CHALLENGE_MODE` (on by default; off hides all of it). It rewards the **same process skills** the rubric measures and is computed from the same events (`features/challenge/progress.ts`, unit-tested).

### 7.1 Design rules

The rules follow self-determination theory: support **competence** (visible skill growth, mastery tiers, mini-games with explanations), **autonomy** (branching missions, optional bug hunts, quests the group chooses) and **relatedness** (group roles, one class goal) rather than control by rewards [R80]. Meta-analyses find small-to-medium positive effects of gamification on learning, largest when game elements support the learning activity itself [R73][R74]; a meta-analysis grounded in self-determination theory found the clearest gains in perceived autonomy and relatedness and little change in intrinsic motivation, which is why rewards here stay small and tied to process [R81]. Over-emphasising extrinsic rewards can undermine intrinsic motivation [R75], so nothing in Challenge Mode can be bought, gambled or lost.

| Rule | Why |
|------|-----|
| Reward process, **never speed** or "first to finish" | Rewards tied to the target behaviour (predicting, observing, fixing) support learning; speed rewards push groups to skip the thinking [R73][R74] |
| **No leaderboards**, no group-vs-group ranking | Public ranking lowers motivation for many students and harms the lowest-ranked groups [R76]; the class shares one cooperative goal instead [R78] |
| Points are **never taken away**; no lives, no streak loss | Avoids loss aversion and guilt mechanics, which children's design codes ask services to avoid [R79] |
| **Each action counts once** | Tapping the same prediction again, re-reading the same cup or replaying a solved bug hunt adds nothing, so points measure process, not clicking |
| No currency, shop or random rewards | Keeps the focus on competence and avoids gambling-like loops [R75][R79] |
| Mistakes are part of the game | The bug hunt and the Fixer medal value finding and correcting errors [R77] |
| Group identity only | Groups use a team name; no personal names, no photos (see [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md)) |
| Local-first | Progress is computed on the device from local events and works offline |

### 7.2 Stars (per lesson)

| Star | Earned for |
|------|-----------|
| ⭐ Safety Star | All safety notes acknowledged in a lesson with zero violations |
| ⭐ Scientist Star | Every prediction made before acting |
| ⭐ Sharp Eye Star | All observations recorded |
| ⭐ Fixer Star | At least one self-correction |
| ⭐ Independent Star | Lesson finished using no level-2 hints |

Up to 5 stars per lesson, shown on the Summary screen. **No stars for speed.**

### 7.3 LAB-ot points and levels

Points come only from process events, and each is counted once (`pointsKey` in `progress.ts`):

| Event | Points | Counted once per |
|-------|-------:|------------------|
| `safety_ack` | 5 | session and safety note |
| `prediction_made` | 10 | session and prediction |
| `observation_recorded` | 5 | session and cup/region |
| `self_correction` | 15 | session and step |
| `reflection_answered` | 10 | session and question |
| `step_completed` | 2 | session and step |
| `session_completed` | 25 | session |
| `challenge_fixed` | 20 | bug hunt, ever (a replay is practice) |
| `minigame_played` | 10 | game and day |
| `kit_challenge_solved` | 20 | week |
| `sandbox_explored` | 2 | material, ever |
| `sandbox_found` | 15 | experiment, ever |
| finished accepted quest | 30 | quest and week |

Levels follow the sun rising: **Spark** (0) → **Glow** (100) → **Beam** (300) → **Ray** (600) → **Sunrise** (1000) → **Daylight** (1600). Points are private to the group's device.

### 7.4 Skill medals

Eight medals (*Curious scientist*, which counts sandbox discoveries, is hidden when Sandbox mode is turned off), each with **Bronze** (1), **Silver** (3) and **Gold** (5) tiers, counted across **different** lessons (repeating one lesson five times does not give Gold):

| Medal | Counts |
|-------|--------|
| Safety | Lessons with the Safety Star |
| Predictor | Lessons with the Scientist Star |
| Observer | Lessons with the Sharp Eye Star |
| Fixer | Lessons with the Fixer Star, plus different bug hunts solved |
| Independent | Lessons with the Independent Star |
| Explainer | Lessons with every reflection answered |
| Safety Steward | Never Mix rounds with no mistakes (once a day) plus weekly kits whose hazard was spotted (once a week) |
| Curious scientist | Different experiments the sandbox guide recognised (shown while Sandbox mode is on, the default since P8-114) |

### 7.5 Missions and bug hunts

- **Mission path** (`lessons/missions.json`): units of nodes (lesson, bug hunt, or "coming soon"), each with a short story in EN/FIL. A node opens when any node in its `after` list is done. Some units branch, so groups choose what comes next.
- **Bug hunt** ("fix the broken setup"): a lesson's `challenges[]` describes a scene with planted errors (for example the wrong liquid in a cup, a missing material, an unsafe item). The group taps an item, picks what is wrong, and gets a clue after two wrong tries. A solved hunt gives 20 points once and counts toward the Fixer medal; replaying it is practice ("Solved before"). The solved screen recaps what every fix teaches. Each of the eight lessons has one bug hunt. The format is in [LESSON-SPEC](LESSON-SPEC.md).

### 7.6 Group play and the class goal

- **Rotating roles** on a shared phone: Camera, Reader, Recorder and Safety Officer. A "Pass the phone to…" chip changes each step, so every member gets a turn. Roles are not scored.
- **Science days** count the days with lab activity this week and in total. A week without lab work simply starts again at zero; nothing is lost.
- **Indicator journal**: the colours the group has observed, collected as swatches. It only grows.
- **Class goal (the lantern)**: one shared bar for the whole class, always counted in **one unit**. Offline, it shows the stars earned on this phone toward a default target of 30 stars; when the class is online and the teacher has set a goal (`class_goals`, `class_goal_progress()`), it shows the class total for that period (star goals count only server-checked scores). Milestone messages (a quarter, half, almost, lit) celebrate the class together. There is no per-group breakdown for students.
- **Several groups on one phone**: progress is computed for the group named in Settings (sessions by group name and class; bug hunts and mini-games carry the group name), so groups sharing a phone don't mix their medals.

### 7.7 Weekly quests (autonomy)

Each week three quests rotate in from a pool of nine (`features/challenge/quests.ts`), the same on every phone: make predictions, fix a check on your own, read safety notes, record observations, answer explain questions, solve a bug hunt, finish a new lesson, play mini-games, pass checks on the first try. The group **chooses up to two**. Progress is computed from that week's events **after the moment the quest was chosen** (each action once), so a quest that is already done cannot be claimed at once; a finished chosen quest adds 30 points, and the lesson summary includes that bonus so its level matches the level card. Unfinished quests simply end with the week. Quests ask for science habits, never speed.

### 7.8 Mini-challenges

Short practice rounds on the Games page (`lessons/minigames.json`), six cards each, **no timer** and no penalty; every answer shows why:

- **Safe or Not?** Fourteen lab situations (tasting, mixing bleach with vinegar, a magnet on a phone, letting the teacher pour hot water…) to sort as safe or not safe.
- **Never Mix.** Built from the hazard list (`lessons/hazards.json`): each round has three dangerous pairs (bleach + vinegar, bleach + ammonia cleaner, hydrogen peroxide + vinegar…) and three safe pairs from the experiments (vinegar + baking soda, salt + water…), so the group learns the difference instead of fearing every mixture. Every answer shows what the pair makes and why, from health-agency sources [R85][R86][R87].
- **Colour Detective.** Eleven household liquids (calamansi, vinegar, soft drink, tomato, water, sugar water, milk, baking soda, egg white, laundry soap, antacid) to match with the red-cabbage colour family, with the approximate pH. Answers are colour families from common indicator charts, because real colours vary with brand and amount [R82][R83].

A round counts once per game per day.

### 7.8.1 Limited Kit Challenge (teacher-style puzzle)

The proposal's "complete an experiment with limited materials" puzzle, built from the Experiment Finder (`features/challenge/kit.ts`, page `/kit`):

- **The kit.** Each week a seeded deal gives the same kit on every phone in the class: the materials of one group-safe (S1) experiment, extra household items up to six, and **one hazard** (preferring one that forms a dangerous pair with the kit, such as bleach next to vinegar).
- **Three questions, one try each, no timer:** (1) which experiment can you do with only this kit? (the right answer is in the Finder's *ready* tier; the other options are not); (2) which item must stay out of the lab? (3) one material ran out: which item can replace it? (a substitute with quality ≥ 0.7, the Finder's "good substitute" bar).
- **Rewards.** 20 points once a week; a spotted hazard counts toward the Safety Steward medal. The answer screen lists every experiment the kit allows.
- **Checked by tests** over 30 weeks: every answer agrees with the Finder and the hazard data.

### 7.9 Lab Book (collection; was the Lab Almanac)

Three tabs, all worked out from the group's own sessions and events (nothing new is stored):

- **Materials:** every material the group really uses in a lesson (not virtual ones) or has on the table in the Experiment Finder becomes a card: the name in **English and Filipino**, its category, its lab role ("in the lab: beaker") and a short fact (`lessons/almanac.json`).
- **Lessons:** done, started or not yet; a finished lesson shows what it teaches (`learned` in the lesson file) and the modes it was played in, with a link to play it again.
- **Tools:** the bench items (cup, beaker, flask…), found by using them on a lesson's virtual bench, finding the matching material for real, or scanning one onto the sandbox bench (`material_detected` with `bench: true`). Each says what it is for, how to use it in 2–4 steps, and a safety tip (`lessons/labbook.json`). A locked tool says where to find it.

Search, a found/still-to-find filter and progress per tab. A short note ("New in your Lab Book: Beaker") appears when something is found. Collecting builds vocabulary and sends groups back to the Finder to look for real materials.

## 8. Fairness notes

- Groups using **Virtual** mode or documented substitutes are scored on the same criteria, and earn the same Challenge Mode points and medals. Checks that cannot apply (e.g. real color reading) are taken out of the denominator.
- Manual confirmations ("I have this") are accepted for materials, and the teacher can see them.
- Process scores belong to the **group**. Individual grading remains the teacher's decision.
