# Sinag Lab: Project Description and Technology Stack

**Code 99: CSS Hackathon 2027 · Milestone 1 · Track: EdTech, with AI & Automation components**

> Export this page as `TeamName_ProjectDescription.pdf`, with `TeamName` replaced by the registered team name. It is drawn from [PRD](PRD.md) §2–4 (version 2.0) and [TECH-STACK](TECH-STACK.md).

*Sinag* is Filipino for "ray of light". Sinag Lab is an AI lab partner that helps Filipino students do real, safe science with the materials they already have.

---

## 1. The problem

**Science learning is in crisis.** In PISA 2022 the Philippines scored **356** in science, against an OECD average of 485. Only **23%** of Filipino students reached basic proficiency (Level 2), against 76% across the OECD [1].

**Schools lack laboratories, materials and trained teachers.**

- A 2026 Philippine Normal University policy brief names the key challenges: limited resources, inadequate infrastructure, a shortage of qualified science teachers and costly materials. It notes that many schools, especially in rural and underserved areas, lack adequate laboratory facilities [2].
- EDCOM 2, citing a PIDS study, reports that **70% of public school buildings** need major repair, retrofitting or condemnation [3].
- Funding for science programs is also falling. The per-learner MOOE for science programs dropped from ₱150 to ₱137 (elementary) and from ₱202 to ₱180 (junior high) between 2024 and 2025 [4].
- More than half of the teachers who teach science have **no training in the subject** (EDCOM 2, SY 2023–24) [5].
- For context: a 2012 official count found science laboratories in only 1,923 of 38,521 public elementary schools [6].

**The root problem is a lack of resources, made worse by uncertainty about what is safe.**

- Even when household materials exist, teachers and students rarely know which experiments those materials can support **safely**, so practical work is replaced by a lecture or a worksheet.
- When an improvised experiment is attempted, it is often done without guidance, sometimes with dangerous products nearby, such as bleach.
- One teacher with 40 or more students cannot watch every group.
- Existing digital tools fall short in two ways. Virtual labs replace hands-on work with screen taps. AR lab apps assume a complete lab or a purchased kit.

> **Problem statement.** Students in resource-limited Philippine schools lack the laboratory rooms, equipment, materials and supervision they need to do safe, hands-on science. Teachers and students rarely know which experiments can be done safely with the low-cost materials they already have, and improvised experiments may be done incorrectly or unsafely.

## 2. The solution

Sinag Lab is a **mobile-first Progressive Web App** for low-end Android phones. A group points one phone at the materials on its table, and the app does six things:

1. **Recognizes the materials.** An on-device detector labels cups, spoons, bottles and kitchen ingredients, plus lab equipment when a school has it. Each label names what the item stands in for, for example "cup → beaker".
2. **Suggests safe experiments with the Experiment Finder.** It ranks experiments from a curated, safety-reviewed library of **26 household experiments**, never from free-form AI answers. When one or two items are missing, it names a safe local substitute or offers to add the item virtually.
3. **Builds safety into every step (Safety-First Improvisation).**
   - The library holds only safe household materials.
   - A hazard list, sourced from health-agency guidance [7][8][9], flags products that never belong in an experiment, such as bleach, ammonia cleaners and muriatic acid. It also flags pairs that must never be mixed: bleach with vinegar makes chlorine gas, and bleach with ammonia makes chloramine.
   - Every experiment shows its safety level, and every step's safety notes must be acknowledged before the step is checked.
4. **Guides and checks the real setup step by step.** Each step asks for a prediction first. The camera then checks the setup and reads the colour result, using a white reference card to correct the classroom lighting.
5. **Answers questions through the AI Lab Guide**, by voice or chat, in Filipino or English. It sees what the camera sees and asks guiding questions instead of giving answers away. *It supports teachers; it does not replace them.*
6. **Records a process-based assessment** (step order, safety checks, predictions, self-corrections) that the teacher reviews on a dashboard.

**Three modes, focused on resource scarcity.** Every lesson is written once, and the mode decides where the materials come from:

| Mode | For groups that have… | What happens |
|------|------------------------|--------------|
| **Improvised** (main) | Safe household materials | The camera recognizes the items and checks each step |
| **Mixed Reality**, "fill the gap" | Most materials, with one or two missing | The missing items are added virtually to the real setup |
| **Virtual** | No materials | The whole experiment runs in AR on the desk, or in 3D |

The app always steers groups to the most hands-on option. Virtual is offered only when nothing real is available.

**What is built for the hackathon:**

- **Seven complete lessons.** The flagship is the red-cabbage pH indicator, joined by baking soda balloon, solubility, separating mixtures, magnets, refraction, and simple circuits with a circuit solver.
- The Experiment Finder, with its dangerous-combination check.
- The AI Lab Guide.
- The teacher dashboard and a lesson builder.
- **Challenge Mode**, a cooperative gamification layer. Its features:
  - bug hunts ("fix the broken setup");
  - a mission path;
  - a weekly Limited Kit Challenge;
  - mini-games, including *Never Mix*;
  - seven skill medals, including Safety Steward;
  - a whole-class goal.

  Challenge Mode rewards careful procedure, never speed, and has no leaderboards.
- **Offline use.** Lessons, detection and offline hints keep working with no connection.

