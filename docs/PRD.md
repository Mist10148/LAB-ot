# Product Requirements Document (PRD): Sinag Lab

> **Sinag** (Filipino: "ray of light"). An AI lab partner that helps every Filipino student do real science, with or without a laboratory.

## 1. Document information

| Field | Value |
|-------|-------|
| Product | Sinag Lab |
| Document | Product Requirements Document |
| Version | 1.1 |
| Status | Approved for hackathon build |
| Event | Code 99: CSS Hackathon 2027 |
| Track | EdTech (Educational Technology), with AI & Automation components |
| Owners | Product lead (all roles review) |
| Related docs | [ARCHITECTURE](ARCHITECTURE.md) · [PHASE-TASKS](PHASE-TASKS.md) · [LESSON-SPEC](LESSON-SPEC.md) · [AI-LAB-GUIDE](AI-LAB-GUIDE.md) · [ASSESSMENT](ASSESSMENT.md) |

### Revision history

| Version | Change |
|---------|--------|
| 1.0 | First complete PRD based on the project proposal and background research |
| 1.1 | Challenge Mode defined in full (points, medals, missions, bug hunts, roles, class goal) with research-based design rules; lesson builder v0 scope; responsive layout for phone, tablet and desktop (NFR); status of FR-80–FR-95 updated to match the build |

---

## 2. Summary

Sinag Lab is a **mobile-first Progressive Web App (PWA)** that works as an **AI lab partner** for students in Philippine schools. A group of students points one phone camera at their experiment. The app then:

1. **Suggests experiments that fit the materials the group actually has.** The **Experiment Finder** scans the table and lists what can be done now, what is only one or two items away (with cheap substitutes), and what can run virtually.
2. **Recognizes** the lab materials and equipment, including low-cost household substitutes, and labels them in AR so students learn their names.
3. **Checks the students' real, hands-on work step by step** and points out missing, wrong, or unsafe setups.
4. **Predicts results and shows safety warnings** before the students continue.
5. **Fills gaps with virtual materials** when a real one is missing, so the experiment goes on instead of being skipped.
6. Provides an **AI Lab Guide** students can talk or chat with. The AI Lab Guide sees the group's actual setup and replies in **English, Filipino, or Hiligaynon**.
7. **Records a process-based assessment** that the teacher can view on a dashboard.

The same lesson works in four modes, so it fits whatever the school has: **Full Kit**, **Improvised**, **Paper**, and **Virtual**.

For the hackathon we build two complete lessons, the **red-cabbage pH indicator** and the **baking soda + vinegar balloon** (chemistry). We also build a catalog of 16 low-cost experiments that the Experiment Finder can suggest ([EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md)). **Simple electric circuits** with Paper Mode is a stretch goal, and other full lessons are on the roadmap.

---

## 3. Problem

### 3.1 Many schools cannot run practical science lessons

- A 2012 official report, cited in the Philippine Senate in 2014, found that only **1,923 of 38,521 public elementary schools** and **2,809 of 7,490 public high schools** had a science laboratory [R1][R2].
- Money set aside for science equipment has gone unspent: in 2015, ₱6.56 billion appropriated over two years for science and math equipment had not yet been used to buy anything [R4].
- The basic classroom shortage is still about **166,000 classrooms** (2026), so dedicated lab rooms are an even lower priority [R5][R6].
- An education-sector estimate puts **about 80% of public schools without science laboratory facilities** (PBEd 2017, cited in [R66]).
- **Lack of resources is the root problem.** Even when some materials exist, teachers often cannot tell which experiments those materials can support, so they skip practical work altogether.

### 3.2 Learning outcomes in science are low

- **PISA 2022:** the Philippines scored **356 in science**, against an OECD average of 485 [R7].
- **PISA 2025:** science rose to **373** (OECD average 482). Only about a third of students reached baseline proficiency, and the OECD notes a sampling caveat for the Philippines [R8][R9].
- **TIMSS 2019:** Grade 4 science scored **249**, lowest of 58 participating countries [R10].

### 3.3 What happens in classrooms today

| Situation | What usually happens | Consequence |
|-----------|----------------------|-------------|
| No lab, no equipment | The experiment is replaced by a lecture, a report, or a worksheet. | Students never practice the scientific process. |
| Partial equipment | The experiment is skipped instead of adapted. | Lost practical competencies. |
| Some household materials available | Nobody knows which experiments they can support. | Usable materials go unused. |
| One teacher, 40+ students in 8–10 groups | The teacher cannot watch every group. | Mistakes, unsafe setups, and misconceptions go unnoticed. |
| Assessment | Only the final answer or written report is checked. | Correct, safe procedure is not assessed. |

### 3.4 Gaps in existing digital tools

- **Typical virtual labs** assume students have *no* equipment and replace hands-on work with screen taps.
- **Typical AR lab apps** assume a *complete* lab or a purchased kit, and mostly label objects or play animations. They do not check what students actually built.
- Very few tools support **Filipino or Hiligaynon**, work **offline**, or run on **low-end Android phones**.
- Very few tools assess the **process** (step order, safety, self-correction) rather than only the final answer.

### 3.5 Problem statement

> Students in under-resourced Philippine schools lack the equipment, supervision, and feedback they need to do safe, hands-on science experiments. Teachers rarely know which experiments the materials they *do* have can support. Existing digital tools either replace hands-on work entirely or assume a fully equipped lab, and they rarely support local languages, offline use, or process-based assessment.

---

## 4. Goals and non-goals

