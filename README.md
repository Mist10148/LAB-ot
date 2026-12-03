# Sinag Lab

**An AI lab partner for Philippine science classrooms: real experiments, any school.**

Sinag Lab is a mobile-first Progressive Web App. Students point one phone camera at their experiment, and the app **recognizes the materials**, **checks their real hands-on work step by step**, **warns about safety and predicts results before they proceed**, and lets them **talk to an AI Lab Guide** in English, Filipino, or Hiligaynon. Teachers get a **process-based assessment** of how every group worked.

It works with a full lab kit, improvised household materials, a drawing on paper, or nothing at all.

> *Sinag* is Filipino for "ray of light".
> Built for **Code 99: CSS Hackathon 2027**, EdTech track (with AI & Automation components).

![Status](https://img.shields.io/badge/status-in%20development-orange) ![License](https://img.shields.io/badge/license-MIT-blue) ![Platform](https://img.shields.io/badge/platform-PWA%20%7C%20Android-green)

---

## The problem

- A 2012 report cited in the Philippine Senate found that only **1,923 of 38,521** public elementary schools and **2,809 of 7,490** public high schools had a science laboratory.
- Philippine students scored **356** in PISA 2022 science (OECD average: 485) and ranked last of 58 countries in TIMSS 2019 Grade 4 science.
- Without labs, practical lessons become lectures or worksheets. One teacher cannot watch 8–10 groups, so unsafe setups and misconceptions go unnoticed, and grading checks only the final answer.
- Typical digital tools assume either **no equipment** (virtual labs) or a **complete lab** (AR apps). Few support local languages, offline use, or low-end phones.

Sources and details: [docs/PRD.md §3](docs/PRD.md#3-problem) · [docs/REFERENCES.md](docs/REFERENCES.md)

## The solution

### One lesson, four modes

| Mode | For schools with… | What happens |
|------|-------------------|--------------|
| 🧪 **Full Kit** | Standard lab equipment | The camera recognizes beakers, test tubes, and droppers, and checks the setup |
| 🥤 **Improvised** | Little equipment | The camera recognizes household substitutes: cups as beakers, spoons, calamansi |
| ✏️ **Paper** *(planned)* | Pen and paper | A drawn circuit becomes a working AR simulation over the paper |
| 📱 **Virtual** | Nothing | The whole experiment is placed on the desk in AR (or a 3D view) |

**Fill the gap:** missing a material? Add a virtual one next to your real setup, and the experiment continues instead of being skipped.

### Key features

- **Experiment Finder.** Scan the table (or tick items by hand) and Sinag Lab suggests experiments the group can do *with what it has*, from a catalog of **26 safe household experiments**: ready now, almost (with cheap substitutes), or virtual only. It counts what you need (5 cups, not 1), explains every suggestion, names the **one item that would unlock the most experiments**, and can optionally ask the AI which to try first (only from the Finder's own list).
- **Material recognition with AR labels**, using on-device YOLO through ONNX Runtime Web. It works offline, and students learn equipment names as they go.
- **Step-by-step verification** of real work with "Check my step". Rule checks cover presence, count, color, order, and safety.
- **Color reading with a white reference card** for the pH experiment. Results are reported as honest pH *ranges*.
- **Predict before it happens:** students commit to a prediction, and safety warnings appear before risky steps.
- **AI Lab Guide (voice and chat)** that sees the actual setup, asks guiding questions instead of giving answers, and replies in EN, FIL, or HIL in a short, **structured format** (a guiding question, a "Try this:" hint, or a bolded idea with bullets and a "Check:" question), rendered safely and read aloud cleanly. It falls back to prepared hints when offline.
- **Process-based assessment** covering safety, procedure, predictions, observation, self-correction, and explanation, mapped to DepEd competencies.
- **Teacher tools:** sign in, create a class with a join code, assign lessons (allowed modes, AI language, hint level, voice), set a class goal, and watch a live dashboard with common mistakes and exportable scores.
- **Challenge Mode** (gamification built on self-determination theory): Sinag points (each good action counts once) and sunrise levels, six skill medals (Bronze/Silver/Gold), a branching **mission path** with short local stories, **bug hunts** where groups fix a broken setup, **weekly quests the group chooses**, two **mini-games** (*Safe or Not?* and *Colour Detective*), a **Lab Almanac** of collected materials in three languages, rotating group roles and one shared **class lantern** goal. It rewards good process, never speed; no leaderboards, no timers, and nothing is ever taken away.
- **Lesson builder:** teachers copy a lesson, adapt its words and AI settings in EN/FIL/HIL, and export it as JSON.
- **Printables:** a low-cost kit guide and an A4 colour reference mat generated from the lesson.
- **Works on phone, tablet and desktop**, with a warm "sunrise" light theme and an indigo-night dark theme.
- **Six guided lessons:** red-cabbage pH indicator, baking soda balloon, dissolving sugar (fair test), separating mixtures, properties of magnets, and refraction.
- **Built for Philippine classrooms:** one phone per group, offline-first, low-end Android, three languages, and a low-cost kit guide.

### First module: red-cabbage pH indicator

A safe, cheap chemistry experiment that uses calamansi, vinegar, water, baking soda, and soap. The color changes are vivid and easy for the camera to verify. → [docs/modules/red-cabbage-ph.md](docs/modules/red-cabbage-ph.md)

Next (stretch): **simple electric circuits**, including Paper Mode. → [docs/modules/simple-circuits.md](docs/modules/simple-circuits.md)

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

## Getting started

The app is **local-first**. It runs fully on the device with the bundled lessons and the detector model, with no backend and no API keys. Supabase and the AI provider are optional. They add sync, a multi-device dashboard, and live AI Lab Guide answers.

### Prerequisites

- Node.js 20 LTS or newer (22+ recommended), and npm
- Chrome or Edge (desktop or Android) for the camera, WebGPU, and WebXR
- *Optional:* a Supabase project plus a Gemini or Anthropic API key for the AI Lab Guide
- *Optional:* Python 3.11+ to re-export or train the detector (`ml/`)

### Run locally

```bash
git clone https://github.com/Mist10148/sinag-lab.git
cd sinag-lab
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server (copies onnxruntime-web binaries to `public/ort/` first) |
| `npm test` | Unit, component and accessibility tests (Vitest) |
| `npm run test:e2e` | 33 Playwright journeys at phone, tablet and desktop size under the production CSP, incl. a fake-camera scan (after `npm run build`; locally add `PW_CHANNEL=msedge` or `chrome` to use an installed browser) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run lessons:validate` | Validate lessons, catalog, materials, challenges and missions |
| `npm run lessons:validator` | Rebuild the runtime lesson validator after a schema change |
| `npm run build` / `npm run preview` | Production PWA build / local preview |
| `npm run check:secrets` | Scan the build for API keys and service-role tokens |
| `npm run package` | Zip the build for submission: `release/SinagLab.zip` (set `TEAM_NAME` to rename) |

The camera and WebXR need **HTTPS** or `localhost`. To test on a phone, deploy a preview (Vercel/Netlify) or use an HTTPS tunnel.

### Try it without materials

1. **Find** → open "Add items the camera can't see" → tick *Clear cup or glass*, *Red cabbage (extract)*, *Vinegar*, *Baking soda*, and *Clean water*. The red-cabbage lesson appears under **Ready now**, and **Get one more thing** shows which item unlocks more.
2. Start it in **Virtual** mode, pick a liquid, and tap a 3D cup to "pour".
3. **Teacher** → **Load demo data** to see the dashboard with eight sample groups.
4. **Missions** → follow the path; after the lesson, the bug hunt "Lina's messy table" unlocks. **Badges** shows medals, the colour journal and science days.
5. **Games** → play *Safe or Not?* or *Colour Detective*; **Missions** → choose this week's quests; **Almanac** shows the materials you have found.
6. **Settings** → **Lesson builder** to copy and adapt a lesson.

### Connect the backend (optional)

```bash
cp .env.example apps/web/.env.local        # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
supabase link --project-ref <project-ref>
supabase db push                           # migrations in supabase/migrations
supabase secrets set LLM_PROVIDER=gemini LLM_MODEL=gemini-3.8-flash GEMINI_API_KEY=<key>
supabase functions deploy ai-teacher
supabase functions deploy score-session    # server-side score recompute
```

For the complete steps, including the auth hook and anonymous sign-ins, see [supabase/README.md](supabase/README.md).

### Switch the AI provider

```bash
supabase secrets set LLM_PROVIDER=anthropic LLM_MODEL=claude-haiku-5-5   LLM_MODEL_ESCALATION=claude-sonnet-5-5 ANTHROPIC_API_KEY=<key>
```

No code changes are needed. See [docs/AI-LAB-GUIDE.md](docs/AI-LAB-GUIDE.md).

### Detector model

The app ships `sinag-detector-v0-coco-320.onnx`: YOLO11n pretrained on COCO, which already recognizes cups, bottles, bowls, spoons, fruit, and more. To re-export it or train the custom v1 model, see [ml/README.md](ml/README.md).

### Build and install on Android

```bash
npm run build                      # web build -> apps/web/dist
npx @bubblewrap/cli init --manifest=https://<your-domain>/manifest.webmanifest
npx @bubblewrap/cli build          # -> app-release-signed.apk
```

Releases (APK, web build, and model) are published on the GitHub **Releases** page.

## Documentation

| Document | Description |
|----------|-------------|
| [Product Requirements (PRD)](docs/PRD.md) | Problem, users, modes, requirements, scope, metrics, risks |
| [Phase Tasks](docs/PHASE-TASKS.md) | Build plan by phase, with tasks, owners, and exit criteria |
| [Architecture](docs/ARCHITECTURE.md) | System design, data flow, offline and AR strategies |
| [Tech Stack](docs/TECH-STACK.md) | Technology choices, alternatives, and risks |
| [AI Lab Guide](docs/AI-LAB-GUIDE.md) | Adapter, context, prompt, hint ladder, guardrails |
| [Computer Vision](docs/COMPUTER-VISION.md) | Classes, datasets, training, color reading, Paper Mode |
| [Experiment Finder](docs/EXPERIMENT-FINDER.md) | Suggests experiments from available materials |
| [Experiment Catalog](docs/EXPERIMENT-CATALOG.md) | 26 safe, low-cost experiments (6 with guided lessons) |
| [Lesson Specification](docs/LESSON-SPEC.md) | Lesson JSON format: materials, steps, rules |
| [Data Model](docs/DATA-MODEL.md) | Database tables, RLS, offline sync |
| [Assessment](docs/ASSESSMENT.md) | Process-based rubric, events, stars |
| [Privacy and Safety](docs/PRIVACY-AND-SAFETY.md) | Data privacy, AI safety, lab safety, policy alignment |
| [Testing and Evaluation](docs/TESTING-AND-EVALUATION.md) | Tests, accuracy targets, pilot study design |
| [Module: Red Cabbage pH](docs/modules/red-cabbage-ph.md) | First experiment module |
| [Module: Simple Circuits](docs/modules/simple-circuits.md) | Second (stretch) module with Paper Mode |
| [Demo Script](docs/DEMO-SCRIPT.md) | Demo Day pitch flow and fallbacks |
| [Hackathon Submission](docs/HACKATHON-SUBMISSION.md) | Deliverables checklist |
| [Glossary](docs/GLOSSARY.md) | Terms in EN, FIL, and HIL |
| [Bug-Fix Log](docs/BUGFIX-LOG.md) | Every bug found in the December 2026 audit and how it was fixed |
| [References](docs/REFERENCES.md) | Sources |

Start at the [documentation index](docs/README.md) for the recommended reading order.

## Project status

| Phase | Status |
|-------|--------|
| Documentation and planning | ✅ Done |
| P0–P1 Setup and app shell (PWA, responsive shell, themes, i18n, offline store, CI) | ✅ Done · hosting account pending |
| P2 Computer vision (in-browser YOLO, AR labels; COCO bootstrap model) | ✅ Done · custom-trained and quantized model pending |
| P3 Lesson engine, **6 lessons**, **Experiment Finder** (26 experiments) | ✅ Done · color calibration with real extract pending |
| P4 AI Lab Guide (Edge Function, chat, voice, hint ladder, offline hints, second opinion, eval set) | ✅ Done · needs an API key to go live |
| P5 Virtual Mode and fill the gap (R3F, WebXR) | ✅ Done · marker mat anchoring pending |
| P6 Assessment, sync, server score recompute, teacher sign-in, classes, assignments, live dashboard | ✅ Done · needs a Supabase project |
| P7 Stretch: Challenge Mode (quests, mini-games, almanac), lesson builder, kit guide | ✅ Done · Paper Mode deferred |
| P8 Quality: code audit (~80 fixes, see [BUGFIX-LOG](docs/BUGFIX-LOG.md)), accessibility, e2e under CSP incl. fake camera, security checks | 🟨 Partly done · device and field evaluations pending |
| P9 APK, release, submission | ⬜ Planned |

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
│     ├─ features/challenge/ # Challenge Mode: points, medals, missions, bug hunts
│     ├─ features/classroom/ # classes, assignments, goals, live dashboard
│     ├─ features/builder/   # lesson builder
│     ├─ features/print/     # reference mat generator
│     ├─ features/dashboard/ # teacher aggregates, CSV, demo data
│     └─ pages/              # routes
├─ lessons/                  # materials, catalog, missions, mini-games, almanac, 6 lessons + schema
├─ supabase/                 # migrations, RLS tests, ai-teacher + score-session Edge Functions, shared scoring
├─ ml/                       # detector export/training scripts
├─ scripts/                  # validation, asset sync, print export, secret scan
└─ docs/                     # documentation (+ docs/print/)
```

## Safety first

Sinag Lab lessons use **household-safe materials only**. Bleach, drain cleaners, mains electricity, and anything labelled corrosive or poison are never allowed. Hot water is handled by the teacher. The app shows safety warnings before risky steps and blocks unsafe setups. See [docs/PRIVACY-AND-SAFETY.md](docs/PRIVACY-AND-SAFETY.md).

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
