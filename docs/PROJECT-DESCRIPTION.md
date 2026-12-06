# LAB-ot: Project Description and Technology Stack

**Code 99: CSS Hackathon 2027 · Milestone 1 · Track: EdTech, with AI and Automation components**

> Export this page as `TeamName_ProjectDescription.pdf`, with `TeamName` replaced by the registered team name. It is drawn from the [PRD](PRD.md) (version 2.1) and [TECH-STACK](TECH-STACK.md), and it describes the app as it is built in this repository.

---

## 1. What LAB-ot does

LAB-ot plays with two Hiligaynon meanings, labot for care and concern and lab-ot for reaching for something. The name carries a simple promise: bring care to every experiment and let curiosity reach beyond the walls of the lab. With a phone, a shared table, and everyday materials, each group can take another step into hands-on science, with their teacher and LAB-ot alongside.

LAB-ot is a mobile-first Progressive Web App that helps student groups do safe, hands-on science with the materials they have. A group points one phone at its table. The app recognizes the materials, suggests safe experiments that fit them, guides and checks each step, and answers questions through an AI Lab Guide. The teacher sees how every group worked. The app runs in English and Filipino, keeps its core lesson flow working offline, and is designed for low-end Android phones.

LAB-ot is an aid for teachers and students. It does not replace a teacher's expertise. Teachers remain responsible for instruction, supervision, safety, and assessment, and LAB-ot gives them more support and more information while groups work.

## 2. The need

**Science learning has room to grow.** In PISA 2025, Filipino 15-year-olds averaged 373 points in science, 17 points higher than in 2022 but still below the OECD average of 482 (OECD, 2026). About a third of Filipino students (32%) reached the baseline proficiency level in science (Espinosa & Mejia, 2026), compared with about three in four students across OECD countries (OECD, 2026).

**Schools vary in their facilities and materials.** A Philippine Normal University policy brief notes that many schools, especially in rural and underserved areas, lack adequate laboratory facilities, equipment, and materials for hands-on experiments, and that some also face limited space and unreliable electricity or internet (Regala & Marasigan, 2026). School buildings are also under strain: the Second Congressional Commission on Education (EDCOM 2), citing a Philippine Institute for Development Studies study, reported that 70% of public school buildings require major repair, retrofitting, or condemnation (Cariaso, 2026).

**Practical work happens in groups, all at once.** During an activity, a teacher may be supporting several groups at the same time, each at a different step and with a different set of materials. A group that is unsure what to do next may have to wait, and no one can watch every group's procedure at every moment.

**Everyday materials need clear safety boundaries.** Low-cost household materials make hands-on science possible in more places, and they come with known hazards. Bleach must never be mixed with acids such as vinegar or with ammonia, because these mixtures release toxic gases, and household chemical products in general should not be combined (Health Canada, 2026; Washington State Department of Health, n.d.).

> **Need statement.** Students and teachers in schools with different facilities need practical, low-cost support for safe, hands-on science: help matching the materials on hand to suitable experiments, step-by-step guidance and safety reminders for each group, and a clear record of how groups worked, so that teachers can direct their attention where it is needed most.

## 3. The solution

A group points one phone at the materials on its table, and LAB-ot does six things:

1. **Recognizes the materials.** Two on-device detectors run in the browser: a household model (cups, bottles, bowls, spoons, fruit, and more) and a 25-class lab equipment model (beakers, funnels, measuring cylinders, test tubes, and more). Labels show what an item stands in for, for example "cup → beaker". Groups can also tick items by hand when the camera cannot see them.
2. **Suggests safe experiments with the Experiment Finder.** It ranks experiments from a curated, safety-reviewed library of **27 household experiments**, never from free-form AI answers. Results are grouped as ready now, almost (one or two items missing, with a safe substitute or a virtual item), or virtual only. An optional AI pick may only choose among the Finder's own suggestions.
3. **Builds safety into every step (Safety-First Improvisation).**
   - The library uses household-safe materials only. Open flames, strong chemicals, and mains electricity are excluded.
   - A hazard list based on health-agency guidance flags products that never belong in an experiment, such as bleach and ammonia cleaners, and pairs that must never be mixed (Health Canada, 2026; Washington State Department of Health, n.d.; Weber, 2025).
   - Every experiment shows its safety level. Safety notes must be acknowledged before a step is checked, unsafe setups block progress, and steps marked for the teacher ask for teacher confirmation.