### 4.1 General objective

Develop a mobile AI lab assistant that lets students in under-resourced Philippine schools do **guided, safe, and assessed hands-on science experiments** using real, improvised, drawn, or virtual materials.

### 4.2 Specific objectives

| ID | Objective | Measured by |
|----|-----------|-------------|
| O1 | Build a computer-vision model that recognizes lab equipment and improvised substitutes. | Precision/recall on a held-out test set ([TESTING](TESTING-AND-EVALUATION.md)) |
| O2 | Build step-by-step verification that detects incorrect or incomplete setups. | Step-verification accuracy on scripted test runs |
| O3 | Implement result prediction and safety warnings before the experiment proceeds. | Every safety-critical step has a warning; predictions match the lesson key |
| O4 | Implement mixed-reality support that combines real and virtual materials. | "Fill the gap" works for each optional material in the module |
| O5 | Build an AI Lab Guide (voice and chat) that answers based on the student's actual setup. | Rubric-rated answer relevance; Socratic behavior checks |
| O6 | Create a process-based assessment and teacher dashboard aligned with DepEd competencies. | Dashboard shows per-group process scores mapped to competencies |
| O7 | Support English, Filipino, and Hiligaynon, offline use, and low-end Android phones. | Device test matrix; offline lesson completion |
| O8 | Measure learning impact with a small pre-test/post-test study. | Normalized gain *g* and effect size |
| O9 | Suggest experiments that match the materials available (Experiment Finder). | Suggestions match a teacher's judgement for 10 sample inventories |

### 4.3 Hackathon goals (what judges will see)

1. The **Experiment Finder**: scan a table of household items and get ranked experiment suggestions.
2. One complete, polished experiment (red-cabbage pH) that runs end to end in **Full Kit**, **Improvised**, and **Virtual** modes.
3. Live camera recognition with AR labels, step verification, a safety warning, and a prediction.
4. A **"fill the gap"** moment: a missing material is added virtually.
5. An AI Lab Guide conversation, by voice and by chat, that refers to what the camera sees, including one exchange in Filipino or Hiligaynon.
6. A teacher dashboard showing the recorded process assessment.
7. An installable build (APK plus web build) and complete documentation.

### 4.4 Non-goals (for this release)

- A full curriculum. Only one or two modules are built; others are on the roadmap.
- Native iOS AR. iOS falls back to marker-based or plain 3D views.
- Replacing the teacher. The AI Lab Guide supports the teacher; it does not grade high-stakes exams or make final decisions about students.
- Face recognition, student identification by camera, or any biometric feature.
- Continuous video action recognition. We verify the setup **at checkpoints** instead.
- Hazardous experiments. Lessons use only household-safe materials or teacher-handled steps.

---

## 5. Target users and personas

### 5.1 User groups

| User | Description | Primary device |
|------|-------------|----------------|
| **Student group** | 3–6 learners (Grades 5–10) who share one phone during an experiment | One Android phone per group (often low-end) |
| **Science teacher** | Runs the class, assigns lessons, watches progress, reviews assessments | Phone or school laptop |
| **School head / science coordinator** | Plans resources and checks which lessons can run with the school's materials | Laptop |
| **Lesson author** (often the teacher) | Creates or adapts experiments in the Lesson Builder | Laptop |

### 5.2 Personas

**Persona A: "Grupo 3", a Grade 7 group in a rural public high school (Iloilo province)**

- Five students share one Android phone with 3 GB of RAM, owned by the group leader.
- The school has no lab room. The teacher brought cups, vinegar, and calamansi.
- They speak Hiligaynon at home and use Filipino and English in class. They read English instructions slowly.
- *Needs:* clear step-by-step guidance in their own language, confirmation that they are doing it right, and a way to continue when a material is missing.
- *Pain points:* the teacher is busy with other groups, they are afraid of making mistakes, and long English text is hard for them.

**Persona B: Ma'am Liza, a Grade 7–8 science teacher with 45 students per section**

- She teaches four sections a day, with eight groups per section.
- She has a laptop and a phone. The school Wi-Fi works only sometimes.
- *Needs:* to supervise many groups at once, see which groups need help, and assess *how* students worked without extra paperwork.
- *Pain points:* she cannot watch all groups, rubric checking is manual, and there is no budget for equipment.

**Persona C: Sir Ramon, science coordinator at a partially equipped school**

- The school has some beakers and test tubes but no complete sets.
- *Needs:* to know which lessons can run with the materials they already have, and a printable low-cost kit list with estimated prices.

### 5.3 Design principles derived from users

1. **One phone, many hands.** Hands-free voice, large touch targets, and screens readable from arm's length.
2. **Never a dead end.** Every step has an alternative: an improvised material, a virtual one, or paper.
3. **Guide, don't tell.** Hints come before answers, so students still have to think.
4. **Same structure every lesson.** Every experiment follows *Prepare → Predict → Do → Observe → Explain*, so students learn the routine.
5. **Local first.** Local materials, local languages, local prices, and offline use.
6. **Teacher stays in charge.** The teacher sets the hint level, language, and strictness for each lesson.

---

## 6. User stories

Stories are grouped by user. Each one links to the functional requirements in §9.

### 6.1 Student group

