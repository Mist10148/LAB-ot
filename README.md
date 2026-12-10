# LAB-ot

**Real, safe, hands-on science with the materials students already have.**

<img src="docs/images/demo-virtual-bench.gif" width="560" alt="Demo: on the 3D virtual bench, red cabbage extract is poured into five cups, then calamansi, baking soda and soap turn them pink-red, blue and blue-green">

LAB-ot is a mobile-first web app (PWA) for Philippine public schools without a science lab. A student group points one phone at the materials on their table. LAB-ot recognizes them, suggests safe experiments they allow, warns about dangerous combinations, checks each step of the real experiment, and answers questions through an AI Lab Guide in Filipino or English. Teachers see how every group worked, not only the final answer.

> _LAB-ot_ plays on two Hiligaynon meanings: _labot_ (care and concern) and _lab-ot_ (reaching for something).
> Built for **Code 99: CSS Hackathon 2027**, EdTech track (with AI & Automation components).

**For judges:** [Try it in five minutes](#try-it-in-five-minutes) · [How to run](#how-to-run) · [Every feature and its status](docs/FEATURES.md) · [Product requirements](docs/PRD.md) · [Project status](#project-status)

---

## At a glance

|                  |                                                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Who it's for** | Grade 5–10 science classes in Philippine public schools without a science lab, and their teachers                                                     |
| **The problem**  | Most public schools have no science lab, so experiments are skipped or replaced by worksheets                                                         |
| **Three modes**  | **Improvised** (household materials, the main mode) · **Full Kit** (school lab equipment) · **Virtual** (the whole experiment on a 3D bench or in AR) |
| **Content**      | 8 guided lessons and 27 safety-reviewed household experiments                                                                                         |
| **Runs on**      | Chrome or Edge on Android phones, tablets and laptops; works offline after the first visit; no backend or API keys needed to try it                   |
| **Built with**   | React, TypeScript, Vite, three.js and WebXR, YOLO11n on ONNX Runtime Web, Supabase, Gemini or Claude                                                  |
| **Status**       | Every feature is built and on in the demo build. The hosted deploy, the Android APK and tests on real phones in classrooms are still open             |

## The problem

- **Science results are low.** In PISA 2025, Filipino 15-year-olds averaged **373** in science (OECD average 482). Only about a third (**32%**) reached basic proficiency, against about three in four across the OECD.
- **Schools lack labs and trained teachers.** A 2026 Philippine Normal University policy brief names limited resources, poor infrastructure, a shortage of qualified science teachers and costly materials as key challenges. EDCOM 2 data show that **over half of all teachers in science have no training in the subject**.
- **Few schools have a lab at all.** The most recent counts are old: a 2012 report found labs in only 1,923 of 38,521 public elementary schools and 2,809 of 7,490 public high schools, and a 2017 estimate (PBEd) put about **80%** of public schools without lab facilities.
- **Existing tools don't fit.** Virtual labs such as PhET replace hands-on work with screen taps. Commercial virtual labs such as Labster need paid licenses and a steady connection. AR lab apps assume a complete kit. Very few start from household materials, check the real setup, support Filipino, or work offline.

Sources: [PRD §3](docs/PRD.md#3-problem) · [REFERENCES](docs/REFERENCES.md)

## What it does

- **Experiment Finder.** Scan the table (or tick items by hand) and get experiments from a curated library of 27, ranked _Ready now_, _Almost_ (with a safe local substitute) or _Virtual_. It counts items (5 cups, not 1), names the one item that would unlock the most experiments, and never takes suggestions from free-form AI answers.
- **Safety first.** Only household-safe materials are in the library. A dangerous-combination check warns when bleach, ammonia cleaners, muriatic acid, drain cleaner, rubbing alcohol or hydrogen peroxide are nearby and explains what each forbidden pair makes. Safety notes must be acknowledged before each step, and steps with sharp items, chemicals or hot water wait for an adult.
- **Step-by-step checks of real work.** On-device detection labels each item ("cup → beaker"), and "Check my step" runs rule checks for presence, count, color, order and safety. The pH lesson reads color against a white reference card and reports a pH _range_.
- **AI Lab Guide.** Voice or chat in Filipino or English. It sees the current step and a cropped picture of the work area, asks guiding questions instead of giving answers, and falls back to prepared hints offline. It supports the teacher; it does not replace them.
- **Teacher tools.** Classes with a join code, lesson assignments (allowed modes, AI language, hint level), a live dashboard with common mistakes, process-based scores and CSV export.
- **Challenge Mode.** Points, medals, a mission path, bug hunts, weekly quests, mini-games and a Lab Book journal. It rewards good process, never speed: no leaderboards, no timers, and nothing is ever taken away.

Also built: Sandbox free play, a lesson builder, printable kit guides and reference mats, optional learner accounts, and a camera overlay that stands the 3D bench on a printed mat. **Experimental:** Paper Mode (draw a setup on paper and have it checked) works for one lesson and has been tested on synthetic pages only. → [Every feature and its status](docs/FEATURES.md)

**Eight lessons:** red-cabbage pH indicator (the main module), baking soda balloon, dissolving sugar (fair test), separating mixtures, properties of magnets, refraction, simple circuits, and the starch test with iodine.

### Screenshots

|                                                     Home                                                     |                                                     Finder safety check                                                      |                                        Teacher dashboard                                        |
| :----------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------: |
|        <img src="docs/img/home.png" width="220" alt="Home screen: What can we do with what we have?">        | <img src="docs/img/finder-safety.png" width="220" alt="Experiment Finder warning that bleach and vinegar make chlorine gas"> |   <img src="docs/img/teacher.png" width="220" alt="Teacher dashboard with demo group scores">   |
|                                          **Limited Kit Challenge**                                           |                                                       **Mission path**                                                       |                                          **Never Mix**                                          |
| <img src="docs/img/kit-challenge.png" width="220" alt="Weekly Limited Kit Challenge with its household kit"> |                    <img src="docs/img/missions.png" width="220" alt="Branching mission path of lessons">                     | <img src="docs/img/never-mix.png" width="220" alt="Never Mix mini-game explaining a safe pair"> |

## Try it in five minutes

1. **Find** → open "Add items the camera can't see" → tick _Clear cup or glass_, _Red cabbage (extract)_, _Vinegar_, _Baking soda_ and _Clean water_. The red-cabbage lesson appears under **Ready now**.
2. Start it in **Virtual** mode, pick a liquid, and drag its bottle over a cup (or tap the cup) to pour.
3. **Teacher** → **Load demo data** to see the dashboard with eight sample groups.
4. **Missions** → follow the path; after the lesson, the bug hunt "Lina's messy table" unlocks.
5. **Games** → play _Safe or Not?_ or _Colour Detective_; the **Lab Book** shows what you have found.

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
- **AI only on demand.** The model is called only when a student asks or taps Check, never on every frame.
- **Provider-agnostic.** Gemini Flash by default, Claude as the alternative, chosen with environment variables.

More: [ARCHITECTURE](docs/ARCHITECTURE.md) · [TECH-STACK](docs/TECH-STACK.md)

## How to run

The app is **local-first**: it runs fully on the device with the bundled lessons and detector models, with no backend and no API keys. Supabase and an AI provider are optional; they add sync, the multi-device dashboard and live AI answers.

### Run the packaged build (quickest)

1. Unzip `LAB-ot.zip` and open a terminal in the unzipped folder.
2. Run `python serve.py` (Python 3) or `npx serve -s dist -l 8080` (Node.js 18+).
3. Open **http://localhost:8080** in Chrome or Edge and allow the camera.

Don't double-click `index.html`: browsers block the camera and offline features on `file://` pages. On an older computer, choose **Settings → Graphics → Quality: Low** or **Bench view: 2D**.

### Run from source

Needs Node.js 22+, git, and Chrome or Edge.

```bash
git clone https://github.com/Mist10148/LAB-ot.git
cd LAB-ot
npm install
npm run dev          # http://localhost:5173
```

The camera and WebXR need **HTTPS** or `localhost`. To test on a phone on the same Wi-Fi, run `npm run dev:https`; otherwise use a preview deploy (Vercel or Netlify) or an HTTPS tunnel.

| Command                              | What it does                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev:https`                  | Dev server over https on your Wi-Fi (port 5190), so a phone can use the camera; accept the certificate warning once per device |
| `npm test`                           | Unit, component and accessibility tests (Vitest)                                                                               |
| `npm run test:e2e`                   | Playwright journeys on phone, tablet and desktop profiles under the production CSP (after `npm run build`)                     |
| `npm run test:visual`                | Bench snapshot and frame-rate checks                                                                                           |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                                                                                            |
| `npm run lessons:validate`           | Validate lessons, catalog, materials, challenges and missions                                                                  |
| `npm run build` / `npm run preview`  | Production PWA build / local preview                                                                                           |
| `npm run check:secrets`              | Scan the build for API keys and service-role tokens                                                                            |
| `npm run package`                    | Build `release/LAB-ot.zip` with `HOW-TO-RUN.txt` and `serve.py`                                                                |

### Connect the backend (optional)

```bash
cp .env.example apps/web/.env.local        # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
supabase link --project-ref <project-ref>
supabase db push
supabase secrets set LLM_PROVIDER=gemini LLM_MODEL=<current-gemini-flash-model-id> GEMINI_API_KEY=<key>
supabase functions deploy ai-teacher
supabase functions deploy score-session
```

To use Claude instead: `supabase secrets set LLM_PROVIDER=anthropic LLM_MODEL=<current-claude-model-id> ANTHROPIC_API_KEY=<key>`. No code changes are needed. Full steps, including solo-mode limits and anonymous sign-ins: [supabase/README.md](supabase/README.md) · [AI-LAB-GUIDE](docs/AI-LAB-GUIDE.md)

### For developers: feature flags

Every feature flag is on by default in the demo build. Set any of these to `false` to turn a feature off: `VITE_FEATURE_SANDBOX`, `VITE_FEATURE_PAPER_MODE`, `VITE_FEATURE_LAB_JOURNAL`. The full list is in [FEATURES](docs/FEATURES.md).

## Project status

| Area                                                    | Status                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| App shell, offline store, themes, Filipino and English  | Built · Filipino native-speaker review and offline test on real phones pending  |
| Computer vision (two on-device YOLO11n models)          | Built · household model is COCO-pretrained; classroom accuracy not yet measured |
| Lessons, Experiment Finder, dangerous-combination check | Built · real cabbage-extract color calibration pending                          |
| AI Lab Guide (chat, voice, hint ladder, offline hints)  | Built · live AI and phone-voice evaluation pending                              |
| Virtual mode, AR and the printed-mat overlay            | Built · real-device WebXR and mat checks pending                                |
| Assessment, sync, teacher classes and dashboard         | Built · live classroom run pending                                              |
| Challenge Mode, Sandbox, lesson builder, kit guide      | Built · Paper Mode experimental (one lesson)                                    |
| Release: APK, hosted deploy, GitHub Release             | Started · project description PDF and packaged zip done; APK and deploy pending |

**Latest local test run (7 December 2026):** 1,061 Vitest tests in 137 files and 46 Playwright cases (138 runs across phone, tablet and desktop) pass. These results do not prove real-device, physical-camera or offline completion. History and measured results: [TESTING-AND-EVALUATION](docs/TESTING-AND-EVALUATION.md) · build plan: [PHASE-TASKS](docs/PHASE-TASKS.md)

## Safety and privacy

- **Lab safety.** Household-safe materials only. Bleach, drain cleaners, mains electricity and anything labelled corrosive or poison are never part of an experiment, and the Finder warns about every dangerous pair in `lessons/hazards.json`. Hot water is handled by an adult. → [PRIVACY-AND-SAFETY](docs/PRIVACY-AND-SAFETY.md)
- **No student names.** Groups join with a class code and a group name. Optional learner accounts use an email only to recover the account; teachers never see it, and anyone under 18 is asked to get a parent's, guardian's or teacher's help.
- **Camera stays on the device.** Video is processed on the phone and never stored. Nothing looks for or stores faces.
- **What the AI sees.** Only when a student taps Ask or Check, a downscaled picture **cropped to the detected lab items or the color card** is sent. If there is nothing to crop to, no image is sent. → [PRIVACY-AND-SAFETY §2.2](docs/PRIVACY-AND-SAFETY.md#22-keeping-faces-and-personal-data-out-of-ai-requests)
- The design follows the Data Privacy Act (RA 10173) and DepEd's guidance on AI in basic education.

## Project structure

```
LAB-ot/
├─ apps/web/      # React PWA (student + teacher): features/, pages/, e2e/, public/models/
├─ lessons/       # materials, catalog, hazards, missions, 8 lessons + schema
├─ supabase/      # migrations, RLS tests, Edge Functions
├─ ml/            # detector export and training scripts
├─ scripts/       # validation, asset sync, print export, secret scan
└─ docs/          # documentation
```

## Documentation

Start at the [documentation index](docs/README.md). The main documents are [Features](docs/FEATURES.md), [PRD](docs/PRD.md), [Architecture](docs/ARCHITECTURE.md), [AI Lab Guide](docs/AI-LAB-GUIDE.md), [Experiment Finder](docs/EXPERIMENT-FINDER.md), [Assessment](docs/ASSESSMENT.md), [Privacy and Safety](docs/PRIVACY-AND-SAFETY.md) and [Testing and Evaluation](docs/TESTING-AND-EVALUATION.md).

## Team

| Role             | Responsibility                                     |
| ---------------- | -------------------------------------------------- |
| Frontend         | PWA, UI, camera, AR/3D                             |
| CV/ML            | Datasets, detector, color reading                  |
| AI/Backend       | Supabase, Edge Functions, AI Lab Guide             |
| Content/Pedagogy | Lessons, translations, assessment, pilot           |
| Design/Docs      | UI/UX, illustrations, documentation, poster, pitch |

## Contributing, credits and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit conventions and the PR checklist. Third-party libraries, datasets, models and assets, and our **AI-use disclosure**, are in [CREDITS.md](CREDITS.md). Licensed under [MIT](LICENSE); third-party components keep their own licenses.