4. **Guides and checks the real setup step by step.** Each key step asks the group for a prediction first. The app then checks the setup with rule-based checks and reads indicator colours against a white reference card, reporting results as ranges rather than exact values.
5. **Answers questions through the AI Lab Guide**, by chat or push-to-talk voice, in English or Filipino. It receives a cropped, downscaled picture of the work area only when a student asks, follows a hint ladder that starts with a guiding question, and does not give away prediction or reflection answers. The rule checks, not the AI, decide whether a step is correct. Without a connection, prepared hints from the lesson file are shown instead.
6. **Records a process-based assessment** of safety, procedure, predictions, observation, self-correction, and explanation. Teachers review it on a dashboard and can export it as CSV.

**Three modes, focused on resource scarcity.** Every lesson is written once, and the mode decides where the materials come from.

| Mode | For groups that have… | What happens |
|------|------------------------|--------------|
| **Improvised** (main) | Safe household materials | The camera recognizes the items and the app checks each step |
| **Full Kit** | The lesson's lab equipment | The group confirms the kit first; only confirmed physical equipment counts |
| **Virtual** | No materials | The experiment runs in 3D: placed on the desk with WebXR where the phone supports it, otherwise over the live camera view or in a plain 3D view |

The app always steers groups toward the most hands-on option available.

**Teachers stay in charge.** Teachers create a class with a join code, assign lessons, and choose the allowed modes, the AI Lab Guide's language, the hint level, and whether voice is on. A live dashboard shows each group's current step and status, common mistakes, and most-asked questions, so the teacher can decide where to step in. Scores and stars are evidence for the teacher's judgment, not final grades.

**Built in this repository:**

- **Eight complete lessons:** the red-cabbage pH indicator (the main module), baking soda balloon, solubility rate, separating mixtures, magnet properties, refraction in water, simple circuits with a circuit solver, and the starch test with iodine.
- **The Experiment Finder** with its dangerous-combination check.
- **The AI Lab Guide**, with prepared offline hints.
- **The teacher dashboard** and a **lesson builder** for copying a lesson and adapting its text, timing, and AI settings.
- **Challenge Mode**, a cooperative gamification layer: LAB-ot points and sunrise levels, seven skill medals including Safety Steward, a mission path, bug hunts ("fix the broken setup"), weekly quests, a weekly Limited Kit Challenge, mini-games including *Never Mix*, and a whole-class goal. It rewards careful procedure, never speed, and has no leaderboards.
- **Printables:** a low-cost kit guide and an A4 colour reference mat generated from each lesson. The mat's corner markers let the camera find the cups wherever the mat is in the picture, and let the virtual bench stand on the mat over the camera view.
- **Offline use:** lessons, detection, rule checks, colour reading, and prepared hints keep working without a connection.

**Future work:** finishing Paper Mode (a Virtual option, behind a flag, where a drawn lab setup is scanned, named and checked; the AR overlay and real-device tests remain), a detector trained on local household items, and classroom field evaluation of recognition and colour reading.

## 4. Objectives

**General objective.** To develop a mobile AI lab assistant that helps students and teachers in resource-limited Philippine schools carry out guided, safe, hands-on science experiments with improvised, low-cost materials.

**Specific objectives.**

1. A computer-vision model that recognizes common household materials and basic lab equipment.
2. An Experiment Finder that suggests safe, curriculum-aligned experiments from the recognized materials.
3. Step-by-step verification of each group's real setup.
4. Safety warnings and result predictions before each step, including warnings against dangerous combinations.
5. Support for missing materials: documented substitutes in Improvised, or the whole lesson in Virtual mode (virtual materials are used only there).
6. An AI Lab Guide with voice and chat that responds to the group's actual setup.
7. A process-based assessment and a teacher dashboard.
8. Support for English and Filipino, offline use, and low-end Android phones.
9. A small pre-test and post-test study to measure learning impact.

**Non-goals.**

- A full curriculum.
- Native iOS AR.
- Replacing the teacher or making final assessment decisions.
- Face recognition or any biometric feature.
- Hazardous experiments: no open flames, strong chemicals, or mains electricity.

## 5. Technology stack