| ID | As a student group, I want to… | So that… | FR |
|----|-------------------------------|----------|----|
| US-01 | choose the mode that matches the materials we have | we can do the experiment even without a lab | FR-01, FR-02 |
| US-02 | point the camera at our materials and see their names | we learn the equipment and know we have everything | FR-10–FR-13 |
| US-03 | be told when a step is wrong or missing | we can fix mistakes ourselves | FR-20–FR-24 |
| US-04 | predict what will happen before we do it | we think like scientists | FR-30, FR-31 |
| US-05 | get a safety warning before a risky step | we stay safe | FR-32–FR-34 |
| US-06 | add a missing material virtually | we don't have to skip the experiment | FR-40–FR-43 |
| US-07 | ask the AI Lab Guide a question by voice while our hands are busy | we don't need to stop and type | FR-50–FR-58 |
| US-08 | get hints instead of answers | we still figure it out ourselves | FR-53 |
| US-09 | use the app in Hiligaynon or Filipino | we understand the instructions | FR-100–FR-103 |
| US-10 | keep going with the lesson when the internet drops | we can finish the experiment | FR-110–FR-114 |
| US-11 | earn stars for safe, careful work | we stay motivated | FR-90–FR-94 |
| US-12 | draw our circuit on paper and see it work | we can do circuits without parts | FR-60–FR-65 |
| US-13 | scan the things on our table and see which experiments we can do | we can do science with what we already have | FR-130–FR-134 |
| US-14 | see what is missing for an experiment and what we can use instead | we don't give up because one item is missing | FR-133, FR-135 |

### 6.2 Teacher

| ID | As a teacher, I want to… | So that… | FR |
|----|--------------------------|----------|----|
| UT-01 | create a class and let groups join with a code | setup takes under 5 minutes | FR-70, FR-71 |
| UT-02 | see every group's progress live | I know who needs help right now | FR-72, FR-73 |
| UT-03 | see the most common mistakes in the class | I can address misconceptions | FR-74 |
| UT-04 | see each group's process score mapped to DepEd competencies | I can assess process, not just answers | FR-75, FR-76 |
| UT-05 | export scores to a spreadsheet | I can record grades | FR-77 |
| UT-06 | set the AI Lab Guide's language and hint level per lesson | it fits my class | FR-56, FR-81 |
| UT-07 | create a new experiment without coding | I can adapt to my curriculum | FR-80–FR-84 |
| UT-08 | print a low-cost kit list | I can prepare improvised materials | FR-120, FR-121 |

### 6.3 School head / coordinator

| ID | As a coordinator, I want to… | So that… | FR |
|----|------------------------------|----------|----|
| UC-01 | see which lessons can run with our inventory | we plan practical lessons realistically | FR-121, FR-136 |
| UC-02 | see class-wide completion of practical competencies | I can report to the division | FR-76, FR-77 |

---

## 7. Key user journeys

### 7.1 Student journey: running an experiment

```mermaid
flowchart TD
    A[Join class with code] --> B[Pick lesson]
    B --> C{Pick mode}
    C -->|Full Kit| D[Scan materials]
    C -->|Improvised| D
    C -->|Virtual| V[Place experiment on desk in AR]
    C -->|Paper| P[Draw setup on paper and scan]
    D --> E{All required materials found?}
    E -->|Yes| F[Step card: do the step]
    E -->|No| G[Fill the gap: add virtual material or use substitute]
    G --> F
    V --> F
    P --> F
    F --> H[Predict: choose expected result]
    H --> I[Safety check shown if needed]
    I --> J[Tap Check my step]
    J --> K{Step correct?}
    K -->|No| L[Hint ladder and retry]
    L --> J
    K -->|Yes| M{More steps?}
    M -->|Yes| F
    M -->|No| N[Observe and explain results]
    N --> O[Summary: stars and process feedback]
    F -.->|Anytime| T[Ask AI Lab Guide by voice or chat]
```

### 7.2 Step-by-step narrative (red-cabbage pH, Improvised Mode)

1. **Join.** The group leader opens Sinag Lab and enters the class code from the board. The group picks its group name.
2. **Find.** They open the **Experiment Finder** and sweep the camera over the table. It recognizes cups, a spoon, and a bottle, and they tick "vinegar", "calamansi", and "red cabbage" from the checklist. The Finder suggests *"Natural pH Indicator: Red Cabbage"* as **Ready now** and *"Baking soda balloon"* as **Almost** (missing: balloon → use a small plastic bag).
3. **Choose.** They choose *"Natural pH Indicator: Red Cabbage"*. The app picks *Improvised Mode* because the inventory has cups instead of beakers.
4. **Prepare.** The app shows the materials list with pictures: cups, spoon, cabbage extract, calamansi, vinegar, baking soda, soap, and the white reference card. They point the camera at the table, and detected items get AR labels such as *"Cup → used as a beaker"*. Baking soda is missing, so the app offers to **add virtual baking soda**.
5. **Predict.** Before they add calamansi juice to the purple extract, the app asks: *"What color do you think it will turn?"* The group picks "pink/red".
6. **Safety.** The step card shows: *"Use only a few drops. Do not taste. Wipe spills."*
7. **Do and check.** They add the juice and tap **Check my step**. The camera confirms the cup is present and reads the liquid's color against the white card: "red-pink, acidic range (about pH 2–3)". Their prediction was correct, so they earn a star.
8. **Fill the gap.** For baking soda, the app overlays a virtual cup and shows the predicted green-blue color.
9. **Ask.** A student asks by voice in Hiligaynon: *"Ngaa wala nagbag-o ang kolor?"* ("Why didn't the color change?"). The AI Lab Guide sees that the soap cup has too little extract and responds with a guiding question.
10. **Explain.** At the end, the group arranges the cups from acidic to basic and answers two short reflection questions.
11. **Teacher view.** Ma'am Liza's dashboard shows that Group 3 completed the lesson with 1 self-correction, 4 of 5 correct predictions, and all safety steps confirmed.

