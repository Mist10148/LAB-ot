# Product Requirements Document (PRD): Sinag Lab

> **Sinag** (Filipino: "ray of light"). An AI lab partner that helps every Filipino student do real science, with or without a laboratory.

## 1. Document information

| Field | Value |
|-------|-------|
| Product | Sinag Lab |
| Document | Product Requirements Document |
| Version | 1.0 |
| Status | Approved for hackathon build |
| Event | Code 99: CSS Hackathon 2027 |
| Track | EdTech (Educational Technology), with AI & Automation components |
| Owners | Product lead (all roles review) |
| Related docs | [ARCHITECTURE](ARCHITECTURE.md) · [PHASE-TASKS](PHASE-TASKS.md) · [LESSON-SPEC](LESSON-SPEC.md) · [AI-TEACHER](AI-TEACHER.md) · [ASSESSMENT](ASSESSMENT.md) |

### Revision history

| Version | Change |
|---------|--------|
| 1.0 | First complete PRD based on the project proposal and background research |

---

## 2. Summary

Sinag Lab is a **mobile-first Progressive Web App (PWA)** that works as an **AI lab partner** for students in Philippine schools. A group of students points one phone camera at their experiment. The app then:

1. **Recognizes** the lab materials and equipment, including low-cost household substitutes, and labels them in AR so students learn their names.
2. **Checks the students' real, hands-on work step by step** and points out missing, wrong, or unsafe setups.
3. **Predicts results and shows safety warnings** before the students continue.
4. **Fills gaps with virtual materials** when a real one is missing, so the experiment goes on instead of being skipped.
5. Provides an **AI Teacher** students can talk or chat with. The AI Teacher sees the group's actual setup and replies in **English, Filipino, or Hiligaynon**.
6. **Records a process-based assessment** that the teacher can view on a dashboard.

The same lesson works in four modes, so it fits whatever the school has: **Full Kit**, **Improvised**, **Paper**, and **Virtual**.

For the hackathon we build one complete experiment, the **red-cabbage pH indicator** (chemistry). A second module, **simple electric circuits** (physics), is a stretch goal. Other subjects are on the roadmap.

---

## 3. Problem

### 3.1 Many schools cannot run practical science lessons

- A 2012 official report, cited in the Philippine Senate in 2014, found that only **1,923 of 38,521 public elementary schools** and **2,809 of 7,490 public high schools** had a science laboratory [R1][R2].
- Money set aside for science equipment has gone unspent: in 2015, ₱6.56 billion appropriated over two years for science and math equipment had not yet been used to buy anything [R4].
- The basic classroom shortage is still about **166,000 classrooms** (2026), so dedicated lab rooms are an even lower priority [R5][R6].

### 3.2 Learning outcomes in science are low

- **PISA 2022:** the Philippines scored **356 in science**, against an OECD average of 485 [R7].
- **PISA 2025:** science rose to **373** (OECD average 482). Only about a third of students reached baseline proficiency, and the OECD notes a sampling caveat for the Philippines [R8][R9].
- **TIMSS 2019:** Grade 4 science scored **249**, lowest of 58 participating countries [R10].

### 3.3 What happens in classrooms today

| Situation | What usually happens | Consequence |
|-----------|----------------------|-------------|
| No lab, no equipment | The experiment is replaced by a lecture, a report, or a worksheet. | Students never practice the scientific process. |
| Partial equipment | The experiment is skipped instead of adapted. | Lost practical competencies. |
| One teacher, 40+ students in 8–10 groups | The teacher cannot watch every group. | Mistakes, unsafe setups, and misconceptions go unnoticed. |
| Assessment | Only the final answer or written report is checked. | Correct, safe procedure is not assessed. |

### 3.4 Gaps in existing digital tools

- **Typical virtual labs** assume students have *no* equipment and replace hands-on work with screen taps.
- **Typical AR lab apps** assume a *complete* lab or a purchased kit, and mostly label objects or play animations. They do not check what students actually built.
- Very few tools support **Filipino or Hiligaynon**, work **offline**, or run on **low-end Android phones**.
- Very few tools assess the **process** (step order, safety, self-correction) rather than only the final answer.

### 3.5 Problem statement

> Students in under-resourced Philippine schools lack the equipment, supervision, and feedback they need to do safe, hands-on science experiments. Existing digital tools either replace hands-on work entirely or assume a fully equipped lab, and they rarely support local languages, offline use, or process-based assessment.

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
| O5 | Build an AI Teacher (voice and chat) that answers based on the student's actual setup. | Rubric-rated answer relevance; Socratic behavior checks |
| O6 | Create a process-based assessment and teacher dashboard aligned with DepEd competencies. | Dashboard shows per-group process scores mapped to competencies |
| O7 | Support English, Filipino, and Hiligaynon, offline use, and low-end Android phones. | Device test matrix; offline lesson completion |
| O8 | Measure learning impact with a small pre-test/post-test study. | Normalized gain *g* and effect size |

### 4.3 Hackathon goals (what judges will see)

1. One complete, polished experiment (red-cabbage pH) that runs end to end in **Full Kit**, **Improvised**, and **Virtual** modes.
2. Live camera recognition with AR labels, step verification, a safety warning, and a prediction.
3. A **"fill the gap"** moment: a missing material is added virtually.
4. An AI Teacher conversation, by voice and by chat, that refers to what the camera sees, including one exchange in Filipino or Hiligaynon.
5. A teacher dashboard showing the recorded process assessment.
6. An installable build (APK plus web build) and complete documentation.

### 4.4 Non-goals (for this release)

- A full curriculum. Only one or two modules are built; others are on the roadmap.
- Native iOS AR. iOS falls back to marker-based or plain 3D views.
- Replacing the teacher. The AI Teacher supports the teacher; it does not grade high-stakes exams or make final decisions about students.
- Face recognition, student identification by camera, or any biometric feature.
- Continuous video action recognition. We verify the setup **at checkpoints** instead.
- Hazardous experiments. Lessons use only household-safe materials or teacher-handled steps.
