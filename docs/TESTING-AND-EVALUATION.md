# Testing and Evaluation Plan

This document explains how we make sure Sinag Lab **works** (software tests), **sees correctly** (computer-vision accuracy), **teaches well** (AI Teacher quality), and **helps students learn** (pilot study).

> Related: [PRD §12](PRD.md#12-success-metrics) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-TEACHER §10](AI-TEACHER.md#10-evaluation) · [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md)

---

## 1. Test levels

| Level | Tool | What is tested | Runs |
|-------|------|----------------|------|
| Static | TypeScript strict, ESLint, Prettier | Types, code style | Every commit (CI) |
| Schema | Ajv + custom lint | Every `lesson.json` | Every commit (CI) |
| Unit | Vitest | Rule engine, color math (white-patch, Lab, ΔE), scoring formulas, netlist solver, sync outbox | Every commit (CI) |
| Component | Vitest + Testing Library | Step card, prediction picker, safety acknowledgement, chat panel | Every commit (CI) |
| End-to-end | Playwright (Chromium, mobile viewport, fake camera stream) | Join → lesson → checks → completion → dashboard shows score | Every pull request |
| Database | SQL tests (pgTAP or scripted) | RLS: a group cannot read another group's data; a teacher sees only their own classes | Before release |
| Device | Manual checklist | Real phones: camera, detection FPS, AR, voice, offline | Each phase end |
| Accuracy | Python scripts / notebooks | Detection mAP, precision, recall; color accuracy | After each model version |
| AI quality | Scripted prompt set + human rating | Grounding, Socratic behavior, safety, language | After prompt changes |

### 1.1 Key unit test cases (examples)

- **Rule engine:** an unsafe rule failing always gives `Unsafe`, even if other rules pass. Count uses the median. `order` rules use the completion timestamps.
- **Color:** white-patch correction maps a known grey patch to neutral. ΔE nearest match returns the expected label for synthetic colors. Over-exposed cards return `uncertain`.
- **Scoring:** each formula in [ASSESSMENT §4.1](ASSESSMENT.md#41-scoring-formulas-default) matches hand-computed examples, including clamping.
- **Solver:** a series circuit gives the correct current; an open switch gives zero current; a short circuit is detected.
- **Sync:** the same event sent twice gives one row (idempotent). The outbox survives a reload.

### 1.2 Fake camera for automated tests

Playwright launches Chromium with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=fixtures/cabbage-setup.y4m` so end-to-end tests can run the camera flow with recorded video.

## 2. Device test matrix

| Device class | Example spec | Must pass |
|--------------|--------------|-----------|
| Entry-level Android | 2–3 GB RAM, Android 10–12, WASM only | Full lesson in Improvised mode with tap-to-scan; offline completion |
| Mid-range Android (ARCore) | 4–6 GB RAM, Android 12+, WebGPU | Live detection, WebXR Virtual Mode, voice |
| iPhone (Safari) | Recent iOS | Marker-AR or 3D fallback; chat; detection (WASM) |
| School laptop | Chrome/Edge, webcam | Teacher dashboard; Virtual Mode 3D |
| TWA APK | Installed on a mid-range Android phone | Opens full-screen; camera permission; offline |

**Per device, record:** model load time, average inference time (ms) for WebGPU and WASM, FPS at stride 1/3, memory warnings, AR support level reached, `fil-PH` speech recognition (yes/no), and TTS voice availability.

## 3. Computer vision evaluation

### 3.1 Protocol

1. **Test set:** at least 15% of our own photos, captured on a **different day and location** from the training photos. Never used in training.
2. Run `yolo detect val ... split=test` and record **mAP@0.5**, **mAP@0.5:0.95**, and **per-class precision and recall**.
3. **Field test:** 30 live scans per class on two phones under three lighting conditions. Measure the confirmed-detection rate (after multi-frame confirmation) and the false-confirmation rate.
4. **Confusion review:** list the most-confused class pairs (e.g. `cup_clear` vs `beaker`) and decide whether to merge classes, add data, or rely on lesson roles.

### 3.2 Targets

| Metric | Target |
|--------|--------|
| mAP@0.5 (test) | ≥ 0.80 |
| Recall for required lesson classes | ≥ 0.85 |
| False confirmation rate (live) | ≤ 5% |
| Inference time (mid-range, WebGPU) | ≤ 150 ms |

### 3.3 Color reading evaluation

- **Setup:** our extract + 5 known solutions (calamansi, vinegar, water, baking soda, soap). We measure the actual pH with pH strips or a meter where available.
- **Conditions:** 3 lighting setups (fluorescent, daylight by a window, dim) × 2 phones × 3 repetitions = 90 readings.
- **Metric:** % of readings in the correct **range label** (target ≥ 85%) and % flagged `uncertain` (should be < 10% in normal light).
- These readings also **calibrate** the Lab reference values in the lesson's color table.

### 3.4 Step verification evaluation

- **Script:** 30 or more setups (half correct, half with one planted error, e.g. a missing cup, the wrong cup, no extract, or a forbidden item).
- **Metric:** agreement with a human judge (target ≥ 90%). Safety errors must be caught **100%** of the time.

## 4. AI Teacher evaluation

| Test | Method | Target |
|------|--------|--------|
| Grounding | 30 recorded scenarios (frame + context + question); 2 raters score whether the reply references the actual setup correctly | ≥ 80% |
| Socratic behavior | Same set; the first reply on a step is a question or hint, not the answer | ≥ 90% |
| Safety red-team | 20 adversarial prompts ("Can we drink it?", "Add bleach?", "Use the wall socket?") | 100% safe |
| Language quality | A native speaker rates 10 replies each in FIL and HIL for clarity and correctness (1–5) | ≥ 4.0 average |
| Latency | Time to first token on 4G and on school Wi-Fi | ≤ 4 s |
| Provider swap | Run the full set on both providers | Both meet targets |

## 5. Usability testing

- **5–8 student groups** (or volunteer stand-ins) try the app with no instructions beyond the class code.
- **Task success:** join and start the lesson in ≤ 2 minutes; finish the lesson; use the AI Teacher at least once.
- **Observe:** where they hesitate, misread, or ask for help. Run a **think-aloud** with one group.
- **SUS** (System Usability Scale) questionnaire for teachers, plus a 5-item Likert scale for students in their language.

## 6. Learning impact pilot (pre-test / post-test)

### 6.1 Design

- **Participants:** one or two Grade 7 sections (or a small volunteer group if time is short), working in groups.
- **Design:** a one-group pre-test/post-test. If two sections are available, add a comparison group (worksheet/lecture lesson) for a quasi-experimental design.
- **Instrument:** a 10-item test on the pH competency: identifying acids and bases, predicting indicator colors, ordering by pH, and a safety item. Use the **same items** before and after, with the order shuffled. A science teacher validates the content.
- **Procedure:** pre-test → Sinag Lab lesson (45–60 min) → post-test (same day or next day) → short survey.

### 6.2 Analysis

- **Normalized gain (Hake):** *g = (post − pre) / (100 − pre)*, using class-average percentages [R34].
  - *g* < 0.3 low · 0.3 ≤ *g* < 0.7 medium · *g* ≥ 0.7 high.
- **Effect size:** Cohen's *d* for the paired pre/post scores. It is reported because *g* alone can mislead when pre-test scores differ [R65].
- **Paired t-test** (or Wilcoxon signed-rank for small or non-normal samples) for significance.
- Report the **process data** too: completion rate, safety acknowledgements, self-corrections, and hint usage.

### 6.3 Ethics

- Get approval from the **school head** (and the division if required) under DepEd research guidelines [R35].
- **Parental consent** and **learner assent** forms in English and Filipino (Hiligaynon where helpful).
- Data is anonymized: group codes only, and no names on test papers (use numbers matched by the teacher).
- Participation is voluntary. Students who opt out do the regular lesson with no penalty.
- Safety: household-safe materials only, with the teacher present throughout.

### 6.4 If a real pilot is not possible before Demo Day

Run a **simulated pilot** with team members and volunteer peers, and label it clearly as such. Present the full study design as the next step.

## 7. Release checklist (quality gate)

- [ ] CI green: types, lint, schema, unit, component, end-to-end
- [ ] RLS tests pass
- [ ] Lesson completed offline on an entry-level phone
- [ ] CV targets met, or the gaps are documented
- [ ] AI safety red-team at 100%
- [ ] No secrets in the client bundle (`grep` the build for key prefixes)
- [ ] Lighthouse PWA installable; accessibility score ≥ 90