### 7.3 Teacher journey

1. **Set up the class.** Sign in, then **Create class** (grade and section). The app generates a join code.
2. **Assign a lesson.** Choose the lesson, the allowed modes, the AI Lab Guide language, the hint level, and whether voice is allowed.
3. **Monitor.** A live grid shows each group's status (on track, stuck, or safety flag) and its current step.
4. **Intervene.** Tap a "stuck" group to see its last checks and its questions to the AI Lab Guide.
5. **Review.** After class, check process scores, common mistakes, and competency coverage, then export a CSV.

---

## 8. Lab modes: one lesson, any school

Every lesson is written once and runs in up to four modes. The mode decides **where the materials come from**. The steps, predictions, safety checks, AI Lab Guide, and assessment stay the same.

| Mode | For schools that have… | What the camera does | Example (red-cabbage pH) |
|------|------------------------|----------------------|--------------------------|
| **Full Kit** | Standard lab equipment | Recognizes standard equipment (beakers, test tubes, droppers, flasks, circuit parts) and checks the setup | Beakers, test-tube rack, dropper |
| **Improvised** | Little or no equipment | Recognizes **household substitutes** and labels them with the equipment they replace | Clear plastic cups as beakers, spoon as stirring rod, calamansi as the acid |
| **Paper** | Only pen and paper | Reads a **drawn setup** (e.g. a circuit diagram) and turns it into a working simulation shown in AR over the paper | (Circuits module) A battery, switch, and bulb drawing that lights up when the circuit is closed |
| **Virtual** | Nothing at all | Places the **whole experiment on the desk** in AR, or in a 3D view if AR is not supported | Virtual cups and liquids on the desk; the student "pours" by dragging |

### 8.1 Mixed reality: "fill the gap"

Students can **combine real and virtual materials** in one experiment.

- When a required material is not detected, the app offers three choices:
  1. **Use a substitute.** The app suggests household alternatives from the lesson's substitution list.
  2. **Add a virtual one.** A 3D model of the material appears next to the real setup, anchored to the table (WebXR) or to a printed marker mat.
  3. **Skip with explanation.** Allowed only for optional materials. The app shows the expected result as a short animation.
- Virtual materials follow the **same rules** as real ones. Adding virtual baking soda solution to the real indicator shows the predicted color change, which comes from the lesson's result table.
- The assessment records which materials were real and which were virtual. **Students are not penalized** for using virtual materials.

### 8.2 Mode selection logic

```mermaid
flowchart LR
    S[Start lesson] --> Q1{Teacher allowed modes}
    Q1 --> Q2{Device supports camera?}
    Q2 -->|No| VM[Virtual Mode - 3D view]
    Q2 -->|Yes| Q3{Students choose}
    Q3 --> FK[Full Kit]
    Q3 --> IM[Improvised]
    Q3 --> PM[Paper]
    Q3 --> VR[Virtual]
    VR --> Q4{WebXR immersive-ar available?}
    Q4 -->|Yes| XR[AR on desk via hit-test]
    Q4 -->|No| Q5{Printed marker mat?}
    Q5 -->|Yes| MK[Marker-anchored AR]
    Q5 -->|No| TD[Plain 3D view]
```

### 8.3 Why Paper Mode

- Almost every school has pen and paper, so Paper Mode reaches students who have nothing else.
- It is more hands-on than tapping a screen because students physically create the setup.
- It teaches a real curriculum skill: **drawing and reading scientific diagrams**. MATATAG Grade 5 asks learners to "assemble *and draw* a simple circuit" [R11].
- It reuses the same recognition, simulation, AI Lab Guide, and assessment, so it adds value without much extra complexity.

### 8.4 Challenge Mode (light gamification)

Challenge Mode is an optional layer on top of lessons, not a separate game. It turns the same process skills the rubric measures into visible progress for the group:

- **Bug hunts ("fix the broken setup"):** a story scene with planted mistakes (wrong liquid, missing material, unsafe item) that the group finds and fixes.
- **A mission path** of short local stories (a barangay science fair, a sari-sari store) that branches, so groups choose what comes next. Experiments without a full lesson yet appear as "coming soon".
- **Stars, Sinag points, sunrise levels and six skill medals** (Bronze/Silver/Gold) for safe work, predicting first, careful observation, fixing mistakes, working independently and explaining. Never for speed.
- **Rotating roles** on the shared phone (Camera, Reader, Recorder, Safety Officer) so every member takes part.
- **One class lantern goal** instead of leaderboards, so struggling groups are not discouraged.
- **No loss mechanics:** points are never taken away and a missed week resets nothing.
- Rewards come from the assessment events (see [ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification)), so the game reinforces correct scientific procedure. Game progress stays on the device and does not change teacher scores.

---

## 9. Functional requirements

Priority uses MoSCoW: **M** = Must (needed for the hackathon MVP), **S** = Should, **C** = Could, **W** = Won't this release.

