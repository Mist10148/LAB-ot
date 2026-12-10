# LAB-ot

**Real, safe, hands-on science with the materials students already have.**

LAB-ot is a mobile-first Progressive Web App for resource-limited Philippine schools. Students point one phone camera at the materials on their table, and the app **recognizes them**, **suggests safe experiments they allow** (the Experiment Finder), **warns against dangerous combinations**, **checks their real hands-on work step by step**, **predicts results and shows safety warnings before each step**, and lets them **ask an AI Lab Guide** by voice or chat in Filipino or English. Teachers get a **process-based assessment** of how every group worked.

It starts from what students have: improvised household materials first, documented substitutes for missing items, and a full virtual experiment when a real setup is not possible.

> *LAB-ot* plays on two Hiligaynon meanings: *labot* (care and concern) and *lab-ot* (reaching for something).
> Built for **Code 99: CSS Hackathon 2027**, EdTech track (with AI & Automation components).

![Status](https://img.shields.io/badge/status-in%20development-orange) ![License](https://img.shields.io/badge/license-MIT-blue) ![Platform](https://img.shields.io/badge/platform-PWA%20%7C%20Android-green)

**For judges:** 🧭 [Project overview](#project-overview) · ▶️ [How to run](#how-to-run) · 📋 [Every feature and its status](docs/FEATURES.md) · 👥 [Who it's for](#who-its-for) · 🧪 [Try it without materials](#try-it-without-materials) · 📈 [Project status](#project-status)

---

## Project overview

| | |
|---|---|
| **What it is** | A mobile-first web app (PWA) that guides student groups through real, safe science experiments with one phone |
| **Who it's for** | Grade 5–10 science classes in Philippine public schools without a science lab, and their teachers ([more](#who-its-for)) |
| **The problem** | About 80% of public schools lack science labs, so experiments are skipped or replaced by worksheets ([more](#the-problem)) |
| **How it works** | The phone camera recognises the materials on the table; the Experiment Finder suggests safe experiments they allow; rule checks verify each step; an AI Lab Guide gives hints in Filipino or English; teachers see how every group worked |
| **Three modes** | **Improvised** (household materials, the main mode) · **Full Kit** (school lab equipment) · **Virtual** (the whole experiment on a 3D bench or in AR) |
| **Also inside** | Eight guided lessons, 27 safe experiments, a dangerous-combination check, Sandbox free play, Challenge Mode with the Lab Book, a teacher dashboard and a lesson builder ([every feature](docs/FEATURES.md)) |
| **Runs on** | Chrome or Edge on Android phones, tablets and laptops; works offline after the first visit; no backend or API keys needed to try it |
| **Built with** | React, TypeScript, Vite, three.js and WebXR, YOLO11n on ONNX Runtime Web, Supabase, Gemini or Claude ([tech stack](#tech-stack)) |
| **Status** | Every feature is built and on in the demo build; the hosted deploy, the Android APK and real-phone checks are still open ([status](#project-status)) |

## The problem

- **Science learning has room to grow.** In PISA 2025 Filipino 15-year-olds averaged **373** in science, 17 points up from 2022 but still far below the OECD average of 482. Only about a third (**32%**) reached basic proficiency in science, against about three in four across the OECD.
- **Schools lack laboratory resources.** A 2026 Philippine Normal University policy brief names limited resources, inadequate infrastructure, a shortage of qualified science teachers and costly materials as key challenges, especially in rural and underserved schools.
- **Facilities and funding are stretched.** EDCOM 2 reported that **70%** of public school buildings need major repair, retrofitting or condemnation, and flagged limited and declining MOOE for science programs.
- **Teachers need support.** EDCOM 2 data show that **over half of all teachers in science have no training in the subject**.
- As a result, experiments are skipped or replaced by lectures and worksheets. Teachers and students rarely know which experiments can be done **safely** with low-cost materials they already have, and improvised experiments may be done incorrectly or unsafely.
- Existing tools are either full virtual labs (no hands-on work) or AR apps that assume complete lab equipment. Very few are built around improvised household materials, support Filipino, or work offline.

Sources and details: [docs/PRD.md §3](docs/PRD.md#3-problem) · [docs/REFERENCES.md](docs/REFERENCES.md)

## Who it's for

| Audience | Who | What LAB-ot gives them |
|----------|-----|------------------------|
| **Students (main users)** | Grade 5–10 science groups in Philippine public schools without a science lab, sharing one phone | Real experiments with household materials, checked step by step, in Filipino or English |
| **Science teachers** | Teachers with large sections and little equipment, many without science training | Safety-reviewed lessons, a live dashboard and process-based scores |
| **Partially equipped schools** | Schools with some lab equipment but no complete sets | Full Kit mode for what they have, Virtual mode for the rest |
| **School heads and coordinators** | People who plan lab resources | Which lessons the school's materials allow, and a low-cost kit list |
| **Learners on their own** | A student with no class, or a curious adult | Solo mode, with stricter AI limits and an adult check for riskier experiments |

**The market:** about **80%** of Philippine public schools are estimated to lack science laboratory facilities (PBEd 2017), and a 2012 report found labs in only 1,923 of 38,521 public elementary schools and 2,809 of 7,490 public high schools. LAB-ot needs no new hardware (one Android phone per group and household materials), costs the school nothing, and runs offline after the first visit.

Sources and details: [docs/PRD.md §5](docs/PRD.md#5-target-users-and-personas)

## The solution

### Start from what you have: the Experiment Finder

Scan the table (or tick items by hand) and LAB-ot suggests experiments the group can do **with what it has**, from a curated, safety-reviewed library of **27 household experiments**: *ready now*, *almost* (one or two items missing, with a safe local substitute), or *virtual*. Suggestions never come from free-form AI answers. The scan tracks every item, so three cups seen while panning count as three, never six; it asks "Is this a beaker or a cup?" instead of guessing, and with the printed mat or size card in view it measures each item ([scan accuracy plan](docs/plans/scan-accuracy.md)).

### Safety-First Improvisation

- Only safe, non-toxic household materials are in the experiment library. No open flames, strong chemicals or high voltage.
- A **dangerous-combination check** warns when bleach, ammonia cleaners, muriatic acid, drain cleaner, rubbing alcohol or hydrogen peroxide are nearby, and explains what each forbidden pair makes (bleach + vinegar → chlorine gas). Sources: health-agency guidance listed in [REFERENCES §K](docs/REFERENCES.md).
- Every experiment shows its safety level and precautions, and safety checks happen **before** each step, not after.

### Three modes, focused on resource scarcity

| Mode | For groups with… | What happens |
|------|-------------------|--------------|
| 🥤 **Improvised** *(main focus)* | Safe household and low-cost materials | The camera recognizes cups as beakers, spoons, bottles, droppers and kitchen ingredients, and checks the setup step by step |
| 🧪 **Full Kit** | The lesson's lab equipment | The group confirms the kit before the first step, then the camera checks the real setup; only confirmed physical equipment counts |
| 📱 **Virtual** | No materials | The whole experiment is placed on the desk in AR (or a 3D view) |

Improvised Mode gives the most authentic hands-on practice, Full Kit serves schools with standard lab equipment (beakers, droppers, test tubes), and Virtual guarantees access. Virtual materials are used **only in Virtual mode**: a missing item in a physical mode is confirmed by hand, covered by a documented substitute (Improvised), or the group switches to Virtual when allowed. The app always encourages the most hands-on option available.

### Key features

> These are the highlights. **[docs/FEATURES.md](docs/FEATURES.md)** lists every feature by area, with whether it is ready in the demo build, needs the server, is a preview, or still needs a real-phone check.

- **Experiment Finder** with a **safety check.** It counts what you need (5 cups, not 1), explains every suggestion, names the **one item that would unlock the most experiments**, lists every dangerous pair among the products nearby, and can optionally ask the AI which to try first (only from the Finder's own list).
- **Material recognition with AR labels**, using on-device YOLO through ONNX Runtime Web. It works offline, and students learn equipment names as they go.
- **Lab equipment recognition** runs a second detector alongside the household model. It labels 25 apparatus classes; beakers, funnels and measuring cylinders also contribute to the Finder inventory. Models are cached after their first download. The lab model was evaluated on a public dataset and still needs independent classroom testing.
- **Step-by-step verification** of real work with "Check my step". Rule checks cover presence, count, color, order, and safety.
- **Color reading with a white reference card** for the pH experiment. Results are reported as honest pH *ranges*.
- **Predict before it happens:** students commit to a prediction, and safety warnings appear before risky steps.
- **AI Lab Guide (voice and chat)** that sees the actual setup, asks guiding questions instead of giving answers, and replies in Filipino or English in a short, **structured format** (a guiding question, a "Try this:" hint, or a bolded idea with bullets and a "Check:" question), rendered safely and read aloud cleanly. It falls back to prepared hints when offline. It supports teachers; it does not replace them.
- **Process-based assessment** covering safety, procedure, predictions, observation, self-correction, and explanation, mapped to DepEd competencies.
- **Teacher tools:** sign in, create a class with a join code, assign lessons (allowed modes, AI language, hint level, voice), set a class goal, and watch a live dashboard with common mistakes and exportable scores.
- **Challenge Mode** (gamification built on self-determination theory): LAB-ot points (each good action counts once) and sunrise levels, eight skill medals (Bronze/Silver/Gold) including the **Safety Steward** and the **Curious scientist** (for Sandbox discoveries), a branching **mission path** with short local stories, **bug hunts** where groups fix a broken setup, **weekly quests the group chooses**, a weekly **Limited Kit Challenge** (find the experiment a kit allows, spot the hazard, pick a substitute), three **mini-games** (*Safe or Not?*, *Never Mix* and *Colour Detective*), a **Lab Book** of the materials, lessons and lab tools the group has found, in English and Filipino (what each lesson taught, how to use each tool, a safety tip), rotating group roles and one shared **class lantern** goal. It rewards good process, never speed; no leaderboards, no timers, and nothing is ever taken away.
- **Sandbox mode** (on by default; `VITE_FEATURE_SANDBOX=false` turns it off): a free-play lab with no steps. Try any material on the bench, in a Virtual, Real-lab (scan your table) or Mixed sandbox; the rules engine decides every mix from the lessons' own data ("Nothing visible happens" for anything else), dangerous pairs like bleach and vinegar are blocked, every material has a "What is this?" card, and the AI Lab Guide offers help once it recognises what you are trying ([plan](docs/plans/sandbox-mode.md)).
- **Optional learner accounts:** after a first lesson, a learner (a student or a curious adult) may keep their own progress in an account and get it back on another phone. It is never required. The learner's email is used only for recovery and never shown to teachers; there are no real names. Anyone under 18 is asked to get an adult's help. The account can be deleted from Settings ([plan](docs/plans/student-accounts.md)).
- **Lesson builder:** teachers copy a lesson, adapt its words and AI settings in English and Filipino, and export it as JSON.
- **Printables:** a low-cost kit guide and an A4 colour reference mat generated from the lesson.
- **Works on phone, tablet and desktop**, with a warm "sunrise" light theme and an indigo-night dark theme.
- **Eight guided lessons:** red-cabbage pH indicator, baking soda balloon, dissolving sugar (fair test), separating mixtures, properties of magnets, refraction, **simple circuits** (with a tap-to-build circuit board and a DC solver that lights bulbs and flags short circuits), and the starch test with iodine.
- **Virtual bench camera overlay:** see the 3D bench over a live camera on phones without supported surface-tracked AR. With the printed reference mat in view, the bench stands on the mat and follows it as the phone moves; compatible phones can also use WebXR to place the bench on a surface. The red-cabbage Cup A step also has an experimental [Shared AR Lab](docs/SHARED-AR.md) using a local laptop helper; real offline and two-phone checks are still open.
- **A bench that looks and behaves like the real thing:** clear cups, jars, bottles and glassware at their real sizes, liquids at the level their volume reaches, and colours, fizz and a filling balloon that only a rules engine decides, the same in 2D and 3D. → [docs/BENCH-ART.md](docs/BENCH-ART.md)
- **Built for Philippine classrooms:** one phone per group, offline-first, low-end Android, Filipino and English, and a low-cost kit guide.

### Main module: red-cabbage pH indicator

A safe, cheap chemistry experiment that uses calamansi, vinegar, water, baking soda, and soap. The color changes are vivid and easy for the camera to verify. → [docs/modules/red-cabbage-ph.md](docs/modules/red-cabbage-ph.md)

Also built: **simple electric circuits** with real cells and foil (Improvised) or the circuit board (Virtual). → [docs/modules/simple-circuits.md](docs/modules/simple-circuits.md)

**Behind flags, on by default since P8-331:** one **welcome and sign-in page** for students, class groups and teachers (with password reset), and a **Teacher area** with its own pages for classes, assignments, results and class settings (turn the AI off for a class). → [docs/plans/sign-in-and-teacher-area.md](docs/plans/sign-in-and-teacher-area.md)

**Paper Mode (experimental, not yet properly tested; behind a flag that is on by default, `VITE_FEATURE_PAPER_MODE=false` turns it off):** inside Virtual mode, lessons that support it (separating-mixtures so far) let students draw the lab setup on a printed sheet, scan it and have the apparatus named and checked. After a drawing passes its check, labels and pour arrows are drawn over a photo of the page, and over the printed sheet live when its four corner marks are in view; the step's own bench pour can also be replayed on the on-screen bench. It is an experimental feature: the scan, recognition and overlays are tested on synthetic pages only, so the recognition is not measured on real hand drawings and the real-phone tests are still open. Treat it as a preview, not a finished feature. It works for one lesson only (separating-mixtures); Paper Mode for the other lessons and for circuit diagrams is a future enhancement, because each lesson needs its own apparatus list, setup rules and teacher review.

### Screenshots

| Home | Finder safety check | Never Mix |
|:---:|:---:|:---:|
| <img src="docs/img/home.png" width="220" alt="Home screen: What can we do with what we have?"> | <img src="docs/img/finder-safety.png" width="220" alt="Experiment Finder warning that bleach and vinegar make chlorine gas"> | <img src="docs/img/never-mix.png" width="220" alt="Never Mix mini-game explaining a safe pair"> |
| **Limited Kit Challenge** | **Mission path** | **Teacher dashboard** |
| <img src="docs/img/kit-challenge.png" width="220" alt="Weekly Limited Kit Challenge with its household kit"> | <img src="docs/img/missions.png" width="220" alt="Branching mission path of lessons"> | <img src="docs/img/teacher.png" width="220" alt="Teacher dashboard with demo group scores"> |

| iPad (landscape) | Laptop |
|:---:|:---:|
| <img src="docs/img/home-tablet.png" width="360" alt="Home on an iPad in landscape: the question card, quests and the bottom bar with the yellow Scan button in the middle"> | <img src="docs/img/home-laptop.png" width="400" alt="Home on a laptop: the top bar with every page and the yellow Scan button in the middle"> |

<img src="docs/images/demo-virtual-bench.gif" width="560" alt="Demo: on the 3D virtual bench, red cabbage extract is poured into five cups, then calamansi, baking soda and soap turn them pink-red, blue and blue-green">

<img src="docs/images/bench/lesson-3d-desktop.png" width="540" alt="The 3D virtual bench: five clear cups of red cabbage indicator turned pink-red, purple, blue and blue-green, each labelled with its colour's name">

Captured from the production build (phone, iPad in landscape and a 1440 px laptop) with `node apps/web/scripts/screenshots.mjs`.

## How it works

```mermaid
flowchart LR
    CAM[Phone camera] --> DET[On-device YOLO<br/>ONNX Runtime Web]
    CAM --> COL[Color reader<br/>white-card correction]
    DET --> RULES[Rule engine<br/>step checks + safety]
    COL --> RULES
    RULES --> UI[Lesson UI + AR]
    UI -->|Ask / Check| AI[AI Lab Guide<br/>Edge Function → LLM]
    UI --> LOG[Assessment events<br/>IndexedDB → Supabase]
    LOG --> DASH[Teacher dashboard]
```

- **Rules first, AI second.** Deterministic checks decide correctness and safety. The AI explains and guides.
- **AI only on demand.** The LLM is called only when a student asks or taps Check, never on every frame. No faces or personal data are sent.
- **Provider-agnostic.** Gemini Flash is the default and Claude is the alternative. The provider is chosen with environment variables.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Tech stack

| Layer | Technology |
|-------|-----------|
| App | React · Vite · TypeScript · PWA (vite-plugin-pwa) · Android APK via Bubblewrap (TWA) |
| UI | Tailwind CSS v4 (semantic tokens, light/dark) · Framer Motion · lucide · Recharts · i18next · Inter (self-hosted) |
| 3D / AR | three.js · React Three Fiber · WebXR (@react-three/xr), lazy-loaded |
| Vision | YOLO11n (Ultralytics) → ONNX → ONNX Runtime Web (WebGPU/WASM) · canvas color math (CIELAB, ΔE) |
| AI Lab Guide | Provider-agnostic adapter: Gemini Flash (default) / Claude · Web Speech API |
| Backend | Supabase (Postgres + RLS, Auth, Realtime, Edge Functions) · Dexie (offline outbox) |
| Hosting | Vercel or Netlify (HTTPS, CSP headers included) |
| Quality | Vitest · Testing Library · axe-core · Playwright · pgTAP · GitHub Actions |

Why these choices: [docs/TECH-STACK.md](docs/TECH-STACK.md)

## How to run

The app is **local-first**. It runs fully on the device with the bundled lessons and the detector model, with no backend and no API keys. Supabase and the AI provider are optional. They add sync, a multi-device dashboard, and live AI Lab Guide answers.

### Choose how to run it

| You want to… | Do this | You need |
|--------------|---------|----------|
| **Try it quickly on a laptop** | [Run the packaged build](#run-the-packaged-build) | The build zip, Python 3 or Node.js 18+, Chrome or Edge |
| **Run it from the source code** | [Run locally](#run-locally) | Node.js 22+, git, Chrome or Edge |
| **Try it on a phone** | Open an HTTPS copy of the app (a preview deploy or an HTTPS tunnel to your laptop) in Chrome, then *Install app* | An Android phone with Chrome |
| **Use classes, the live dashboard and live AI answers** | [Connect the backend](#connect-the-backend-optional) | A Supabase project and a Gemini or Anthropic API key |

Once it is open, follow [Try it without materials](#try-it-without-materials) for a five-minute tour.

### Run the packaged build

The build zip (`LAB-ot.zip`, submitted for Milestone 3 and made with `npm run package`) holds the finished app in `dist/`, plus `serve.py` and `HOW-TO-RUN.txt`.

1. Unzip it and open a terminal (Windows: PowerShell) in the unzipped folder.
2. Start a local server with **one** of these:

   ```bash
   python serve.py               # Python 3
   npx serve -s dist -l 8080     # Node.js 18 or newer
   ```

3. Open **http://localhost:8080** in Chrome or Edge and allow the camera when asked.

Don't double-click `index.html`: browsers block the camera and offline features on `file://` pages. On an older computer, choose **Settings → Graphics → Quality: Low** or **Bench view: 2D**.

### Prerequisites

- Node.js 22 or newer, and npm
- Chrome or Edge (desktop or Android) for the camera, WebGPU, and WebXR
- *Optional:* a Supabase project plus a Gemini or Anthropic API key for the AI Lab Guide
- *Optional:* Python 3.11+ to re-export or train the detector (`ml/`)

### Run locally

```bash
git clone https://github.com/Mist10148/LAB-ot.git
cd LAB-ot
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server (copies onnxruntime-web binaries to `public/ort/` first) |
| `npm test` | Unit, component and accessibility tests (Vitest) |
| `npm run test:e2e` | 42 Playwright cases across phone, tablet and desktop Chromium profiles (126 executions), incl. solo-mode AI against a mock provider under the production CSP, incl. a synthetic-camera scan; service workers are blocked (after `npm run build`; locally add `PW_CHANNEL=msedge` or `chrome` to use an installed browser) |
| `npm run test:visual` | Bench gallery snapshots and frame-rate checks against the dev server (`-win32` snapshots locally; CI runs them in a pinned Playwright Docker image with `-linux` snapshots, refreshed by the manual "Update visual snapshots" workflow; see [TESTING §1.4](docs/TESTING-AND-EVALUATION.md#14-bench-art-checks-p8-25-to-p8-40)) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run lessons:validate` | Validate lessons, catalog, materials, challenges and missions |
| `npm run lessons:validator` | Rebuild the runtime lesson validator and generated server lesson data after schema or lesson changes |
| `npm run build` / `npm run preview` | Production PWA build / local preview |
| `npm run check:secrets` | Scan the build for API keys and service-role tokens |
| `npm run release:pdfs` | Print `release/LAB-ot_ProjectDescription.pdf` (from `docs/PROJECT-DESCRIPTION.md`) and `release/LAB-ot_RepoLink.pdf`; `TEAM_NAME=…` renames them |
| `npm run print:export` | Write the printable reference mats and the Paper Mode sheet to `docs/print/` |
| `npm run bench:examples` | Draw the bench's example item drawings into `docs/images/bench/examples/` |
| `npm run package` | Package the web build with `HOW-TO-RUN.txt` (school-PC and phone steps), `serve.py` (a Python server with correct MIME types) and `README.txt` as `release/LAB-ot.zip`; `TEAM_NAME=…` renames it and `APK=path/to/app.apk` adds the Android app |

The camera and WebXR need **HTTPS** or `localhost`. To test on a phone, deploy a preview (Vercel/Netlify) or use an HTTPS tunnel.

### Try it without materials

1. **Find** → open "Add items the camera can't see" → tick *Clear cup or glass*, *Red cabbage (extract)*, *Vinegar*, *Baking soda*, and *Clean water*. The red-cabbage lesson appears under **Ready now**, and **Get one more thing** shows which item unlocks more.
2. Start it in **Virtual** mode, pick a liquid, and drag its bottle over a cup (or tap the cup) to pour.
3. **Teacher** → **Load demo data** to see the dashboard with eight sample groups (with a class server configured, open **On this phone** under the sign-in card first).
4. **Missions** → follow the path; after the lesson, the bug hunt "Lina's messy table" unlocks. **Badges** shows medals, the colour journal and science days.
5. **Games** → play *Safe or Not?* or *Colour Detective*; **Missions** → choose this week's quests; the **Lab Book** shows the materials, lessons and tools you have found.
6. **Settings** → **Lesson builder** to copy and adapt a lesson.

### Connect the backend (optional)

```bash
cp .env.example apps/web/.env.local        # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
supabase link --project-ref <project-ref>
supabase db push                           # migrations in supabase/migrations
supabase secrets set LLM_PROVIDER=gemini LLM_MODEL=<current-gemini-flash-model-id> GEMINI_API_KEY=<key>
supabase functions deploy ai-teacher
supabase functions deploy score-session    # server-side score recompute
```

For the complete steps, including the auth hook and anonymous sign-ins, see [supabase/README.md](supabase/README.md).

### Using LAB-ot without a teacher

A student alone can do every lesson with no class: the live AI Lab Guide answers under stricter limits (4 a minute, 40 a day per device, 200 a day per network, never the stronger model) and falls back to prepared hints; voice has a device switch; stars, medals and quests work offline with a personal weekly lantern; and S2 experiments ask "Is an adult with you?" first. On the server, set `AI_IP_SALT` (16+ random characters) to enable it, or `AI_SOLO_MODE=off` for class-only AI. Details: [AI-LAB-GUIDE §9.1](docs/AI-LAB-GUIDE.md#91-solo-mode-a-student-with-no-class).

### Switch the AI provider

```bash
supabase secrets set LLM_PROVIDER=anthropic LLM_MODEL=claude-haiku-5-5   LLM_MODEL_ESCALATION=claude-sonnet-5-5 ANTHROPIC_API_KEY=<key>
```

No code changes are needed. See [docs/AI-LAB-GUIDE.md](docs/AI-LAB-GUIDE.md).

### Detector model

The app ships two YOLO11n models in `apps/web/public/models/`: `sinag-detector-v0-coco-320.onnx` (pretrained on COCO: cups, bottles, bowls, spoons, fruit and more) and a 25-class lab-equipment model trained for LAB-ot (beakers, flasks, test tubes and other apparatus). Both run on the device. To re-export or retrain them, see [ml/README.md](ml/README.md).

### Build and install on Android

After deploying the web app to HTTPS, Bubblewrap can build a signed APK using your signing credentials:

```bash
npm run build                      # web build -> apps/web/dist
npx @bubblewrap/cli init --manifest=https://<your-domain>/manifest.webmanifest
npx @bubblewrap/cli build          # -> app-release-signed.apk
```

The signed APK, `assetlinks.json` hosting, and installation on two real phones still need to be completed and verified. A GitHub Release with the APK, web ZIP, model, and release notes is planned, not yet published. The CI `dist` artifact is a temporary build artifact, not a release.

## Documentation

| Document | Description |
|----------|-------------|
| [Features](docs/FEATURES.md) | Every feature, grouped by area, with its status |
| [Product Requirements (PRD)](docs/PRD.md) | Problem, users, modes, requirements, scope, metrics, risks |
| [Phase Tasks](docs/PHASE-TASKS.md) | Build plan by phase, with tasks, owners, and exit criteria |
| [Architecture](docs/ARCHITECTURE.md) | System design, data flow, offline and AR strategies |
| [Tech Stack](docs/TECH-STACK.md) | Technology choices, alternatives, and risks |
| [AI Lab Guide](docs/AI-LAB-GUIDE.md) | Adapter, context, prompt, hint ladder, guardrails |
| [Computer Vision](docs/COMPUTER-VISION.md) | Classes, datasets, training, color reading, Paper Mode (experimental) |
| [Experiment Finder](docs/EXPERIMENT-FINDER.md) | Suggests experiments from available materials |
| [Experiment Catalog](docs/EXPERIMENT-CATALOG.md) | 27 safe, low-cost experiments (8 with guided lessons) |
| [Lesson Specification](docs/LESSON-SPEC.md) | Lesson JSON format: materials, steps, rules |
| [Data Model](docs/DATA-MODEL.md) | Database tables, RLS, offline sync |
| [Assessment](docs/ASSESSMENT.md) | Process-based rubric, events, stars |
| [Privacy and Safety](docs/PRIVACY-AND-SAFETY.md) | Data privacy, AI safety, lab safety, policy alignment |
| [Testing and Evaluation](docs/TESTING-AND-EVALUATION.md) | Tests, accuracy targets, pilot study design |
| [Module: Red Cabbage pH](docs/modules/red-cabbage-ph.md) | First experiment module |
| [Module: Simple Circuits](docs/modules/simple-circuits.md) | Circuits lesson, circuit board and solver model |
| [Demo Script](docs/DEMO-SCRIPT.md) | Demo Day pitch flow and fallbacks |
| [Hackathon Submission](docs/HACKATHON-SUBMISSION.md) | Deliverables checklist |
| [Glossary](docs/GLOSSARY.md) | Terms in English and Filipino |
| [Project Description](docs/PROJECT-DESCRIPTION.md) | Milestone 1: project description and tech stack (export to PDF) |
| [Bug-Fix Log](docs/BUGFIX-LOG.md) | Every bug found in the December 2026 audits and how it was fixed |
| [References](docs/REFERENCES.md) | Sources |

Start at the [documentation index](docs/README.md) for the recommended reading order.

## Project status

For the status of each feature rather than each phase, see [docs/FEATURES.md](docs/FEATURES.md).

| Phase | Status |
|-------|--------|
| Documentation and planning | ✅ Done |
| P0–P1 Setup and app shell (PWA, responsive shell, themes, i18n, offline store, CI) | 🟨 Implemented · hosting, device checks, offline completion and Filipino review pending |
| P2 Computer vision (in-browser YOLO, AR labels; COCO bootstrap model) | 🟨 Implemented · custom model and device evaluation pending (INT8 trial: [ml/README](ml/README.md)) |
| P3 Lesson engine, **8 lessons**, **Experiment Finder** (27 experiments) with dangerous-combination check | 🟨 Implemented · real-extract calibration and offline phone completion pending |
| P4 AI Lab Guide (Edge Function, chat, voice, hint ladder, offline hints, second opinion, eval set) | 🟨 Implemented · 30 recorded frame scenarios with two raters, live AI and phone voice evaluation pending |
| P5 Virtual Mode and mode boundaries (R3F, WebXR, marker-mat anchoring, reaction engine, real-size bench art in 2D and 3D) | 🟨 Implemented · real-device WebXR and mat validation pending |
| P6 Assessment, sync, server score recompute, teacher sign-in, classes, assignments, live dashboard | 🟨 Implemented (incl. Background Sync) · live Supabase classroom flows pending |
| P7 Stretch: simple circuits (with LED), Challenge Mode (quests, Limited Kit, Never Mix, Lab Book journal with a lab assistant), lesson builder (text, materials, AI options), kit guide | 🟨 Mostly done · circuit detector classes pending; Paper Mode is experimental (on by default, one lesson only, tested on synthetic pages only) |
| P8 Quality: nine code audits (252 logged fixes, see [BUGFIX-LOG](docs/BUGFIX-LOG.md)), accessibility, e2e under CSP incl. fake camera and a printed-mat camera, 2D bench with automatic fallback, graphics settings, direct manipulation in AR, bench art with a gallery, visual snapshots and frame-rate checks ([BENCH-ART](docs/BENCH-ART.md)), Lighthouse; **real physics** (Realistic: Rapier in 3D, planck.js in 2D; Quirky: hand-made motion) and **model detail** (Low-, Mid-, High-poly) chosen per device ([plan](docs/plans/bench-physics.md)) | 🟨 Partly done · device and field evaluations pending |
| P9 APK, release, submission | 🟨 Started · project description PDF, repo-link PDF, the promotional poster and the `npm run package` zip done; APK, deploy and uploads pending |

[CI run 47523424789](https://github.com/Mist10148/LAB-ot/actions/runs/47523424789) and [Visual run 47523424821](https://github.com/Mist10148/LAB-ot/actions/runs/47523424821) passed on commit `ca8a993`: 705 Vitest tests in 91 files, 33 Playwright cases (99 executions on phone, tablet and desktop) under the production CSP, lesson validation, generated-file freshness, formatting, type checks, lint, production build, secret scan, Deno checks and 43 AI eval scenarios validated without a model call; the bench gallery's 15 snapshots per platform match in the pinned Playwright image. Locally (5 December 2026, Windows): the same unit and e2e results, and `npm run test:visual` with Low at 54 fps with the CPU slowed 4×. These results do not prove real-device, physical-camera or offline PWA completion. Locally (7 December 2026, Windows, after the sandbox work): 982 Vitest tests in 124 files, 42 Playwright cases (126 executions, with Sandbox mode on in its own preview build), the visual suite (10 checks) and the Deno checks pass. Locally (7 December 2026, after the liquid tilt, scan accuracy and learner accounts work): 1,061 Vitest tests in 137 files and 45 Playwright cases (135 executions) pass; the pgTAP RLS tests run in CI's `database` job. Sandbox mode is on by default since P8-114; its e2e tests run against the default build (46 Playwright cases, 138 executions). Since P8-331 (10 December 2026) every feature flag is on by default in the demo build; a separate build with them off is tested on port 4174.

Details: [docs/PHASE-TASKS.md](docs/PHASE-TASKS.md#build-status)

## Project structure

```
sinag-lab/
├─ apps/web/                 # React PWA (student + teacher)
│  ├─ public/models/         # ONNX detector + labels
│  ├─ e2e/                   # Playwright journeys
│  └─ src/
│     ├─ app/                # router, responsive layout, error page
│     ├─ components/ui/      # UI kit
│     ├─ content/            # lesson registry, types, generated validator
│     ├─ features/finder/    # Experiment Finder (inventory, scoring)
│     ├─ features/detection/ # YOLO worker, decoding, multi-frame confirmation
│     ├─ features/color/     # white-card correction, Lab, CIEDE2000
│     ├─ features/rules/     # step rule engine
│     ├─ features/lesson/    # lesson player
│     ├─ features/ai/        # AI Lab Guide client, second opinion
│     ├─ features/virtual/   # R3F / WebXR virtual bench
│     ├─ features/assessment/# events, rubric scoring, stars
│     ├─ features/challenge/ # Challenge Mode: points, medals, missions, bug hunts, kit, games
│     ├─ features/circuits/  # DC circuit solver and circuit board
│     ├─ features/classroom/ # classes, assignments, goals, live dashboard
│     ├─ features/builder/   # lesson builder
│     ├─ features/print/     # reference mat generator
│     ├─ features/dashboard/ # teacher aggregates, CSV, demo data
│     └─ pages/              # routes
├─ lessons/                  # materials, catalog, hazards, missions, mini-games, almanac, 8 lessons + schema
├─ supabase/                 # migrations, RLS tests, ai-teacher + score-session Edge Functions, shared scoring
├─ ml/                       # detector export/training scripts
├─ scripts/                  # validation, asset sync, print export, secret scan
└─ docs/                     # documentation (+ docs/print/)
```

## Safety first

LAB-ot lessons use **household-safe materials only**. Bleach, drain cleaners, mains electricity, and anything labelled corrosive or poison are never allowed, and the Experiment Finder warns about every dangerous pair it knows (from `lessons/hazards.json`). Hot water is handled by the teacher. The app shows safety warnings before risky steps and blocks unsafe setups. See [docs/PRIVACY-AND-SAFETY.md](docs/PRIVACY-AND-SAFETY.md).

## Privacy

- Groups join with a class code and a group name. **No student names are required.**
- Camera video is processed **on the device** and never stored.
- When a student asks the AI Lab Guide, only a **cropped, downscaled picture of the work area** is sent. Faces are excluded and nothing is stored.
- The design follows the Data Privacy Act (RA 10173) and DepEd's guidance on AI in basic education.

## Team

| Role | Responsibility |
|------|----------------|
| Frontend | PWA, UI, camera, AR/3D |
| CV/ML | Datasets, detector, color reading |
| AI/Backend | Supabase, Edge Functions, AI Lab Guide |
| Content/Pedagogy | Lessons, translations, assessment, pilot |
| Design/Docs | UI/UX, illustrations, documentation, poster, pitch |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit conventions, and the PR checklist.

## Credits

The third-party libraries, datasets, models, and assets, along with our **AI-use disclosure**, are listed in [CREDITS.md](CREDITS.md).

## License

[MIT](LICENSE). Third-party components keep their own licenses (see [CREDITS.md](CREDITS.md)).
