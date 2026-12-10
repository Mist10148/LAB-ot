# Product Requirements Document (PRD): LAB-ot

> **LAB-ot** plays on two Hiligaynon meanings: *labot* (care and concern) and *lab-ot* (reaching for something). An AI lab partner that helps every Filipino student do real science, with or without a laboratory.

## 1. Document information

| Field | Value |
|-------|-------|
| Product | LAB-ot |
| Document | Product Requirements Document |
| Version | 2.7 (10 December 2026) |
| Status | Approved for the hackathon build. Build status per feature lives in [FEATURES](FEATURES.md), not here |
| Event | Code 99: CSS Hackathon 2027 |
| Track | EdTech (Educational Technology), with AI & Automation components |
| Owners | Product lead (all roles review) |
| Related docs | [ARCHITECTURE](ARCHITECTURE.md) · [PHASE-TASKS](PHASE-TASKS.md) · [LESSON-SPEC](LESSON-SPEC.md) · [AI-LAB-GUIDE](AI-LAB-GUIDE.md) · [ASSESSMENT](ASSESSMENT.md) |

### Revision history

| Version | Date | Change |
|---------|------|--------|
| 1.0 | 2 Dec 2026 | First complete PRD based on the project proposal and background research |
| 1.1 | 3 Dec 2026 | Challenge Mode defined in full (points, medals, missions, bug hunts, roles, class goal) with research-based design rules; lesson builder v0 scope; responsive layout for phone, tablet and desktop (NFR); status of FR-80–FR-95 updated to match the build |
| 2.0 | 3 Dec 2026 | Second proposal revision: **safe improvisation first**. The Experiment Finder and Safety-First Improvisation lead; three modes focused on resource scarcity (Improvised as the main mode, Mixed Reality "fill the gap", Virtual), with standard lab equipment recognized when present; "AI Teacher" renamed **AI Lab Guide**; updated problem evidence (PISA 2022, PNU 2026 policy brief, EDCOM 2); Paper Mode moved to future enhancements; languages are Filipino and English; counts updated (26 catalog experiments, 7 lessons) |
| 2.1 | 4 Dec 2026 | Product renamed from Sinag Lab to **LAB-ot**, including the AI Lab Guide and Challenge Mode points; technical identifiers such as the repository, model files and storage keys keep their earlier names |
| 2.2 | 4 Dec 2026 | Paper Mode centers on **chemistry setups** (drawn apparatus, starting with separating mixtures) to match the rest of LAB-ot; circuit diagrams on paper become a possible later extension (FR-60–FR-62, FR-65, US-12) |
| 2.3 | 6 Dec 2026 | Virtual materials belong to **Virtual mode only** (P5-13). Full Kit counts confirmed physical equipment and Improvised counts confirmed materials or documented substitutes; the earlier Mixed Reality "fill the gap" behaviour (adding a virtual item to a real setup) is removed. A group with missing items switches to Virtual when the lesson and the teacher allow it |
| 2.4 | 6 Dec 2026 | **Paper Mode moves into Virtual mode** as an optional pathway for lessons that explicitly support it (separating-mixtures first), behind its flag and the teacher's Virtual permission; it is not a separate materials mode. Its overlays on the scan and on the printed sheet were built later (P7-31, P7-07), tested on synthetic pages only (P5-14) |
| 2.5 | 7 Dec 2026 | **Sandbox mode** (FR-140–FR-149, on by default since P8-114; `VITE_FEATURE_SANDBOX=false` turns it off): free play with no lesson and no steps, as a Virtual, Real-lab or Mixed sandbox; the rules engine decides every mix from the lessons' own reactions; dangerous pairs blocked or warned; the AI Lab Guide offers help once an on-device matcher recognises the experiment |
| 2.6 | 10 Dec 2026 | Every feature flag on by default since P8-331, Sandbox mode included; eight Challenge Mode medals (Curious scientist added); the **Lab Book** journal and its lab assistant (FR-96, FR-97); open questions updated; target audience and market (§5.4) |
| 2.7 | 10 Dec 2026 | Review cleanup: build status moved to a Status column and ticket IDs taken out of the requirements; measured results next to every target (§10, §12); learner-account requirements (FR-150–FR-155, NFR-26–NFR-27, US-15, Persona D); features added beyond the original goals (§4.5); Paper Mode caveat stated once (§9.7); newest evidence first (§3.1); competitors named (§3.4) |

---

## 2. Summary

LAB-ot is a **mobile-first Progressive Web App (PWA)** that helps students in resource-limited Philippine schools do **real, hands-on science with safe, low-cost, improvised materials**. Instead of requiring a lab kit, it starts from what the group already has. Students point one phone camera at their materials, and the app:

1. **Recognizes the available materials**: cups, spoons, bottles, kitchen ingredients, and basic lab equipment when it is present. Each item gets an AR label that names the equipment it stands in for ("cup → beaker").
2. **Suggests safe experiments those materials allow** through the **Experiment Finder**. Suggestions come only from a curated, safety-reviewed experiment library, never from free-form AI answers. When one or two items are missing, it names a safe local substitute; when the group has too little for a real setup, it offers the lesson's Virtual mode where one exists.
3. **Builds safety into every step (Safety-First Improvisation).** The library holds only safe household materials, the app warns against dangerous combinations (bleach with vinegar or ammonia cleaners), every experiment shows its safety level and precautions, and safety checks happen *before* each step.
4. **Guides the group step by step and checks their real setup** through the camera.
5. **Predicts results and shows safety warnings** before each step proceeds.
6. **Keeps the experiment going when a material is missing**: a documented substitute in Improvised, or the whole lesson in Virtual mode when the lesson and the teacher allow it, so the experiment is not skipped.
7. Answers questions through an **AI Lab Guide**, by voice or chat, in **Filipino or English**. It sees the group's actual setup and asks guiding questions instead of handing out answers. It supports teachers; it does not replace them.
8. **Records a process-based assessment** (step order, safety checks, self-corrections) that the teacher reviews on a dashboard.

The app runs in **three modes focused on resource scarcity**: **Improvised** (the main mode), **Full Kit** (standard lab equipment, when a school has it) and **Virtual**. Virtual materials are used only in Virtual mode; the physical modes never mix them into a real setup.