### 9.1 Lesson and mode flow

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-01 | The app lists the available lessons, with grade level, subject, duration, and supported modes. | M |
| FR-02 | Students choose a mode from the modes the teacher allowed. Modes the device cannot support (e.g. no camera) are hidden. | M |
| FR-03 | Every lesson follows the same stages: **Prepare → Predict → Do → Observe → Explain**. | M |
| FR-04 | A step card shows the instruction text, an illustration, the required materials, and the safety notes. Text can be read aloud. | M |
| FR-05 | Lessons are loaded from a versioned JSON file (see [LESSON-SPEC](LESSON-SPEC.md)) and cached for offline use. | M |
| FR-06 | Students can pause and resume a lesson. Progress survives an app restart. | S |

### 9.2 Material and equipment recognition

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-10 | The camera view detects the lesson's materials on the device with a YOLO model (no upload needed). | M |
| FR-11 | Each detected item gets an AR label with its name in the selected language. Improvised items also show the equipment they replace (e.g. "Cup → beaker"). | M |
| FR-12 | A materials checklist ticks off items as they are detected. A detection counts only after it is **confirmed across several frames**. | M |
| FR-13 | Students can confirm an item by hand ("I have this") when detection fails. This is logged as a manual confirmation. | M |
| FR-14 | Detection runs at a reduced frame rate, or on a "Scan" tap, to save battery on low-end phones. | M |
| FR-15 | PPE (safety goggles) detection is available for lessons that require it. | C |

### 9.3 Step verification

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-20 | Each step defines **rule checks** (e.g. objects present, object count, color in range, ordering) evaluated on a "Check my step" tap. | M |
| FR-21 | The result is one of **Correct**, **Not yet** (with the failed rule shown in plain words), or **Unsafe** (blocks progress). | M |
| FR-22 | Color-based checks read the liquid color with **white-reference-card correction** and map it to a pH range. | M |
| FR-23 | When the rule checks are uncertain, the app can ask the vision AI for a **second opinion**. The rule engine's decision has priority. | S |
| FR-24 | The app logs every check attempt, its result, and any self-correction (a failed attempt followed by success without a hint). | M |
| FR-25 | Steps that cannot be checked by camera use a self-report with a photo as evidence. | S |

### 9.4 Prediction and safety

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-30 | Before key steps, students choose or say their **prediction** (multiple choice or color picker). | M |
| FR-31 | After the step, the app compares the actual result with the prediction and explains the difference. | M |
| FR-32 | Safety warnings appear **before** a risky step. The student must acknowledge each one before continuing. | M |
| FR-33 | Unsafe combinations defined in the lesson (e.g. bleach + acid) trigger a blocking alert if they are detected or selected. | M |
| FR-34 | Steps marked "teacher only" (e.g. handling boiling water) ask for teacher confirmation. | S |

### 9.5 Mixed reality ("fill the gap") and Virtual Mode

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-40 | When a required material is missing, the app offers: substitute, add virtual, or skip (optional items only). | M |
| FR-41 | Virtual materials render in 3D next to real ones, anchored with WebXR hit-test where supported or with a printed marker mat. | M |
| FR-42 | Interactions with virtual materials (pour, mix, connect) produce results from the lesson's result table. | M |
| FR-43 | Virtual Mode runs the full experiment with only virtual materials (AR on desk, or a plain 3D fallback). | M |
| FR-44 | The assessment records which materials were real and which were virtual. | M |

### 9.6 AI Lab Guide

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-50 | Students can ask questions anytime by **chat** (typing). | M |
| FR-51 | Students can ask by **voice** (push-to-talk). Answers can be read aloud. | M |
| FR-52 | When a question is asked or "Check" is tapped, the AI Lab Guide receives **context**: the current camera frame (downscaled), the current lesson step, detected objects, failed rule checks, and the selected language. | M |
| FR-53 | The AI Lab Guide follows a **hint ladder**: guiding question → hint → worked explanation. It does not give quiz answers. | M |
| FR-54 | The AI Lab Guide replies in **English, Filipino, or Hiligaynon**, matching the student's language or the teacher's setting. | M |
| FR-55 | When offline, the AI Lab Guide falls back to **prepared hints** stored in the lesson file. | M |
| FR-56 | Teachers set per-lesson AI options: language, hint level (strict / balanced / supportive), and voice on or off. | S |
| FR-57 | Hands-free voice mode (wake by tap-and-hold or a large button; no always-on listening). | S |
| FR-58 | The AI provider and model are configured by environment variables through a provider-agnostic adapter (default: Gemini Flash; alternative: Claude). | M |

### 9.7 Paper Mode

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-60 | Students draw a circuit on a printed grid template (or plain paper) and scan it. | S |
| FR-61 | The app converts the drawing into a **netlist** (components and connections). | S |
| FR-62 | Students see the recognized circuit as an editable diagram and can correct it before it is simulated. | S |
| FR-63 | The app simulates the circuit (DC solver) and shows the result in AR over the paper (bulb lights up, current flow). | S |
| FR-64 | The app detects open circuits and short circuits and explains them. | S |
| FR-65 | Paper Mode for chemistry setups (drawn apparatus labelling). | W |

### 9.8 Teacher dashboard

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-70 | Teachers create classes. Each class has a short **join code**. | M |
| FR-71 | Student groups join with the code and a group name. No individual student accounts are needed. | M |
| FR-72 | A live overview shows each group's current step and status (on track / stuck / safety flag). | M |
| FR-73 | A group detail view shows that group's check attempts, hints used, and predictions. | S |
| FR-74 | A class summary shows the **most common mistakes** (most-failed rules). | S |
| FR-75 | Each group's process score is shown by rubric criterion (see [ASSESSMENT](ASSESSMENT.md)). | M |
| FR-76 | Scores are mapped to DepEd learning competencies. | S |
| FR-77 | Teachers can export scores as **CSV**. | S |