*Future enhancement:* Paper Mode, where students draw a circuit on paper and see it simulated.

## 3. Objectives

**General objective.** To develop a mobile AI lab assistant that enables students in resource-limited Philippine schools to perform guided, safe, hands-on science experiments using improvised, low-cost materials.

**Specific objectives.**

1. A computer-vision model that recognizes common household materials and basic lab equipment.
2. An Experiment Finder that suggests safe, curriculum-aligned experiments from the recognized materials.
3. Step-by-step verification of the students' real setup.
4. Safety warnings and result predictions before each step, including warnings against dangerous combinations.
5. Mixed-reality support for missing materials.
6. An AI Lab Guide with voice and chat that responds to the students' actual setup.
7. A process-based assessment and a teacher dashboard.
8. Support for Filipino and English, offline use, and low-end Android phones.
9. A small pre-test and post-test study to measure learning impact.

**Non-goals.**

- A full curriculum.
- Native iOS AR.
- Replacing the teacher.
- Face recognition or any biometric feature.
- Hazardous experiments: no open flames, strong chemicals or wall sockets.

## 4. Technology stack

| Layer | Technology | Why |
|-------|------------|-----|
| App | **React 19, Vite, TypeScript** (strict) as a **PWA** (vite-plugin-pwa / Workbox) | One codebase for student phones and teacher laptops. It installs from the browser and works offline. |
| Android build | **Bubblewrap** (Trusted Web Activity) | Packages the PWA as an `.apk` |
| UI | **Tailwind CSS v4**, in-house components, lucide icons, Inter (self-hosted), Framer Motion, Recharts | Accessible on phone, tablet and desktop, in light and dark themes |
| State and storage | **Zustand**, **Dexie** (IndexedDB) with an outbox for sync | Progress is saved offline and synced later |
| Languages | **i18next** | Filipino and English |
| Object detection | **YOLO11n** (Ultralytics), exported to **ONNX** and run with **ONNX Runtime Web** (WebGPU, falling back to WASM) in a Web Worker | Recognition runs on the device, with no video uploaded. It takes about 37 ms per frame on a laptop with WebGPU. |
| Colour reading | Canvas pixel maths: white-patch correction, CIELAB, CIEDE2000 | Reads indicator colours reliably without a heavy library |
| 3D and AR | **three.js** via React Three Fiber and drei; **WebXR** with a plain 3D fallback | Virtual materials and the Virtual mode |
| Circuits | A modified nodal analysis DC solver written in TypeScript | Lights the bulb and detects open and short circuits on the circuit board |
| AI Lab Guide | A provider-agnostic adapter, with **Gemini Flash** by default and **Claude** as the alternative, called through a **Supabase Edge Function** | API keys never reach the browser. Requests are rate-limited, and replies are filtered for safety. |
| Voice | **Web Speech API** | Push-to-talk and read-aloud. Typed input is the fallback. |
| Backend | **Supabase**: Postgres with Row Level Security, Auth, Realtime, Edge Functions (Deno) | Teacher and group data, live dashboard, secure AI proxy |
| Hosting | **Vercel** or Netlify (HTTPS) | HTTPS is required for the camera and WebXR |
| Quality | **Vitest**, Testing Library, **axe-core**, **Playwright** (phone, tablet and desktop journeys), ESLint, Prettier, **GitHub Actions** CI; **Ajv** lesson validation | Every change is type-checked, linted, unit-tested, validated and tested end to end |
| ML training | Python, Ultralytics, Roboflow, Google Colab | Trains and exports the detector |

**Privacy and safety by design.**

- Video frames stay on the phone.
- The AI Lab Guide receives a single still frame only when a student asks a question.
- Groups join with a class code, with no student accounts.
- There is no face recognition.

## 5. Team roles

| Role | Responsibility |
|------|----------------|
| Frontend | App shell, lesson player, Finder, Challenge Mode, accessibility |
| CV/ML | Detector training and export, colour reading |
| AI/Backend | AI Lab Guide, Supabase, scoring, security |
| Content/Pedagogy | Lessons, the experiment library, the hazard list, curriculum alignment |
| Design/Docs | UI design, documentation, poster, demo |

## Sources

1. OECD (2023). *PISA 2022 Results, Country Note: Philippines.*
2. Regala, J. D., & Marasigan, A. (2026). *Adapting Resource-Saving Laboratory Experiments for Functional Scientific Literacy in Hybrid Learning Modalities.* PNU Policy Brief Series 10(1). Philippine Normal University.
3. The Philippine Star (2026). "DepEd still faces backlog of 166,000 classrooms" (EDCOM 2, citing PIDS).
4. Manila Bulletin (2026). "DepEd urged to fully support science high schools" (EDCOM 2).
5. The Philippine Star (2024). "62% of high school teachers teaching outside their field, new report reveals" (EDCOM 2, SY 2023–24).
6. Senate of the Philippines (2014). Press release citing a 2012 official report on science laboratories.
7. Washington State Department of Health. *Dangers of mixing bleach with cleaners.*
8. Health Canada. *Use household chemicals safely.*
9. Missouri Poison Center. *Some things just don't mix.*

Full links are in [REFERENCES](REFERENCES.md): R7, R89, R6, R91, R90, R1, R85, R86, R87.