The hackathon build includes the main module, the **red-cabbage pH indicator**, fully working, plus seven more complete lessons (baking soda balloon, solubility, separating mixtures, magnets, refraction, simple circuits, starch test with iodine) and a curated library of **27 safe household experiments** for the Experiment Finder ([EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md)). **Challenge Mode** (light gamification), a **lesson builder** and **Sandbox mode** are built as well. **Paper Mode** (drawing a setup on paper) is an experimental preview for one lesson ([§9.7](#97-paper-mode-experimental-and-the-circuit-board)).

---

## 3. Problem

### 3.1 Science learning is far behind

- **PISA 2025:** Filipino 15-year-olds scored **373** in science (OECD average 482); only about a third reached baseline proficiency, against about three in four across the OECD. The OECD notes a sampling caveat for the Philippines [R8][R9].
- **The trend:** in PISA 2022 the score was **356** (third from last; OECD average 485), with **23%** at basic proficiency (Level 2) against an OECD average of 76% [R7]. The 2025 result is better but still far behind.
- **TIMSS 2019:** Grade 4 science scored **249**, lowest of 58 participating countries [R10].

### 3.2 Schools lack laboratory resources, facilities and trained teachers

- **A 2026 Philippine Normal University policy brief** names limited resources, inadequate infrastructure, a shortage of qualified science teachers and costly materials as key challenges, noting that many schools, especially in rural and underserved areas, lack adequate laboratory facilities [R89].
- **Facilities and funding are stretched.** EDCOM 2, citing a PIDS study, reported that **70% of public school buildings** require major repair, retrofitting or condemnation [R6]. It has also flagged limited and declining MOOE for science programs: per-learner amounts fell from ₱150 (elementary) and ₱202 (junior high) in 2024 to ₱137 and ₱180 in 2025 [R91].
- **Teachers need support.** EDCOM 2 data for SY 2023–24 show that **over half of all teachers in science have no training in the subject** [R90], which makes it harder to run experiments confidently without proper equipment.
- **Supporting context.** A 2012 official report, cited in the Philippine Senate in 2014, found that only **1,923 of 38,521 public elementary schools** and **2,809 of 7,490 public high schools** had a science laboratory [R1][R2].
- Money set aside for science equipment has gone unspent: in 2015, ₱6.56 billion appropriated over two years for science and math equipment had not yet been used to buy anything [R4].
- The basic classroom shortage is still about **166,000 classrooms** (2026), so dedicated lab rooms are an even lower priority [R5][R6].
- An education-sector estimate puts **about 80% of public schools without science laboratory facilities** (PBEd 2017, cited in [R66]). This and the 2012 counts are the newest school-level lab figures we found; newer DepEd or EDCOM data should replace them when available.
- **Lack of resources is the root problem.** Even when some materials exist, teachers and students often cannot tell which experiments those materials can support *safely*, so practical work is skipped altogether.

### 3.3 What happens in classrooms today

| Situation | What usually happens | Consequence |
|-----------|----------------------|-------------|
| No lab, no equipment | The experiment is replaced by a lecture, a report, or a worksheet. | Students never practice the scientific process. |
| Partial equipment | The experiment is skipped instead of adapted. | Lost practical competencies. |
| Some household materials available | Nobody knows which experiments they can support safely. | Usable materials go unused. |
| Improvised experiment attempted | Done without guidance, sometimes with unsafe products nearby (bleach, strong cleaners). | Wrong results, or a real safety risk. |
| One teacher, 40+ students in 8–10 groups | The teacher cannot watch every group. | Mistakes, unsafe setups, and misconceptions go unnoticed. |
| Assessment | Only the final answer or written report is checked. | Correct, safe procedure is not assessed. |

### 3.4 Gaps in existing digital tools

| Tool type | Examples | What it does well | What it misses for our users |
|-----------|----------|-------------------|------------------------------|
| Free simulations | PhET Interactive Simulations | Free, well-researched, many topics | No hands-on work; nothing checks a real setup; no process assessment |
| Commercial virtual labs | Labster | Rich 3D labs with built-in quizzes | Paid licenses; needs a steady connection and capable devices; English-first |
| AR lab and kit apps | Kit-based AR science apps | Engaging AR visuals | Assume a complete lab or a purchased kit; mostly label objects or play animations; do not check what students built |

LAB-ot differs in starting from household materials the group already has, checking the real setup step by step, working offline, and supporting Filipino.

- Very few are designed around **improvised, household materials**, support **Filipino**, work **offline**, or run on **low-end Android phones**.
- Very few tools assess the **process** (step order, safety, self-correction) rather than only the final answer.

### 3.5 Problem statement

> Students in resource-limited Philippine schools lack the laboratory rooms, equipment, materials and supervision they need to do safe, hands-on science experiments. Teachers and students rarely know which experiments can be done *safely* with the low-cost materials they already have, and improvised experiments, when attempted, may be done incorrectly or unsafely. Existing digital tools either replace hands-on work entirely or assume complete lab equipment, and they rarely support Filipino, offline use, or process-based assessment.

---

## 4. Goals and non-goals

### 4.1 General objective

To develop a mobile AI lab assistant that enables students in resource-limited Philippine schools to perform **guided, safe, hands-on science experiments using improvised, low-cost materials**.

### 4.2 Specific objectives

| ID | Objective | Measured by |
|----|-----------|-------------|
| O1 | Develop a computer-vision model that recognizes common household materials and basic lab equipment. | Precision/recall on a held-out test set ([TESTING](TESTING-AND-EVALUATION.md)) |
| O2 | Build an **Experiment Finder** that suggests safe, curriculum-aligned experiments based on recognized materials. | Suggestions match a teacher's judgement for 10 sample inventories; no suggestion above the allowed safety level |
| O3 | Implement step-by-step verification of the student's real setup. | Step-verification accuracy on scripted test runs |
| O4 | Implement safety warnings and result predictions before each step, including warnings against dangerous combinations. | Every safety-critical step has a warning; every dangerous pair in the hazard list is flagged |
| O5 | Keep experiments possible when materials are missing. | Every module offers documented substitutes in Improvised or a complete Virtual mode (virtual materials are used only in Virtual mode) |
| O6 | Develop an AI Lab Guide with voice and chat that responds based on the student's actual setup. | Rubric-rated answer relevance; Socratic behavior checks; red-team safety checks |
| O7 | Create a process-based assessment and teacher dashboard. | Dashboard shows per-group process scores mapped to competencies |
| O8 | Support Filipino and English, offline use, and low-end Android phones. | Device test matrix; offline lesson completion |
| O9 | Measure learning impact through a small pre-test and post-test study. | Normalized gain *g* and effect size |

### 4.3 Hackathon goals (what judges will see)

1. The **Experiment Finder**: scan a table of household items and get ranked, safety-reviewed experiment suggestions, with a warning when a dangerous product (such as bleach) is nearby.
2. One complete, polished experiment (red-cabbage pH) that runs end to end in **Improvised**, **Full Kit** and **Virtual** modes.
3. Live camera recognition with AR labels, step verification, a safety warning, and a prediction.
4. A **missing-material** moment: Improvised offers a documented substitute, and a group with too little switches to Virtual mode without losing its progress.
5. An AI Lab Guide conversation, by voice and by chat, that refers to what the camera sees, including one exchange in Filipino.
6. A teacher dashboard showing the recorded process assessment.
7. An installable build (APK plus web build) and complete documentation.

### 4.4 Non-goals (for this release)

- A full curriculum. Eight lessons are built; others are on the roadmap.
- Paper Mode as a finished feature, or for every lesson. It is an experimental preview for one lesson ([§9.7](#97-paper-mode-experimental-and-the-circuit-board)).
- Native iOS AR. iOS falls back to marker-based or plain 3D views.
- Replacing the teacher. The AI Lab Guide supports the teacher; it does not grade high-stakes exams or make final decisions about students.
- Face recognition, student identification by camera, or any biometric feature.
- Continuous video action recognition. We verify the setup **at checkpoints** instead.
- Hazardous experiments. The library has no open flames, strong chemicals or high voltage; lessons use only household-safe materials or teacher-handled steps.

### 4.5 Features added beyond the original goals

Several features were built after the goals above were set. Each one is kept only because it serves a goal; the rest of the team's time goes to the open items in §11.1 and §15.

| Feature | Goal it serves | Decision |
|---------|----------------|----------|
| Sandbox mode (free play) | O5 (keep experimenting without a full kit) and O4 (the same hazard rules apply) | Keep; ask a teacher to review its content |
| Lab Book journal and its assistant | O7 (engagement that rewards process) | Keep; local only, no new data |
| Optional learner accounts | O8 (solo learners keep progress across phones) | Keep, with the requirements in §9.16 |
| Shared AR Lab (laptop helper) | Not tied to a goal | Post-hackathon; not part of the demo |
| Physics engines and model-detail levels | O8 (low-end phones get a lighter bench) | Keep; already chosen per device |
| Paper Mode | Future enhancement (§11.2.1) | Experimental, one lesson only |

Risk K10 (scope too large) has partly come true: the open items are now device tests, the hosted deploy and the APK, not features.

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
- They use Filipino and English in class and read English instructions slowly.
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

**Persona D: Bea, a Grade 8 student studying at home**

- Her class has no science lab, and she wants to try an experiment her teacher mentioned. She uses her mother's phone in the evening.
- *Needs:* to do a lesson alone, safely, with an adult nearby for riskier steps, and to keep her progress when she later uses another phone.
- *Pain points:* no teacher to ask, a shared phone that may be cleared, and a mother who wants to know what data the app keeps.

### 5.3 Design principles derived from users

1. **One phone, many hands.** Hands-free voice, large touch targets, and screens readable from arm's length.
2. **Never a dead end.** Every lesson has an alternative: an improvised material, a documented substitute in Improvised mode, or the whole lesson in Virtual mode (with the experimental Paper Mode where a lesson supports it; today only separating-mixtures).
3. **Guide, don't tell.** Hints come before answers, so students still have to think.
4. **Same structure every lesson.** Every experiment follows *Prepare → Predict → Do → Observe → Explain*, so students learn the routine.
5. **Local first.** Local materials, local languages, local prices, and offline use.
6. **Teacher stays in charge.** The teacher sets the hint level, language, and strictness for each lesson.

### 5.4 Target audience and market

**Who LAB-ot is for**

| Segment | Who | What LAB-ot gives them |
|---------|-----|------------------------|
| **Primary: public schools without a science lab** | Grade 5–10 science classes in Philippine public schools, working in groups around one phone | Real experiments with household materials (Improvised mode), checked step by step, in Filipino or English |
| **Science teachers, especially those not trained in science** | Teachers with large sections, little equipment, and often no science training | Ready-made, safety-reviewed lessons, a live dashboard and process-based scores without extra paperwork |
| **Partially equipped schools** | Schools with some beakers and test tubes but no complete sets | Full Kit mode for the equipment they have, the Experiment Finder for what it allows, and Virtual mode for the rest |
| **School heads and science coordinators** | People who plan lab resources | Which lessons can run with the school's materials, and a printable low-cost kit list |
| **Learners on their own** | A student with no class, or a curious adult | Solo mode and optional learner accounts, with stricter AI limits and an adult check for S2 experiments |

**How big the need is**

- In a 2012 official report, only **1,923 of 38,521 public elementary schools** and **2,809 of 7,490 public high schools** had a science laboratory [R1][R2]. About **80%** of public schools are still estimated to lack science laboratory facilities (PBEd 2017, cited in [R66]).
- Over half of all teachers in science have no training in the subject [R90].
- Most public schools are now connected to the internet, but quality varies [R32][R33]; LAB-ot runs offline after the first visit.

**Why it fits this market**

- **No new hardware.** One Android phone per group, which the teacher or a student usually already has, plus household materials.
- **No cost to the school.** LAB-ot is a free web app that installs from the browser; the AI and backend run on free tiers during development (§13.2).
- **Built for the setting.** Offline-first, low-end phones, Filipino and English, and lessons mapped to DepEd competencies.

**Beyond the first market (see §11.3):** more lessons across chemistry, biology and physics; a teacher community lesson library; division-level reports; and regional languages as auxiliary support.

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
| US-06 | use a documented substitute, or switch to Virtual mode, when a material is missing | we don't have to skip the experiment | FR-40–FR-43 |
| US-07 | ask the AI Lab Guide a question by voice while our hands are busy | we don't need to stop and type | FR-50–FR-58 |
| US-08 | get hints instead of answers | we still figure it out ourselves | FR-53 |
| US-09 | use the app in Filipino or English | we understand the instructions | FR-100–FR-103 |
| US-10 | keep going with the lesson when the internet drops | we can finish the experiment | FR-110–FR-114 |
| US-11 | earn stars for safe, careful work | we stay motivated | FR-90–FR-94 |
| US-12 *(experimental, one lesson)* | draw our lab setup on paper and have it labelled and checked | we can plan a setup and spot mistakes before handling materials | FR-60–FR-62 |
| US-13 | scan the things on our table and see which experiments we can do | we can do science with what we already have | FR-130–FR-134 |
| US-14 | see what is missing for an experiment and what we can use instead | we don't give up because one item is missing | FR-133, FR-135 |
| US-15 *(solo learner)* | keep my own progress in an optional account and get it back on another phone | I don't lose my medals and lessons when the phone changes | FR-150–FR-155 |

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
    A[Join class with code] --> FF[Experiment Finder: scan what we have]
    FF --> SC[Safety check: dangerous products nearby?]
    SC --> B[Pick a suggested lesson]
    B --> C{Pick mode}
    C -->|Improvised| D[List or scan materials]
    C -->|Full Kit| D
    C -->|Virtual| V[Place experiment on desk in AR]
    D --> E{All required materials confirmed?}
    E -->|Yes| F[Step card: do the step]
    E -->|No| G[Improvised: accept a documented substitute]
    E -->|No| SW[Switch to Virtual if allowed]
    G --> F
    SW --> V
    V --> F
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

1. **Join.** The group leader opens LAB-ot and enters the class code from the board. The group picks its group name.
2. **Find.** They open the **Experiment Finder** and sweep the camera over the table. It recognizes cups, a spoon, and a bottle, and they tick "vinegar", "calamansi", and "red cabbage" from the checklist. A bottle of bleach is on the next table, so the Finder's safety check reminds them it must never be mixed with vinegar or calamansi. The Finder suggests *"Natural pH Indicator: Red Cabbage"* as **Ready now** and *"Baking soda balloon"* as **Almost** (missing: balloon → use a small plastic bag).
3. **Choose.** They choose *"Natural pH Indicator: Red Cabbage"*. The app picks *Improvised Mode* because the inventory has cups instead of beakers.
4. **Prepare.** The app shows the materials list with pictures: cups, spoon, cabbage extract, calamansi, vinegar, baking soda, soap, and the white reference card. They point the camera at the table, and detected items get AR labels such as *"Cup → used as a beaker"*. Baking soda is missing, so the app offers its documented substitute for this lesson; if the group has none, it finds the item or continues in Virtual mode.
5. **Predict.** Before they add calamansi juice to the purple extract, the app asks: *"What color do you think it will turn?"* The group picks "pink/red".
6. **Safety.** The step card shows: *"Use only a few drops. Do not taste. Wipe spills."*
7. **Do and check.** They add the juice and tap **Check my step**. The camera confirms the cup is present and reads the liquid's color against the white card: "red-pink, acidic range (about pH 2–3)". Their prediction was correct, so they earn a star.
8. **Missing item.** The group uses the accepted substitute, which stays labelled as a substitute in the materials list and in the teacher's timeline.
9. **Ask.** A student asks by voice in Filipino: *"Bakit hindi nagbago ang kulay?"* ("Why didn't the color change?"). The AI Lab Guide sees that the soap cup has too little extract and responds with a guiding question.
10. **Explain.** At the end, the group arranges the cups from acidic to basic and answers two short reflection questions.
11. **Teacher view.** Ma'am Liza's dashboard shows that Group 3 completed the lesson with 1 self-correction, 4 of 5 correct predictions, and all safety steps confirmed.

### 7.3 Teacher journey

1. **Set up the class.** Sign in, then **Create class** (grade and section). The app generates a join code.
2. **Assign a lesson.** Choose the lesson, the allowed modes, the AI Lab Guide language, the hint level, and whether voice is allowed.
3. **Monitor.** A live grid shows each group's status (on track, stuck, or safety flag) and its current step.
4. **Intervene.** Tap a "stuck" group to see its last checks and its questions to the AI Lab Guide.
5. **Review.** After class, check process scores, common mistakes, and competency coverage, then export a CSV.

---

## 8. Three modes, focused on resource scarcity

Every lesson is written once. The mode decides **where the materials come from**. The steps, predictions, safety checks, AI Lab Guide, and assessment stay the same.

| Mode | For groups that have… | What the camera does | Example (red-cabbage pH) |
|------|------------------------|----------------------|--------------------------|
| **Improvised** (main focus) | Safe household and low-cost materials | Recognizes items like cups, spoons, bottles, droppers and kitchen ingredients, labels them with the equipment they replace, and checks the setup step by step | Clear plastic cups as beakers, a spoon as the stirring rod, calamansi as the acid |
| **Full Kit** (standard equipment) | The lesson's lab equipment | Checks the kit before the first step, then checks the real setup step by step; counts only confirmed physical equipment | Beakers, a stirring rod and the five test liquids |
| **Virtual** | No materials at all | Places the **whole experiment on the desk** in AR, or in a 3D view if AR is not supported | Virtual cups and liquids; students pour with a drag or a button |

**Trade-offs.** Improvised Mode gives the most authentic hands-on experience. Full Kit serves schools that have the equipment. Virtual Mode guarantees access but offers less physical practice. Virtual materials stay in Virtual mode: a physical setup is never completed with virtual items. The app always encourages the most hands-on option available: the Finder ranks "Ready now" experiments first, and Virtual is offered only when nothing real is available.

**Standard equipment, when present.** Schools that do have beakers, droppers or test tubes are not left out: the same lessons recognize standard lab equipment too (the Full Kit mode, `full_kit` in the code). Improvised materials are the focus; complete lab equipment is never required. A group that chooses Full Kit first confirms every required material in the lesson's quantity (a checklist is enough; a camera scan is optional and only suggests items), and Full Kit offers no virtual stand-ins. If something is missing, the app names it and the quantity still needed. The group can then continue the same session in Improvised or Virtual, keeping its progress, when the lesson, the device and the teacher's assignment allow it; otherwise it stays at the check with next steps.

### 8.1 Missing materials

Virtual materials are used **only while the group is in Virtual mode**. Full Kit and Improvised never add a virtual item to a real setup.

- **Full Kit** counts only physical equipment the group confirmed. Before the first step the group confirms every required item; a missing item is named with the quantity still needed, and the group can continue the same session in Improvised or Virtual when allowed.
- **Improvised** counts confirmed physical materials and documented substitutes the group explicitly accepts. Before the lesson the group lists what it has. When an item goes missing during the steps, the materials list offers "We have it" and the same documented substitutes for that lesson, clearly labelled as substitutes. An item with no documented substitute must be found, or the group moves to Virtual when allowed.
- **Virtual** runs the whole experiment with virtual materials on the bench (or the circuit board in the circuits lesson). Virtual materials follow the **same rules** as real ones: results come from the reaction engine and the lesson's result table.
- The assessment records how each material was covered (`material_detected` with its source, `gap_filled` with `how: "substitute"`). Sessions saved before this rule may hold virtual fills from a physical mode: they still load and keep their events, but those items count as missing again until the group confirms them or accepts a substitute. **Students are not penalized** for using Virtual mode.

### 8.2 Safety-First Improvisation

Because improvised experiments use household materials, safety is built into every step, not added at the end:

- **A curated, safety-reviewed library.** The Experiment Finder only suggests experiments from the catalog, never from free-form AI answers. Only safe, non-toxic household materials are in it.
- **No dangerous categories.** No open flames handled by students, no strong chemicals or cleaning products, no wall sockets or high voltage (circuits use small batteries only).
- **Dangerous-combination warnings.** A hazard list (`lessons/hazards.json`, sourced from health-agency guidance [R85][R86][R87]) names products that are never part of an experiment (bleach, ammonia cleaners, muriatic acid, drain cleaner, rubbing alcohol, hydrogen peroxide) and the pairs that must never be mixed: bleach with vinegar or any acid (chlorine gas), bleach with ammonia (chloramine), bleach with rubbing alcohol, hydrogen peroxide with vinegar (peracetic acid), and drain cleaner with acids. The Finder warns when such a product is nearby; every prep step asks the group to confirm bleach is away (warning when the camera sees a bottle that might be bleach, until the custom model learns the `bleach_bottle` class); and the AI Lab Guide's reply filter blocks any advice to mix a dangerous pair.
- **Safety levels and precautions.** Every experiment shows its level (S1 safe for groups, S2 teacher supervision) and the precautions it needs (protect eyes, wipe spills, adult handles hot water).
- **Checks before, not after.** Each step's safety notes must be acknowledged before the step can be checked, and an unsafe item on the table blocks the step. A step that uses a sharp item, a chemical or hot water (including a documented substitute the group accepted) waits until an adult confirms they are watching ([PRIVACY-AND-SAFETY §4](PRIVACY-AND-SAFETY.md#4-lab-safety-rules-all-lessons)).

### 8.3 Mode selection logic

```mermaid
flowchart LR
    S[Start lesson] --> Q1{Teacher allowed modes}
    Q1 --> Q2{Device supports camera?}
    Q2 -->|No| VM[Virtual Mode - 3D view]
    Q2 -->|Yes| Q3{What does the group have?}
    Q3 -->|Household materials or substitutes| IM[Improvised]
    Q3 -->|The lesson's lab equipment| FK[Full Kit]
    Q3 -->|Not enough for a real setup| VR[Virtual]
    VR --> Q4{WebXR immersive-ar available?}
    Q4 -->|Yes| XR[AR on desk via hit-test]
    Q4 -->|No| TD[Plain 3D view]
```

Marker-anchored AR with a printed mat sits between WebXR and the plain 3D view: the camera overlay finds the four ArUco markers of the printed reference mat and stands the bench on it ([spikes/marker.md](spikes/marker.md)).

**Paper Mode: an optional Virtual pathway (experimental preview, one lesson).** Paper Mode is not a fourth mode and not a way to provide physical materials. Inside Virtual mode, a lesson that supports it lets the group draw a step's setup on paper instead of using the on-screen bench, and get it named and checked. Details and limits: [§9.7](#97-paper-mode-experimental-and-the-circuit-board).

### 8.4 Challenge Mode (light gamification)

Challenge Mode is an optional layer on top of lessons, not a separate game. It turns the same process skills the rubric measures into visible progress for the group:

- **Bug hunts ("fix the broken setup"):** a story scene with planted mistakes (wrong liquid, missing material, unsafe item) that the group finds and fixes.
- **A mission path** of short local stories (a barangay science fair, a sari-sari store) that branches, so groups choose what comes next. Experiments without a full lesson yet appear as "coming soon".
- **Stars, LAB-ot points, sunrise levels and eight skill medals** (Bronze/Silver/Gold) for safe work, predicting first, careful observation, fixing mistakes, working independently, explaining, the **Safety Steward** medal for spotting dangerous combinations, and the **Curious scientist** medal for experiments found in Sandbox mode (seven medals when Sandbox mode is turned off). Never for speed.
- **Limited Kit Challenge:** a weekly kit, the same on every phone in the class, dealt from the Experiment Finder. The group finds the experiment the kit allows, spots the item that must stay out of the lab, and picks a safe substitute. This is the "teacher-made puzzle with limited materials" idea from the proposal.
- **Mini-games:** *Safe or Not?*, *Never Mix* (dangerous pairs from the hazard list mixed with safe ones) and *Colour Detective*.
- **Lab Book:** a lab journal of every material, lesson and lab tool the group has found, in English and Filipino: what it is, when it was first found, what each lesson taught, how to use each tool and a safety tip. Pages not found yet stay pencilled in with a hint, and a lab assistant answers questions about the page and keeps the group's notes ([plan](plans/lab-book-journal.md)).
- **Rotating roles** on the shared phone (Camera, Reader, Recorder, Safety Officer) so every member takes part.
- **One class lantern goal** instead of leaderboards, so struggling groups are not discouraged.
- **No loss mechanics:** points are never taken away and a missed week resets nothing.
- Rewards come from the assessment events (see [ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification)), so the game reinforces correct scientific procedure. Game progress stays on the device and does not change teacher scores.

---

## 9. Functional requirements

Priority uses MoSCoW: **M** = Must (needed for the hackathon MVP), **S** = Should, **C** = Could, **W** = Won't this release.

### 9.1 Lesson and mode flow

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-01 | The app lists the available lessons, with grade level, subject, duration, and supported modes. | M | Built |
| FR-02 | Students choose a mode from the modes the teacher allowed. Modes the device cannot support (e.g. no camera) are hidden. | M | Built |
| FR-03 | Every lesson follows the same stages: **Prepare → Predict → Do → Observe → Explain**. | M | Built |
| FR-04 | A step card shows the instruction text, an illustration, the required materials, and the safety notes. Text can be read aloud. | M | Built |
| FR-05 | Lessons are loaded from a versioned JSON file (see [LESSON-SPEC](LESSON-SPEC.md)) and cached for offline use. | M | Built |
| FR-06 | Students can pause and resume a lesson. Progress survives an app restart. | S | Built |

### 9.2 Material and equipment recognition

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-10 | The camera view detects the lesson's materials on the device with a YOLO model (no upload needed). | M | Built |
| FR-11 | Each detected item gets an AR label with its name in the selected language. Improvised items also show the equipment they replace (e.g. "Cup → beaker"). | M | Built |
| FR-12 | A materials checklist ticks off items as they are detected. A detection counts only after it is **confirmed across several frames**. | M | Built |
| FR-13 | Students can confirm an item by hand ("I have this") when detection fails. This is logged as a manual confirmation. | M | Built |
| FR-14 | Detection runs at a reduced frame rate, or on a "Scan" tap, to save battery on low-end phones. | M | Built |
| FR-15 | PPE (safety goggles) detection is available for lessons that require it. | C | Not started |

### 9.3 Step verification

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-20 | Each step defines **rule checks** (e.g. objects present, object count, color in range, ordering) evaluated on a "Check my step" tap. | M | Built |
| FR-21 | The result is one of **Correct**, **Not yet** (with the failed rule shown in plain words), or **Unsafe** (blocks progress). | M | Built |
| FR-22 | Color-based checks read the liquid color with **white-reference-card correction** and map it to a pH range. | M | Built |
| FR-23 | When the rule checks are uncertain, the app can ask the vision AI for a **second opinion**. The rule engine's decision has priority. | S | Built (needs server) |
| FR-24 | The app logs every check attempt, its result, and any self-correction (a failed attempt followed by success without a hint). | M | Built |
| FR-25 | Steps that cannot be checked by camera use a self-report with a photo as evidence. | S | Built |

### 9.4 Prediction and safety

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-30 | Before key steps, students choose or say their **prediction** (multiple choice or color picker). | M | Built |
| FR-31 | After the step, the app compares the actual result with the prediction and explains the difference. | M | Built |
| FR-32 | Safety warnings appear **before** a risky step. The student must acknowledge each one before continuing. | M | Built |
| FR-33 | Unsafe combinations defined in the lesson (e.g. bleach + acid) trigger a blocking alert if they are detected or selected. | M | Built |
| FR-34 | Steps marked "teacher only" (e.g. handling boiling water) ask for teacher confirmation. | S | Built |

### 9.5 Missing materials and Virtual Mode

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-40 | When a required material is missing in a physical mode, the app offers: confirm it by hand, a documented substitute (Improvised only), or another mode when allowed. It never offers a virtual stand-in. | M | Built |
| FR-41 | In Virtual mode, virtual materials render in 3D on the bench, anchored with WebXR hit-test where supported, then on the printed marker mat through the camera overlay, otherwise in a plain 3D view. | M | Built |
| FR-42 | Interactions with virtual materials (pour, mix, connect) produce results from the lesson's result table. | M | Built |
| FR-43 | Virtual Mode runs the full experiment with only virtual materials (AR on desk, or a plain 3D fallback). | M | Built |
| FR-44 | The assessment records how each material was covered (confirmed, camera, documented substitute) and the session's mode. | M | Built |

### 9.6 AI Lab Guide

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-50 | Students can ask questions anytime by **chat** (typing). | M | Built |
| FR-51 | Students can ask by **voice** (push-to-talk). Answers can be read aloud. | M | Built (phone check pending) |
| FR-52 | When a question is asked or "Check" is tapped, the AI Lab Guide receives **context**: the current camera frame (downscaled), the current lesson step, detected objects, failed rule checks, and the selected language. | M | Built |
| FR-53 | The AI Lab Guide follows a **hint ladder**: guiding question → hint → worked explanation. It does not give quiz answers. | M | Built |
| FR-54 | The AI Lab Guide replies in **Filipino or English** (including Taglish), matching the student's language or the teacher's setting. | M | Built |
| FR-55 | When offline, the AI Lab Guide falls back to **prepared hints** stored in the lesson file. | M | Built |
| FR-56 | Teachers set per-lesson AI options: language, hint level (strict / balanced / supportive), and voice on or off. | S | Built |
| FR-57 | Hands-free voice mode (wake by tap-and-hold or a large button; no always-on listening). | S | Built (phone check pending) |
| FR-58 | The AI provider and model are configured by environment variables through a provider-agnostic adapter (default: Gemini Flash; alternative: Claude). | M | Built |

### 9.7 Paper Mode (experimental) and the circuit board

Paper Mode is an **experimental preview**, not a finished or validated feature, and it exists for one lesson (separating-mixtures) only. Inside Virtual mode, students draw a step's apparatus on the printed setup sheet or on plain paper, scan and straighten the page on the device, have the apparatus named (by AI on request, or by hand), correct the diagram and get a deterministic setup check. After a pass, labels and pour arrows are drawn over a photo of the page and, for the printed sheet, live over the sheet; the step's pour can be replayed on the bench. **It has been tested on synthetic pages only**: recognition has not been measured on real hand drawings, and the real-phone test is still open, so no accuracy is claimed. The on-screen bench is always the other option, and a feature flag turns Paper Mode off. FR-63 and FR-64 are built separately for the simple-circuits lesson as a tap-to-build circuit board.

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-60 | Students draw a lab setup on a printed setup sheet and scan it. | C | Experimental (one lesson) |
| FR-61 | The app names the drawn **apparatus** and how liquids flow between them, using the lesson's materials. | C | Experimental (one lesson; accuracy not measured) |
| FR-62 | Students see the recognized setup as an editable labelled diagram, correct it, and get a setup and safety check. | C | Experimental (one lesson) |
| FR-63 | The app simulates the circuit (DC solver) and shows the result (bulb lights up by power, current-carrying parts highlighted). | S | Built |
| FR-64 | The app detects open circuits and short circuits and explains them. | S | Built |
| FR-65 | Paper Mode for circuit diagrams (drawn circuit to netlist, reusing the circuit board and solver). | W | Not started |
| FR-66 | Paper Mode for the other lessons, not only separating-mixtures: each lesson gets its own apparatus list, setup rules and checks, reviewed by a teacher, and the feature stays labelled experimental until real-phone and hand-drawing tests pass. | W | Not started |

### 9.8 Teacher dashboard

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-70 | Teachers create classes. Each class has a short **join code**. | M | Built |
| FR-71 | Student groups join with the code and a group name. No individual student accounts are needed (learner accounts are optional, §9.16). | M | Built |
| FR-72 | A live overview shows each group's current step and status (on track / stuck / safety flag). | M | Built |
| FR-73 | A group detail view shows that group's check attempts, hints used, and predictions. | S | Built |
| FR-74 | A class summary shows the **most common mistakes** (most-failed rules). | S | Built |
| FR-75 | Each group's process score is shown by rubric criterion (see [ASSESSMENT](ASSESSMENT.md)). | M | Built |
| FR-76 | Scores are mapped to DepEd learning competencies. | S | Built (competency wording not yet verified, Q6) |
| FR-77 | Teachers can export scores as **CSV**. | S | Built |

### 9.9 Lesson builder

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-80 | Teachers create a lesson from a form: title, grade, competencies, materials, steps. No coding needed. | C | Not started (copy-and-edit only, FR-81) |
| FR-81 | Teachers duplicate an existing lesson and change its text, materials, and AI options. | S | Built (text, timing and AI options; materials stay as in the original) |
| FR-82 | Steps can reuse rule-check templates (object present, count, color range, order). | C | Not started |
| FR-83 | Lessons are validated against the schema before publishing. | C | Built |
| FR-84 | Lessons can be shared with other teachers (export/import JSON). | C | Built |

### 9.10 Challenge Mode

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-90 | Stars are awarded for safe steps, correct predictions, and self-corrections. | S | Built |
| FR-91 | "Fix the broken setup" puzzles show a setup with one or more planted errors. | C | Built |
| FR-92 | Missions unlock in order from simple to harder. | C | Built |
| FR-93 | Class-wide goals with a shared progress bar. | C | Built |
| FR-94 | No individual public leaderboards. | M | Built |
| FR-95 | No loss mechanics: points are never deducted, and streaks pause instead of resetting with a penalty. | M | Built |
| FR-96 | A **Lab Book** journal lists the materials, lessons and lab tools the group has found, with search (English and Filipino), a Found / Not yet filter, progress, locked pages with hints and Play again. It is worked out from local sessions and stores nothing of its own. | S | Built |
| FR-97 | A lab assistant in the Lab Book answers questions about the open page and keeps the group's notes. | C | Built (needs server) |

### 9.11 Localization

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-100 | The whole UI is available in **Filipino and English**. | M | Built |
| FR-101 | Lesson content (steps, hints, safety notes) is stored per language in the lesson file. | M | Built |
| FR-102 | Scientific terms show the English term alongside the local term (e.g. "Asido (acid)"). | S | Built |
| FR-103 | Text-to-speech uses the best available voice for the language, and falls back to on-screen text when no device voice exists. | S | Built |

### 9.12 Offline support

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-110 | The app shell, lessons, 3D models, and the detection model are cached for offline use after the first load. | M | Built |
| FR-111 | Detection, rule checks, color reading, predictions, and safety warnings work **fully offline**. | M | Built |
| FR-112 | Assessment events are queued locally and synced when the device is back online. | M | Built |
| FR-113 | The UI clearly shows the online/offline state and which features need internet (AI chat, voice recognition). | M | Built |
| FR-114 | A teacher can download a class pack (lessons + roster codes) ahead of time. | C | Not started |

### 9.13 Low-cost kit guide

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-120 | Each lesson has a printable list of improvised materials with **estimated costs in PHP**. | S | Built |
| FR-121 | A coordinator can tick the materials the school has and see which lessons and modes are possible. | C | Partial (checklist in the Finder; no saved school list) |

### 9.14 Experiment Finder

Design: [EXPERIMENT-FINDER](EXPERIMENT-FINDER.md) · Catalog: [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md)

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-130 | The camera builds a **materials inventory** from confirmed detections, mapped to generic material IDs through the material ontology. | M | Built |
| FR-131 | Students can add and remove inventory items from an illustrated checklist. Manual entries override detections. | M | Built |
| FR-132 | The Finder ranks catalog experiments into **Ready now**, **Almost** (1–2 missing), and **Virtual only** tiers, using the explainable score in the design doc. | M | Built |
| FR-133 | Each suggestion shows an explanation: items found, substitutions used, missing items, and grade/competency. | M | Built |
| FR-134 | Experiments above the allowed safety level or outside the class grade band are hidden. | M | Built |
| FR-135 | Missing items show the cheapest substitute. A virtual-only suggestion starts the lesson in Virtual mode, and only when the lesson has Virtual and the teacher's assignment allows it. | S | Built |
| FR-136 | Teachers and coordinators can run the Finder from a saved school inventory without the camera. | C | Partial (checklist in the Finder; no saved school list) |
| FR-137 | The Finder has a **safety check**: the group marks hazardous products nearby (bleach, cleaners, alcohol, peroxide) and the app lists every dangerous pair with what it makes and why, from the sourced hazard list. | M | Built |
| FR-138 | Suggestions come only from the curated catalog; the AI may explain a suggestion but never invents an experiment. | M | Built |

### 9.15 Sandbox mode (free play)

Design: [plan](plans/sandbox-mode.md). On by default.

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-140 | A **Sandbox** entry on Home and in the Lessons list opens a picker: **Virtual**, **Real lab** or **Mixed**. Under Virtual, Paper Mode is offered when its flag is on. | S | Built |
| FR-141 | The Virtual sandbox has a searchable shelf (English and Filipino) of every pourable liquid, the bench's containers, the other virtual materials (to look at) and the household chemicals that must never be mixed; anything can be put on the 2D or 3D bench with buttons. | S | Built |
| FR-142 | Every material has a **"What is this?" card** built only from existing data: what it is and does, how it is used (Lab Almanac), how to handle it (lesson safety notes), never-mix reasons with sources, and the lessons and experiments that use it. | S | Built |
| FR-143 | Every mix goes through the rules engine over one reaction table built from the lessons' `virtual` reactions. A mix the data doesn't know shows **"Nothing visible happens"**, never an invented reaction. | S | Built |
| FR-144 | A dangerous pair from `hazards.json` is **blocked** in the Virtual sandbox and gets a **stop warning** in the Real lab, with the reason and the source. | M | Built |
| FR-145 | S2 materials follow the adult rule (a student alone is asked once; the class's supervision setting decides in a class); S3 never exists. | M | Built |
| FR-146 | The Real lab reuses the Finder's scan and corrections; the group reports what it poured with buttons, and the app says what the lesson data expects and asks what they saw, never claiming to have seen it. The Mixed sandbox marks scanned items on the shelf and logs real pours next to virtual ones. | S | Built |
| FR-147 | An on-device matcher recognises the experiment from the action log (confidence ≥ 0.6, a 0.15 lead, two pours) and the AI Lab Guide offers a hint, the next step, the guided lesson or a chat; it can be dismissed, and "Don't ask again" lasts the session. | S | Built |
| FR-148 | With network and access, the AI Lab Guide receives the matched experiment and a short action log (no image), under the same limits and safety filter; offline, the matched lesson's prepared hints. | S | Built (needs server) |
| FR-149 | Sandbox sessions save locally and sync; the teacher sees "explored: …; found: …"; LAB-ot points (each material and experiment once) and the **Curious scientist** medal, with no right-or-wrong scoring. | C | Built |

### 9.16 Optional learner accounts

Design: [plan](plans/student-accounts.md) · [PRIVACY-AND-SAFETY §2.7](PRIVACY-AND-SAFETY.md)

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-150 | A learner may create an account to keep their own progress. It is never required: no lesson, the Finder, games or the sandbox wait for one, and with no server configured nothing about accounts is shown. | S | Built |
| FR-151 | Sign-up upgrades the device's existing anonymous user in place, so its history, AI usage counts and class group stay attached. The password is never stored on the device. | S | Built |
| FR-152 | The sign-up card says in English and Filipino what is saved (lesson results, points, medals, quests) and why, and asks anyone **under 18** to get a parent's, guardian's or teacher's help. | M | Built |
| FR-153 | The email is used only to recover the account. Teachers never see a learner's email, and a learner's solo work (no class) is never visible to a teacher. | M | Built |
| FR-154 | Signing in on another phone restores the learner's progress. A teacher account cannot sign in as a learner, and a learner cannot become a teacher. | S | Built |
| FR-155 | The learner can delete the account from Settings. Deleting it removes the learner record, sessions and events on the server, and the dialog says what will be removed, with an option to also clear the phone. | M | Built |

---

## 10. Non-functional requirements

| ID | Category | Requirement | Target | Current (10 Dec 2026) |
|----|----------|-------------|--------|------------------------|
| NFR-01 | Device support | Runs on Android phones with Chrome, from entry-level devices (2–3 GB RAM, Android 10+) upward | Usable on the team's lowest-spec test phone | One phone tested (TECNO KJ8); a 2–3 GB phone not yet tested |
| NFR-02 | Device support | Runs on school laptops (Chrome/Edge) for the teacher dashboard and Virtual Mode | Latest two major browser versions | Not measured yet |
| NFR-03 | iOS | Works on iOS Safari without WebXR (marker or plain 3D fallback) | Core lesson flow works | Not measured yet |
| NFR-04 | Performance | Detection model size | ≤ 6 MB (quantized, 320 px input) | **Over budget:** household model 10.6 MB (FP32; an INT8 trial was 2.97 MB but 75% slower); the lab model adds 10.6 MB |
| NFR-05 | Performance | Detection latency per inference on a mid-range phone | ≤ 150 ms (WebGPU) / ≤ 400 ms (WASM) | One phone, still images: median 262 ms per frame, 413 ms when both models run; WebGPU and WASM not yet measured separately |
| NFR-06 | Performance | "Check my step" result (offline rules) | ≤ 1.5 s | Not measured yet |
| NFR-07 | Performance | AI Lab Guide first response (online, streaming) | ≤ 4 s to first words on 4G | Not measured yet |
| NFR-08 | Performance | First load of the app shell on 4G | ≤ 5 s; later loads ≤ 2 s from cache | Lighthouse, simulated slow 4G: LCP 0.9–1.7 s; first load 326 kB gzip |
| NFR-09 | Size | Total offline cache for one lesson (shell + model + 3D assets) | ≤ 25 MB | Not measured yet |
| NFR-10 | Offline | All non-AI features work with no network | 100% of lesson steps completable offline | Not measured yet |
| NFR-11 | Reliability | Assessment events are never lost on network failure | Outbox with retry; idempotent upserts | Not measured yet |
| NFR-12 | Accuracy | Object detection on unseen test images | mAP@0.5 ≥ 0.80; per-class recall ≥ 0.85 for required items | Lab model, dataset test split: mAP@50 0.988, recall 0.971. Household (COCO) model on a COCO household subset: recall 12.7%. No classroom test set yet |
| NFR-13 | Accuracy | pH color range classification under classroom light with reference card | ≥ 85% correct range | Synthetic colors only; real-extract calibration pending |
| NFR-14 | Usability | A new group completes "join + choose lesson + mode" without help | ≤ 2 minutes | Not measured yet |
| NFR-15 | Usability | Touch targets and text readable at arm's length | Targets ≥ 48 px; body text ≥ 16 px | Not measured yet |
| NFR-16 | Accessibility | Color is never the only signal (icons + text for status); WCAG 2.1 AA contrast | AA | Lighthouse accessibility 100 (home); axe checks in CI |
| NFR-17 | Localization | No hardcoded UI strings; all strings in locale files | 100% of strings | Not measured yet |
| NFR-18 | Privacy | No faces or personal data sent to the AI provider; frames are cropped/blurred to the work area | See [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md) | Not measured yet |
| NFR-19 | Privacy | Student groups are identified by group name + class code only; no student names required | — | Not measured yet |
| NFR-20 | Security | AI keys live only in Supabase Edge Function secrets; Row Level Security on all tables | No secrets in client bundle | Secret scan and pgTAP RLS tests run in CI |
| NFR-21 | Security | HTTPS only (camera and WebXR require a secure context) | — | Not measured yet |
| NFR-22 | Cost | AI calls only on question or "Check" (never per frame); per-group rate limit | ≤ 6 calls/min/group | Enforced: 6 a minute per group; 4 a minute in solo mode |
| NFR-23 | Maintainability | TypeScript strict mode; lesson files validated by schema | CI fails on schema errors | Lesson schema validation runs in CI |
| NFR-24 | Responsive layout | The student and teacher screens work on phones, tablets and desktops (portrait and landscape), in light and dark themes | No horizontal scrolling at 375 px, 768 px and 1440 px (checked by the e2e tests) | Checked by the e2e tests at all three widths |
| NFR-25 | Portability | AI provider swappable without code changes (env config) | Switch tested for both providers | Both providers in the adapter; live switch test pending |
| NFR-26 | Privacy | A learner account stores only an email (for recovery) and an optional display name; teachers have no access to learners' data outside their class | No teacher-readable learner rows (RLS) | pgTAP RLS tests in CI |
| NFR-27 | Privacy | A school using learner accounts covers them in its Privacy Impact Assessment, following RA 10173 and NPC Advisory 2024-03 (under 18 counts as a child) | PIA template includes accounts | Not done yet |

---

## 11. Scope: MVP, stretch, and roadmap

### 11.1 MVP (must ship for Demo Day)

- PWA shell: installable, offline cache, Filipino and English (FR-01–05, FR-100–101, FR-110–113).
- **Experiment Finder** with the 27-experiment safety-reviewed catalog and the dangerous-combination check (FR-130–FR-138).
- Red-cabbage pH module (main module) in **Improvised**, **Full Kit** and **Virtual** modes.
- More full lessons: baking soda balloon, solubility, separating mixtures, magnets, refraction, simple circuits and the starch test with iodine (8 in total).
- On-device detection with AR labels and a materials checklist (FR-10–14).
- Step verification with rule checks and pH color reading (FR-20–22, FR-24).
- Predictions and safety warnings (FR-30–33).
- Missing materials covered by documented substitutes or Virtual mode (FR-40–44).
- AI Lab Guide with chat and push-to-talk voice, context-aware, hint ladder, offline hints, swappable provider (FR-50–55, FR-58).
- Teacher dashboard: class, join code, live status, process scores (FR-70–72, FR-75).
- Group-based process assessment with event logging and offline sync.
- APK (Trusted Web Activity) and web build. Complete documentation.

### 11.2 Built beyond the MVP

**Using LAB-ot without a teacher (solo mode).** A student alone, with no class, can do every lesson on the phone:
- the live AI Lab Guide answers under stricter limits than a class (4 a minute, 40 a day per device, a daily cap per school network, never the stronger model), with the same safety rules, and falls back to prepared hints at the limit;
- voice works with a device switch, and read-aloud covers replies, prepared hints and step text;
- stars, points, medals and weekly quests work offline, with a personal weekly lantern instead of the class goal;
- S2 experiments ask "Is an adult with you?" and suggest safe ones on No.

Joining a class later keeps the student's progress. See [AI-LAB-GUIDE §9.1](AI-LAB-GUIDE.md#91-solo-mode-a-student-with-no-class) and [PRIVACY-AND-SAFETY §2.5](PRIVACY-AND-SAFETY.md#25-using-lab-ot-without-a-teacher-solo-mode).

All earlier stretch items are built, with Paper Mode as an experimental preview for one lesson that is not yet field-tested: Challenge Mode (FR-90–95), common mistakes, competency mapping and CSV export (FR-74, FR-76, FR-77), teacher AI settings (FR-56), the lesson builder v0 (FR-80–84), the printable kit guide (FR-120), the vision-AI second opinion behind a flag (FR-23), and the simple-circuits lesson with its circuit board (FR-63, FR-64).

**Sandbox mode.** A free-play lab with no steps: Virtual, Real-lab and Mixed sandboxes, the hazard gate, material cards from existing data, an on-device experiment matcher and the AI Lab Guide's gentle prompt (FR-140–FR-149, [plan](plans/sandbox-mode.md)). A teacher review of its content is still recommended.

#### 11.2.1 Future enhancements

1. **Paper Mode** (FR-60–62, [§9.7](#97-paper-mode-experimental-and-the-circuit-board)): field tests and a measured accuracy on real hand drawings; Paper Mode for the other lessons (FR-66), each with its own setup rules and teacher review; and Paper Mode for circuit diagrams (FR-65).
2. A detector trained on our own photos of local household items, and INT8 static quantization once that calibration set exists.
3. Real-phone validation of marker-anchored AR on the printed mat (already built).

### 11.3 Roadmap (after the hackathon)

| Horizon | Items |
|---------|-------|
| Next | Full lesson builder: create from a form and rule templates (FR-80, FR-82); more chemistry lessons (density, chemical vs physical change); PPE detection |
| Later | Biology lessons (microscope-free cell models, plant transpiration); physics (pendulum, simple machines) using phone sensors |
| Later | Teacher community lesson library; division-level reports; regional languages as auxiliary support, each with native-speaker review |
| Research | On-device small language model for a fully offline AI Lab Guide |

---

## 12. Success metrics

### 12.1 Product and technical metrics

| Metric | Target | How measured | Current (10 Dec 2026) |
|--------|--------|--------------|------------------------|
| Detection mAP@0.5 (held-out test set) | ≥ 0.80 | Ultralytics validation on unseen photos ([TESTING](TESTING-AND-EVALUATION.md)) | Lab model 0.988 on its dataset test split; household model not measured on a classroom set |
| Recall for required lesson items | ≥ 0.85 | Per-class recall | Lab classes 88–100%; household items 12.7% on COCO stills (detector limit) |
| Step-verification accuracy | ≥ 90% agreement with a human judge | 30+ scripted correct/incorrect setups | Not measured yet |
| pH range accuracy with reference card | ≥ 85% | 5 known solutions × 3 lighting conditions | Synthetic colors only; not measured with real extract |
| Lesson completion rate (pilot groups) | ≥ 80% complete the lesson | Event logs | No pilot yet (Q3) |
| Offline completion | 100% of steps offline | Airplane-mode test | Not tested on a real phone yet |
| AI Lab Guide grounded answers | ≥ 80% of answers reference the actual setup correctly | Rubric rating of 30 sampled conversations | Not rated yet; the 30 recorded scenarios need a live model run |
| AI Lab Guide Socratic compliance | ≥ 90% of first replies are guiding questions/hints, not direct answers | Same sample | Not rated yet; 43 safety scenarios are validated in CI without a model call |

### 12.2 Learning and classroom impact (pilot)

**No pilot has run yet (Q3).** Until one can, the team will run a short usability test with one or two groups of students and one teacher (consent and the school's approval first): time to join and start a lesson (NFR-14), lesson completion, and an exit survey. The targets below apply to a real pilot.

| Metric | Target | How measured |
|--------|--------|--------------|
| Normalized learning gain *g* (Hake) | ≥ 0.3 ("medium") | Pre-test/post-test on the pH competency [R34] |
| Effect size | Report Cohen's *d* | Same data |
| Teacher-reported supervision load | Teacher reports being able to monitor all groups | Short teacher survey |
| Student engagement | ≥ 4/5 average "I enjoyed / I understood" | 5-point Likert exit survey |

### 12.3 Hackathon metrics (judging alignment)

| Judging criterion (weight) | How LAB-ot addresses it |
|----------------------------|----------------------------|
| Originality & Innovation (20%) | Starts from what students have (Experiment Finder); safe improvisation with dangerous-combination warnings; checks *real* hands-on work; predicts before it happens; Virtual mode that follows the same rules as real work |
| Functionality & UX (20%) | End-to-end flow from join to assessment; simple, consistent lesson structure; voice |
| Technical Implementation (20%) | On-device YOLO via ONNX Runtime Web; color correction; rule engine; provider-agnostic AI adapter; offline sync |
| Design & Presentation (20%) | Polished UI, live demo with real materials, clear pitch ([DEMO-SCRIPT](DEMO-SCRIPT.md)) |
| Completeness & Polish (10%) | Web build and complete docs; the APK and real-device tests are still open ([README status](../README.md#project-status)) |
| Educational / Practical Impact (10%) | Mapped to DepEd competencies (wording still to be verified, Q6); built for under-resourced schools; pilot data once a pilot runs |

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
- Browser speech recognition requires internet on Android [R44].
- Hackathon rules: assets must be properly licensed and credited; AI use must be disclosed ([CREDITS](../CREDITS.md)).

### 13.3 Dependencies

| Dependency | Used for | Fallback |
|------------|----------|----------|
| Supabase (Auth, Postgres, Edge Functions) | Accounts, data, AI proxy | Local-only mode (IndexedDB) for demo |
| Gemini API (default) / Anthropic API (alternative) | AI Lab Guide | Switch provider via env; offline prepared hints |
| Roboflow Universe datasets | Training data | Own photos + labelling |
| ONNX Runtime Web | In-browser inference | WASM backend when WebGPU missing |
| Web Speech API | Voice input/output | Typed chat; device voices for read-aloud |

---

## 14. Risks and mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|------------|
| K1 | Detection too slow on low-end phones | Medium | High | 320 px input, quantized model, Web Worker, every-Nth-frame or tap-to-scan; benchmark on day one |
| K2 | Low accuracy on improvised items (no public dataset) | High | High | Collect and label our own photos of local items; manual "I have this" confirmation; vision-AI second opinion |
| K3 | Color reading unreliable under different lights | Medium | High | White reference card, white-patch correction, Lab color + ΔE matching, report **ranges** not exact pH |
| K4 | WebXR not available on demo phone | Medium | Medium | Marker-mat AR fallback, then plain 3D view; test devices early |
| K5 | Voice recognition fails (offline / Filipino) | Medium | Medium | Typed chat always available; test `fil-PH` on real devices |
| K6 | No Filipino TTS voice on some phones | Medium | Low | Show text; English voice for English text only |
| K7 | AI Lab Guide gives answers away or hallucinates | Medium | Medium | System prompt with hint ladder; grounding in rule-check results; answer keys excluded from AI context; output length limits |
| K8 | AI free-tier rate limits during demo | Medium | High | Per-group rate limit; cache demo answers; offline hints; switch provider by env |
| K9 | Privacy concerns (minors on camera) | Medium | High | No faces sent; crop to work area; no student names; consent forms for pilot |
| K10 | Scope too large for the timeline | High | High | Strict MVP cut-line; stretch items isolated behind feature flags |
| K11 | Unsafe student behavior with materials, or dangerous products nearby | Low | High | Household-safe materials only; dangerous-combination check in the Finder; bleach flagged by the camera; teacher-only steps; blocking safety alerts; AI reply filter |
| K12 | APK (TWA) camera or verification issues | Low | Medium | Test early; also submit web build `.zip`; hosted URL |
| K13 | Experimental Paper Mode misreads real hand drawings or fails on real phones (it has only been tested on synthetic pages) | Medium | Medium | Labelled experimental in the app and the docs; the apparatus can always be named or corrected by hand; the check is deterministic, never an AI verdict; the on-screen bench is always available; a real-phone test is planned |

---

## 15. Open questions

| # | Question | Owner | Status |
|---|----------|-------|--------|
| Q1 | Which exact Gemini Flash model ID is current at build time, and its free-tier limits? | AI/Backend | Decided: not hardcoded; set at deploy with `LLM_MODEL` from the provider's docs ([AI-LAB-GUIDE](AI-LAB-GUIDE.md)). Free-tier limits to check on the day of the deploy |
| Q2 | Does `fil-PH` speech recognition and TTS work on the team's test phones? | Frontend | Open: the mic button appears only where the phone supports speech, and chat always works; still to be checked on the team's real phones (P0 device spikes) |
| Q3 | Can we run a small pilot (with consent) before Demo Day, or only a simulated pilot? | Content/Pedagogy | Open: no pilot run yet |
| Q4 | Do we need a native Filipino reviewer for lesson text? | Content/Pedagogy | Yes, recommended: the Filipino text still needs a native-speaker review |
| Q5 | Printed marker mat design: ArUco marker IDs and size | CV/ML | Decided: ArUco 4×4 IDs 4–7 at the corners, 20 mm, on an A4 landscape mat ([spikes/marker.md](spikes/marker.md)) |
| Q6 | Exact MATATAG competency wording — confirm against the official DepEd curriculum guide | Content/Pedagogy | Open: still to be checked against the official DepEd curriculum guide |

---

## 16. Release plan

Delivery is organized into phases in [PHASE-TASKS.md](PHASE-TASKS.md):

| Phase | Theme | Outcome |
|-------|-------|---------|
| P0 | Setup and technical spikes | Risks K1, K4, K5, K12 retired or mitigated |
| P1 | App shell | Installable, offline, bilingual (FIL/EN) PWA skeleton |
| P2 | Computer vision | Trained detector running in browser with AR labels |
| P3 | Lesson engine + red-cabbage module | Complete experiment flow in Improvised mode (standard equipment recognized too) |
| P4 | AI Lab Guide | Context-aware chat and voice |
| P5 | Virtual Mode and mode boundaries | Virtual Mode working; physical modes count only physical materials |
| P6 | Assessment and dashboard | Teacher sees process scores |
| — | **MVP cut-line** | Everything above is required for Demo Day |
| P7 | Stretch | Simple circuits, Challenge Mode, lesson builder, Paper Mode preview (not field-tested) |
| P8 | Quality | Accuracy evaluation, device tests, accessibility |
| P9 | Release and submission | APK, web build, docs, poster, demo rehearsal |