### 9.9 Lesson builder

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-80 | Teachers create a lesson from a form: title, grade, competencies, materials, steps. No coding needed. | C |
| FR-81 | Teachers duplicate an existing lesson and change its text, materials, and AI options. *(Built: text, timing and AI options; materials stay as in the original.)* | S |
| FR-82 | Steps can reuse rule-check templates (object present, count, color range, order). | C |
| FR-83 | Lessons are validated against the schema before publishing. *(Built.)* | C |
| FR-84 | Lessons can be shared with other teachers (export/import JSON). *(Built.)* | C |

### 9.10 Challenge Mode

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-90 | Stars are awarded for safe steps, correct predictions, and self-corrections. | S |
| FR-91 | "Fix the broken setup" puzzles show a setup with one or more planted errors. *(Built: bug hunts.)* | C |
| FR-92 | Missions unlock in order from simple to harder. *(Built: branching mission path.)* | C |
| FR-93 | Class-wide goals with a shared progress bar. *(Built: class lantern.)* | C |
| FR-94 | No individual public leaderboards. | M |
| FR-95 | No loss mechanics: points are never deducted, and streaks pause instead of resetting with a penalty. | M |

### 9.11 Localization

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-100 | The whole UI is available in **English, Filipino, and Hiligaynon**. | M |
| FR-101 | Lesson content (steps, hints, safety notes) is stored per language in the lesson file. | M |
| FR-102 | Scientific terms show the English term alongside the local term (e.g. "Asido (acid)"). | S |
| FR-103 | Text-to-speech uses the best available voice for the language. Where no device voice exists (Hiligaynon), the app plays pre-recorded or pre-generated clips for fixed lesson text. | S |

### 9.12 Offline support

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-110 | The app shell, lessons, 3D models, and the detection model are cached for offline use after the first load. | M |
| FR-111 | Detection, rule checks, color reading, predictions, and safety warnings work **fully offline**. | M |
| FR-112 | Assessment events are queued locally and synced when the device is back online. | M |
| FR-113 | The UI clearly shows the online/offline state and which features need internet (AI chat, voice recognition). | M |
| FR-114 | A teacher can download a class pack (lessons + roster codes) ahead of time. | C |

### 9.13 Low-cost kit guide

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-120 | Each lesson has a printable list of improvised materials with **estimated costs in PHP**. | S |
| FR-121 | A coordinator can tick the materials the school has and see which lessons and modes are possible. | C |

### 9.14 Experiment Finder

