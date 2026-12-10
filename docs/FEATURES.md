# LAB-ot features

← [Back to the README](../README.md) · [Project overview](../README.md#project-overview) · [How to run](../README.md#how-to-run) · [Who it's for](../README.md#who-its-for) · [Try it without materials](../README.md#try-it-without-materials)

Every feature in the app, grouped by what it is for. Since P8-331 (10 December 2026) every feature flag is on by default; the flags and their defaults are in `apps/web/src/lib/flagDefaults.ts`.

**Status key**

- **Ready:** built, tested and on in the demo build.
- **Needs server:** built, but the live part needs the Supabase backend (and an AI key for the AI parts). Without it the app falls back as described.
- **Preview:** built and on, but only tested on synthetic input; field testing is still open.
- **Phone check:** built and on, but not yet checked on a real phone.

## Start from what you have

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Experiment Finder | Scan the table or tick items by hand; get experiments that are *ready now*, *almost* (one or two items missing, with a safe substitute) or *virtual*, from 27 safety-reviewed household experiments. Counts what you need (5 cups, not 1) and names the one item that would unlock the most experiments | Ready | [EXPERIMENT-FINDER](EXPERIMENT-FINDER.md) |
| Dangerous-combination check | Warns when bleach, ammonia cleaners, muriatic acid, drain cleaner, rubbing alcohol or hydrogen peroxide are nearby, and explains what each forbidden pair makes | Ready | [EXPERIMENT-FINDER](EXPERIMENT-FINDER.md), `lessons/hazards.json` |
| AI pick in the Finder | Optionally asks the AI which experiment to try first, only from the Finder's own list | Needs server | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Low-cost kit guide | Printable list of cheap materials and substitutes | Ready | [PRD §9.13](PRD.md#913-low-cost-kit-guide) |

## Three modes

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Improvised mode (main) | Real experiments with household materials; the camera recognises cups as beakers, spoons, bottles and kitchen ingredients; missing items are covered by documented substitutes | Ready | [PRD §8](PRD.md#8-three-modes-focused-on-resource-scarcity) |
| Full Kit mode | For schools with lab equipment: the group confirms the kit, then the camera checks the real setup | Ready | [PRD §8](PRD.md#8-three-modes-focused-on-resource-scarcity) |
| Virtual mode | The whole experiment on a 2D or 3D bench, at real sizes, when there are no materials | Ready | [BENCH-ART](BENCH-ART.md) |
| AR on the desk | The 3D bench over the live camera; with the printed A4 mat in view it stands on the mat and follows it; WebXR places it on a surface on supported phones | Phone check | [COMPUTER-VISION](COMPUTER-VISION.md) |
| Mode switching | A group can switch modes mid-lesson and keep its progress, when the lesson and teacher allow it | Ready | [PRD §8.3](PRD.md#83-mode-selection-logic) |

## The camera and checking real work

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Material recognition with AR labels | On-device YOLO (ONNX Runtime Web), offline after the first download; labels what it sees | Ready | [COMPUTER-VISION](COMPUTER-VISION.md) |
| Lab equipment recognition | A second detector for 25 apparatus classes; beakers, funnels and measuring cylinders count toward the Finder | Ready (classroom testing open) | [COMPUTER-VISION](COMPUTER-VISION.md) |
| Item tracking and sizing | Three cups seen while panning count as three; asks "Is this a beaker or a cup?" instead of guessing; measures items with the mat or size card in view | Ready | [scan accuracy plan](plans/scan-accuracy.md) |
| Full-screen camera stage | Edge-to-edge camera with floating lesson controls, a step stepper, sound and label toggles | Ready | [PHASE-TASKS](PHASE-TASKS.md) |
| Check my step | Rule checks for presence, count, colour, order and safety | Ready | [LESSON-SPEC](LESSON-SPEC.md) |
| Colour reading | Reads the pH colour against a white reference card and reports honest pH *ranges* | Ready (real-extract calibration open) | [COMPUTER-VISION](COMPUTER-VISION.md) |
| Vision-AI second opinion | An AI look at the frame when the on-device check is unsure | Needs server | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Hand mode | Grab, carry and tip bench items with your hand in front of the camera | Phone check | [plans/hand-mode](plans/hand-mode.md) |

## Lessons

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Eight guided lessons | Red-cabbage pH indicator (main module), baking soda balloon, dissolving sugar (fair test), separating mixtures, properties of magnets, refraction, simple circuits, starch test with iodine | Ready | [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md) |
| Predict before it happens | Students commit to a prediction before each key step | Ready | [PRD §9.4](PRD.md#94-prediction-and-safety) |
| Safety before each step | Warnings and precautions appear before risky steps, not after | Ready | [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md) |
| Simple circuits board | Tap-to-build circuit board with a DC solver that lights bulbs and flags short circuits | Ready | [modules/simple-circuits](modules/simple-circuits.md) |
| Realistic bench | Real-size cups, jars, bottles and glassware; liquid levels from volume; colours, fizz and balloons decided by a rules engine; real physics (Rapier in 3D, planck.js in 2D) or Quirky motion; Low, Mid or High model detail per device | Ready | [BENCH-ART](BENCH-ART.md), [plans/bench-physics](plans/bench-physics.md) |
| Hands-on pouring | Carry, hold still and tip to pour; puddles and slosh | Ready | [BENCH-ART](BENCH-ART.md) |
| Go back a stage | Return to an earlier stage of the lesson | Ready | [PHASE-TASKS](PHASE-TASKS.md) |
| Paper Mode | Inside Virtual mode (separating mixtures so far): draw the setup on a printed sheet, scan it, have the apparatus named and checked, then see labels and pour arrows over the page | Preview | [COMPUTER-VISION](COMPUTER-VISION.md) |
| Shared AR Lab | Experimental: several phones see the same red-cabbage bench on one printed mat, through a laptop helper on the local network | Preview | [SHARED-AR](SHARED-AR.md) |

## Sandbox mode

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Free-play lab | No lesson and no steps; Virtual, Real-lab (scan your table) or Mixed sandbox | Ready | [plans/sandbox-mode](plans/sandbox-mode.md) |
| Hazard gate | Dangerous pairs such as bleach and vinegar are blocked or warned | Ready | [PRD §9.15](PRD.md#915-sandbox-mode-free-play) |
| "What is this?" cards | Every material's card, built only from existing data: what it is, how to use and handle it, never-mix reasons and where it is used | Ready | [PRD §9.15](PRD.md#915-sandbox-mode-free-play) |
| Experiment matcher | Recognises on the device what the student is trying, then the AI Lab Guide offers help | Ready (AI help needs server) | [PRD §9.15](PRD.md#915-sandbox-mode-free-play) |

## AI Lab Guide

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Chat and voice | Sees the actual setup, asks guiding questions instead of giving answers, replies in Filipino or English; the mic appears only where the phone supports speech | Needs server (voice: phone check) | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Hint ladder | Guiding question, then a "Try this:" hint, then an explanation with a "Check:" question | Needs server | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Offline hints | Prepared hints when there is no connection or no server | Ready | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Read-aloud | Reads replies, hints and step text aloud | Ready | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Safety filter | Blocks unsafe advice, including dangerous pairs; rate limits per class and for solo learners | Needs server | [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md) |
| Swappable provider | Gemini by default, Claude as an option; the model is set at deploy, never hardcoded | Needs server | [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |

## Challenge Mode and the Lab Book

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Points and levels | LAB-ot points (each good action counts once) and sunrise levels | Ready | [ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification) |
| Eight skill medals | Bronze, Silver and Gold, including Safety Steward and Curious scientist (seven when Sandbox mode is off) | Ready | [ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification) |
| Mission path and bug hunts | A branching path of short local stories; bug hunts where groups fix a broken setup | Ready | [PRD §8.4](PRD.md#84-challenge-mode-light-gamification) |
| Weekly quests and Limited Kit Challenge | Quests the group chooses; a weekly kit to find the experiment it allows, spot the hazard and pick a substitute | Ready | [PRD §8.4](PRD.md#84-challenge-mode-light-gamification) |
| Mini-games | *Safe or Not?*, *Never Mix* and *Colour Detective* | Ready | [PRD §8.4](PRD.md#84-challenge-mode-light-gamification) |
| Lab Book journal | A journal of every material, lesson and lab tool found, in English and Filipino, with search, filter, progress, locked pages with hints and Play again | Ready | [plans/lab-book-journal](plans/lab-book-journal.md) |
| Lab assistant in the Lab Book | Answers questions about the open page and keeps the group's notes | Needs server (migration 20261215 and the `ai-teacher` deploy) | [plans/lab-book-journal](plans/lab-book-journal.md) |
| Roles and class lantern | Rotating roles on the shared phone; one shared class goal instead of leaderboards; nothing is ever taken away | Ready | [PRD §8.4](PRD.md#84-challenge-mode-light-gamification) |

## Teachers and assessment

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Process-based assessment | Scores safety, procedure, predictions, observation, self-correction and explanation, mapped to DepEd competencies; recomputed on the server | Ready (server recompute needs server) | [ASSESSMENT](ASSESSMENT.md) |
| Welcome and sign-in | One page for students, class groups and teachers, with password reset | Needs server | [plans/sign-in-and-teacher-area](plans/sign-in-and-teacher-area.md) |
| Teacher area | Classes with join codes, assignments (allowed modes, AI language, hint level, voice), results and class settings, including turning the AI off for a class | Needs server (migration 20261216) | [plans/sign-in-and-teacher-area](plans/sign-in-and-teacher-area.md) |
| Live dashboard | Live group status, common mistakes, group timeline and CSV export | Needs server | [PRD §9.8](PRD.md#98-teacher-dashboard) |
| Lesson builder | Copy a lesson, adapt its words and AI settings in English and Filipino, export it as JSON | Ready | [PRD §9.9](PRD.md#99-lesson-builder) |

## Learners without a teacher

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Solo mode | Every lesson works for a student with no class; a personal weekly lantern; S2 experiments ask "Is an adult with you?" | Ready (live AI needs server) | [AI-LAB-GUIDE §9.1](AI-LAB-GUIDE.md#91-solo-mode-a-student-with-no-class) |
| Optional learner accounts | Keep progress in an account and get it back on another phone; never required, no real names, deletable from Settings | Needs server | [plans/student-accounts](plans/student-accounts.md) |

## Works anywhere

| Feature | What it does | Status | Details |
|---------|--------------|--------|---------|
| Installable PWA | Offline-first, with background sync when the connection returns | Ready (offline completion on a phone open) | [ARCHITECTURE](ARCHITECTURE.md) |
| Filipino and English | The whole app in both languages | Ready (native-speaker review open) | [FIL-REVIEW](FIL-REVIEW.md) |
| Phone, tablet and laptop | A layout for each, with 48 px touch targets | Ready | [ARCHITECTURE](ARCHITECTURE.md) |
| Themes | Light "sunrise" theme (the default) and an indigo-night dark theme | Ready | [PHASE-TASKS](PHASE-TASKS.md) |
| Graphics settings | Model detail and physics chosen per device, with a 2D fallback | Ready | [plans/bench-physics](plans/bench-physics.md) |
| Printables | Kit guide, A4 colour reference mat and AR mat, generated from the lesson | Ready | [PRD §9.13](PRD.md#913-low-cost-kit-guide) |
| Android app | A Trusted Web Activity wrapper | Not built yet (P9-02) | [PHASE-TASKS](PHASE-TASKS.md) |