| Layer | Technology | Why |
|-------|------------|-----|
| App | **React 19, Vite, TypeScript** (strict) as a **PWA** (vite-plugin-pwa with Workbox) | One codebase for student phones and teacher laptops. It installs from the browser and works offline. |
| Android build | **Bubblewrap** (Trusted Web Activity) | Packages the PWA as an Android app |
| UI | **Tailwind CSS v4**, in-house components, lucide icons, self-hosted Inter, Framer Motion, Recharts | Accessible on phone, tablet, and desktop, in light and dark themes |
| State and storage | **Zustand** and **Dexie** (IndexedDB) with an outbox for sync | Progress is saved on the device and synced later |
| Languages | **i18next** | English and Filipino |
| Object detection | **YOLO11n** (Ultralytics) models exported to **ONNX** and run with **ONNX Runtime Web** (WebGPU, falling back to WASM) in a Web Worker | Recognition runs on the device, with no video uploaded. On a TECNO KJ8 test phone with a still-image stream, the household model took about 250 ms per processed frame, and the current schedule (equipment model on every third frame) had a median of about 262 ms. |
| Colour reading | Canvas-based colour math: white-patch correction, CIELAB, and CIEDE2000 | Reads indicator colours without a heavy image-processing library |
| 3D and AR | **three.js** with React Three Fiber and drei; **WebXR** through @react-three/xr, with a camera overlay and a plain 3D fallback | Virtual materials and Virtual Mode |
| Circuits | A modified nodal analysis DC solver in TypeScript | Lights the bulb and detects open and short circuits on the circuit board |
| AI Lab Guide | A provider-agnostic adapter, with **Gemini Flash** by default and **Claude** as the alternative, called through a **Supabase Edge Function** | API keys never reach the browser. Requests are rate-limited, and replies are filtered for safety. |
| Voice | **Web Speech API** | Push-to-talk and read-aloud, with typed input as the fallback |
| Backend | **Supabase**: Postgres with Row Level Security, Auth, Realtime, and Edge Functions (Deno) | Teacher and group data, the live dashboard, and the secure AI proxy |
| Hosting | **Vercel** or **Netlify** (HTTPS) | HTTPS is required for the camera and WebXR |
| Quality | **Vitest**, Testing Library, **axe-core**, **Playwright** (phone, tablet, and desktop journeys), ESLint, Prettier, and **GitHub Actions** CI, with **Ajv** lesson validation | Every change is type-checked, linted, unit-tested, validated, and tested end to end |
| ML training | Python and Ultralytics | Trains and exports the detectors |

**Privacy and safety by design.**

- Camera video is processed on the phone and is not stored.
- The AI Lab Guide receives a single cropped, downscaled picture of the work area only when a student asks a question.
- Groups join with a class code and a group name. No student accounts or names are required.
- There is no face recognition.

## 6. Team roles

| Role | Responsibility |
|------|----------------|
| Frontend | App shell, lesson player, Finder, Challenge Mode, accessibility |
| CV/ML | Detector training and export, colour reading |
| AI/Backend | AI Lab Guide, Supabase, scoring, security |
| Content/Pedagogy | Lessons, the experiment library, the hazard list, curriculum alignment |
| Design/Docs | UI design, documentation, poster, demo |

## References

Cariaso, B. (2026, July 25). DepEd still faces backlog of 166,000 classrooms. *The Philippine Star*. https://www.philstar.com/headlines/2026/07/25/2544543/deped-still-faces-backlog-166000-classrooms

Espinosa, A., & Mejia, I. (2026, September 9). Before we celebrate PISA 2025. *Philstar.com*. https://www.philstar.com/bansa/2026/09/09/2555081/we-celebrate-pisa-2025

Health Canada. (2026, October 2). *Use household chemicals safely*. Government of Canada. https://www.canada.ca/en/health-canada/services/home-safety/household-chemical-safety.html

OECD. (2026). *PISA 2025 results (Volume I)*. OECD Publishing. https://www.oecd.org/en/publications/pisa-2025-results-volume-i_73451bc5-en/full-report.html

Regala, J. D., & Marasigan, A. C. (2026). *Adapting resource-saving laboratory experiments for functional scientific literacy in hybrid learning modalities* (Policy Brief Series Vol. 10, No. 1). Philippine Normal University Educational Policy Research and Development Office. https://www.pnuresearchportal.org/wp-content/uploads/2026/01/Policy-Brief-Vol-10-S-1_2026.pdf

Washington State Department of Health. (n.d.). *Dangers of mixing bleach with cleaners*. https://doh.wa.gov/community-and-environment/contaminants/bleach-mixing-dangers

Weber, J. (2025). *Some things just don't mix: Poison center tips for chemicals*. Missouri Poison Center. https://missouripoisoncenter.org/some-things-just-dont-mix/