Design: [EXPERIMENT-FINDER](EXPERIMENT-FINDER.md) · Catalog: [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-130 | The camera builds a **materials inventory** from confirmed detections, mapped to generic material IDs through the material ontology. | M |
| FR-131 | Students can add and remove inventory items from an illustrated checklist. Manual entries override detections. | M |
| FR-132 | The Finder ranks catalog experiments into **Ready now**, **Almost** (1–2 missing), and **Virtual only** tiers, using the explainable score in the design doc. | M |
| FR-133 | Each suggestion shows an explanation: items found, substitutions used, missing items, and grade/competency. | M |
| FR-134 | Experiments above the allowed safety level or outside the class grade band are hidden. | M |
| FR-135 | Missing items show the cheapest substitute and, where available, an "Add virtual" option. | S |
| FR-136 | Teachers and coordinators can run the Finder from a saved school inventory without the camera. | C |

---

## 10. Non-functional requirements

| ID | Category | Requirement | Target |
|----|----------|-------------|--------|
| NFR-01 | Device support | Runs on Android phones with Chrome, from entry-level devices (2–3 GB RAM, Android 10+) upward | Usable on the team's lowest-spec test phone |
| NFR-02 | Device support | Runs on school laptops (Chrome/Edge) for the teacher dashboard and Virtual Mode | Latest two major browser versions |
| NFR-03 | iOS | Works on iOS Safari without WebXR (marker or plain 3D fallback) | Core lesson flow works |
| NFR-04 | Performance | Detection model size | ≤ 6 MB (quantized, 320 px input) |
| NFR-05 | Performance | Detection latency per inference on a mid-range phone | ≤ 150 ms (WebGPU) / ≤ 400 ms (WASM) |
| NFR-06 | Performance | "Check my step" result (offline rules) | ≤ 1.5 s |
| NFR-07 | Performance | AI Lab Guide first response (online, streaming) | ≤ 4 s to first words on 4G |
| NFR-08 | Performance | First load of the app shell on 4G | ≤ 5 s; later loads ≤ 2 s from cache |
| NFR-09 | Size | Total offline cache for one lesson (shell + model + 3D assets) | ≤ 25 MB |
| NFR-10 | Offline | All non-AI features work with no network | 100% of lesson steps completable offline |
| NFR-11 | Reliability | Assessment events are never lost on network failure | Outbox with retry; idempotent upserts |
| NFR-12 | Accuracy | Object detection on unseen test images | mAP@0.5 ≥ 0.80; per-class recall ≥ 0.85 for required items |
| NFR-13 | Accuracy | pH color range classification under classroom light with reference card | ≥ 85% correct range |
| NFR-14 | Usability | A new group completes "join + choose lesson + mode" without help | ≤ 2 minutes |
| NFR-15 | Usability | Touch targets and text readable at arm's length | Targets ≥ 48 px; body text ≥ 16 px |
| NFR-16 | Accessibility | Color is never the only signal (icons + text for status); WCAG 2.1 AA contrast | AA |
| NFR-17 | Localization | No hardcoded UI strings; all strings in locale files | 100% of strings |
| NFR-18 | Privacy | No faces or personal data sent to the AI provider; frames are cropped/blurred to the work area | See [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md) |
| NFR-19 | Privacy | Student groups are identified by group name + class code only; no student names required | — |
| NFR-20 | Security | AI keys live only in Supabase Edge Function secrets; Row Level Security on all tables | No secrets in client bundle |
| NFR-21 | Security | HTTPS only (camera and WebXR require a secure context) | — |
| NFR-22 | Cost | AI calls only on question or "Check" (never per frame); per-group rate limit | ≤ 6 calls/min/group |
| NFR-23 | Maintainability | TypeScript strict mode; lesson files validated by schema | CI fails on schema errors |
| NFR-24 | Responsive layout | The student and teacher screens work on phones, tablets and desktops (portrait and landscape), in light and dark themes | No horizontal scrolling at 375 px, 768 px and 1440 px (checked by the e2e tests) |
| NFR-24 | Portability | AI provider swappable without code changes (env config) | Switch tested for both providers |

---

## 11. Scope: MVP, stretch, and roadmap

### 11.1 MVP (must ship for Demo Day)

- PWA shell: installable, offline cache, three languages (FR-01–05, FR-100–101, FR-110–113).
- **Experiment Finder** with the 16-experiment catalog (FR-130–FR-135).
- Second full lesson: **baking soda + vinegar balloon**.
- Red-cabbage pH module in **Full Kit**, **Improvised**, and **Virtual** modes.
- On-device detection with AR labels and a materials checklist (FR-10–14).
- Step verification with rule checks and pH color reading (FR-20–22, FR-24).
- Predictions and safety warnings (FR-30–33).
- Fill the gap with at least one virtual material (FR-40–44).
- AI Lab Guide with chat and push-to-talk voice, context-aware, hint ladder, offline hints, swappable provider (FR-50–55, FR-58).
- Teacher dashboard: class, join code, live status, process scores (FR-70–72, FR-75).
- Group-based process assessment with event logging and offline sync.
- APK (Trusted Web Activity) and web build. Complete documentation.

### 11.2 Stretch (if time allows, in priority order)

1. Simple circuits module, including **Paper Mode** (FR-60–64).
2. Stars and class goals from Challenge Mode (FR-90, FR-93).
3. Common-mistakes summary, competency mapping, and CSV export (FR-74, FR-76, FR-77).
4. Teacher AI settings per lesson (FR-56) and lesson duplication (FR-81).
5. Printable low-cost kit guide (FR-120).
6. Vision-AI second opinion for uncertain checks (FR-23).

### 11.3 Roadmap (after the hackathon)

| Horizon | Items |
|---------|-------|
| Next | Full lesson builder (FR-80–84); more chemistry lessons (density, solubility, chemical vs physical change); PPE detection |
| Later | Biology lessons (microscope-free cell models, plant transpiration); physics (pendulum, simple machines) using phone sensors |
| Later | Teacher community lesson library; division-level reports; more languages (Cebuano, Waray, Ilocano) |
| Research | On-device small language model for fully offline AI Lab Guide; Hiligaynon speech recognition |

---

## 12. Success metrics

### 12.1 Product and technical metrics

| Metric | Target | How measured |
|--------|--------|--------------|
| Detection mAP@0.5 (held-out test set) | ≥ 0.80 | Ultralytics validation on unseen photos ([TESTING](TESTING-AND-EVALUATION.md)) |
| Recall for required lesson items | ≥ 0.85 | Per-class recall |
| Step-verification accuracy | ≥ 90% agreement with a human judge | 30+ scripted correct/incorrect setups |
| pH range accuracy with reference card | ≥ 85% | 5 known solutions × 3 lighting conditions |
| Lesson completion rate (pilot groups) | ≥ 80% complete the lesson | Event logs |
| Offline completion | 100% of steps offline | Airplane-mode test |
| AI Lab Guide grounded answers | ≥ 80% of answers reference the actual setup correctly | Rubric rating of 30 sampled conversations |
| AI Lab Guide Socratic compliance | ≥ 90% of first replies are guiding questions/hints, not direct answers | Same sample |

### 12.2 Learning and classroom impact (pilot)

| Metric | Target | How measured |
|--------|--------|--------------|
| Normalized learning gain *g* (Hake) | ≥ 0.3 ("medium") | Pre-test/post-test on the pH competency [R34] |
| Effect size | Report Cohen's *d* | Same data |
| Teacher-reported supervision load | Teacher reports being able to monitor all groups | Short teacher survey |
| Student engagement | ≥ 4/5 average "I enjoyed / I understood" | 5-point Likert exit survey |

### 12.3 Hackathon metrics (judging alignment)

| Judging criterion (weight) | How Sinag Lab addresses it |
|----------------------------|----------------------------|
| Originality & Innovation (20%) | Checks *real* hands-on work; four modes from one lesson; real + virtual mixing; Paper Mode |
| Functionality & UX (20%) | End-to-end flow from join to assessment; simple, consistent lesson structure; voice |
| Technical Implementation (20%) | On-device YOLO via ONNX Runtime Web; color correction; rule engine; provider-agnostic AI adapter; offline sync |
| Design & Presentation (20%) | Polished UI, live demo with real materials, clear pitch ([DEMO-SCRIPT](DEMO-SCRIPT.md)) |
| Completeness & Polish (10%) | APK + web build; complete docs; tested on real devices |
| Educational / Practical Impact (10%) | Aligned with DepEd competencies; built for under-resourced schools; pilot data |

---

## 13. Assumptions, constraints, and dependencies

### 13.1 Assumptions

- Each group has access to **at least one Android phone** with a working camera (teacher's or student's).
- Teachers can direct device use for academic activities, consistent with DepEd Order No. 006, s. 2026 (verify exception wording) [R16][R17].
- Many schools have intermittent internet. DICT reports most public schools are now connected, but quality varies [R32][R33].
- Teachers are willing to prepare cabbage extract before class, or have students do it as homework with adult supervision.

### 13.2 Constraints

- Built by a 3–5 member team in a short hackathon window (see [PHASE-TASKS](PHASE-TASKS.md)).
- Free tiers only during development (Supabase free, Gemini API free tier, Vercel/Netlify free).
- WebXR immersive AR is available only on ARCore-supported Android devices with Chrome [R36]; iOS Safari does not support it [R37].
- Browser speech recognition requires internet on Android and has no Hiligaynon support [R44].
- Hackathon rules: assets must be properly licensed and credited; AI use must be disclosed ([CREDITS](../CREDITS.md)).

### 13.3 Dependencies

| Dependency | Used for | Fallback |
|------------|----------|----------|
| Supabase (Auth, Postgres, Edge Functions) | Accounts, data, AI proxy | Local-only mode (IndexedDB) for demo |
| Gemini API (default) / Anthropic API (alternative) | AI Lab Guide | Switch provider via env; offline prepared hints |
| Roboflow Universe datasets | Training data | Own photos + labelling |
| ONNX Runtime Web | In-browser inference | WASM backend when WebGPU missing |
| Web Speech API | Voice input/output | Typed chat; pre-generated audio clips |

---

## 14. Risks and mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|------------|
| K1 | Detection too slow on low-end phones | Medium | High | 320 px input, quantized model, Web Worker, every-Nth-frame or tap-to-scan; benchmark on day one |
| K2 | Low accuracy on improvised items (no public dataset) | High | High | Collect and label our own photos of local items; manual "I have this" confirmation; vision-AI second opinion |
| K3 | Color reading unreliable under different lights | Medium | High | White reference card, white-patch correction, Lab color + ΔE matching, report **ranges** not exact pH |
| K4 | WebXR not available on demo phone | Medium | Medium | Marker-mat AR fallback, then plain 3D view; test devices early |
| K5 | Voice recognition fails (offline / Filipino) | Medium | Medium | Typed chat always available; test `fil-PH` on real devices |
| K6 | No Hiligaynon TTS voice | High | Low | Show text; pre-generated clips for fixed lesson text |
| K7 | AI Lab Guide gives answers away or hallucinates | Medium | Medium | System prompt with hint ladder; grounding in rule-check results; answer keys excluded from AI context; output length limits |
| K8 | AI free-tier rate limits during demo | Medium | High | Per-group rate limit; cache demo answers; offline hints; switch provider by env |
| K9 | Privacy concerns (minors on camera) | Medium | High | No faces sent; crop to work area; no student names; consent forms for pilot |
| K10 | Scope too large for the timeline | High | High | Strict MVP cut-line; stretch items isolated behind feature flags |
| K11 | Unsafe student behavior with materials | Low | High | Household-safe materials only; bleach excluded; teacher-only steps; blocking safety alerts |
| K12 | APK (TWA) camera or verification issues | Low | Medium | Test early; also submit web build `.zip`; hosted URL |

---

## 15. Open questions

| # | Question | Owner | Status |
|---|----------|-------|--------|
| Q1 | Which exact Gemini Flash model ID is current at build time, and its free-tier limits? | AI/Backend | Check provider docs at P0 |
| Q2 | Does `fil-PH` speech recognition and TTS work on the team's test phones? | Frontend | Spike in P0 |
| Q3 | Can we run a small pilot (with consent) before Demo Day, or only a simulated pilot? | Content/Pedagogy | Open |
| Q4 | Do we need a Hiligaynon language reviewer for lesson text? | Content/Pedagogy | Recommended |
| Q5 | Printed marker mat design: ArUco marker IDs and size | CV/ML | Decide in P5 |
| Q6 | Exact MATATAG competency wording — confirm against the official DepEd curriculum guide | Content/Pedagogy | Open (verify) |

---

## 16. Release plan

Delivery is organized into phases in [PHASE-TASKS.md](PHASE-TASKS.md):

| Phase | Theme | Outcome |
|-------|-------|---------|
| P0 | Setup and technical spikes | Risks K1, K4, K5, K12 retired or mitigated |
| P1 | App shell | Installable, offline, multilingual PWA skeleton |
| P2 | Computer vision | Trained detector running in browser with AR labels |
| P3 | Lesson engine + red-cabbage module | Complete experiment flow in Full Kit/Improvised modes |
| P4 | AI Lab Guide | Context-aware chat and voice |
| P5 | Virtual Mode and fill the gap | Mixed reality working |
| P6 | Assessment and dashboard | Teacher sees process scores |
| — | **MVP cut-line** | Everything above is required for Demo Day |
| P7 | Stretch | Circuits + Paper Mode, Challenge Mode, lesson builder |
| P8 | Quality | Accuracy evaluation, device tests, accessibility |
| P9 | Release and submission | APK, web build, docs, poster, demo rehearsal |
