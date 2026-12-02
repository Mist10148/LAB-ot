# Sinag Lab

**An AI lab partner for Philippine science classrooms: real experiments, any school.**

Sinag Lab is a mobile-first Progressive Web App. Students point one phone camera at their experiment, and the app **recognizes the materials**, **checks their real hands-on work step by step**, **warns about safety and predicts results before they proceed**, and lets them **talk to an AI Teacher** in English, Filipino, or Hiligaynon. Teachers get a **process-based assessment** of how every group worked.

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
| ✏️ **Paper** | Pen and paper | A drawn circuit becomes a working AR simulation over the paper |
| 📱 **Virtual** | Nothing | The whole experiment is placed on the desk in AR (or a 3D view) |

**Fill the gap:** missing a material? Add a virtual one next to your real setup, and the experiment continues instead of being skipped.

### Key features

- **Experiment Finder.** Scan the table and Sinag Lab suggests experiments the group can do *with what it has*: ready now, almost (with cheap substitutes), or virtual only.
- **Material recognition with AR labels**, using on-device YOLO through ONNX Runtime Web. It works offline, and students learn equipment names as they go.
- **Step-by-step verification** of real work with "Check my step". Rule checks cover presence, count, color, order, and safety.
- **Color reading with a white reference card** for the pH experiment. Results are reported as honest pH *ranges*.
- **Predict before it happens:** students commit to a prediction, and safety warnings appear before risky steps.
- **AI Teacher (voice and chat)** that sees the actual setup, asks guiding questions instead of giving answers, and replies in EN, FIL, or HIL. It falls back to prepared hints when offline.
- **Process-based assessment** covering safety, procedure, predictions, observation, self-correction, and explanation, mapped to DepEd competencies.
- **Teacher dashboard** with live group status, common mistakes, and exportable scores.
- **Challenge Mode** (light gamification): stars for good process, never speed, plus class-wide goals instead of leaderboards.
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
    UI -->|Ask / Check| AI[AI Teacher<br/>Edge Function → LLM]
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
| UI | Tailwind CSS · shadcn/ui · Framer Motion · Recharts · i18next |
| 3D / AR | three.js · React Three Fiber · WebXR (@react-three/xr) · js-aruco2 marker mat |
| Vision | YOLO11n (Ultralytics) → ONNX → ONNX Runtime Web (WebGPU/WASM) · canvas color math (CIELAB, ΔE) |
| AI Teacher | Provider-agnostic adapter: Gemini Flash (default) / Claude · Web Speech API |
| Backend | Supabase (Postgres + RLS, Auth, Realtime, Edge Functions) · Dexie (offline outbox) |
| Hosting | Vercel or Netlify (HTTPS) |

Why these choices: [docs/TECH-STACK.md](docs/TECH-STACK.md)

## Getting started

> The application code is being built following [docs/PHASE-TASKS.md](docs/PHASE-TASKS.md). The commands below describe the planned setup.

### Prerequisites

- Node.js 20 LTS or newer, and npm
- A Supabase project (the free tier is fine) and the [Supabase CLI](https://supabase.com/docs/guides/cli)
- An API key for the AI provider: Gemini (default) or Anthropic
- An Android phone with Chrome for camera and AR testing (ARCore-supported for WebXR)

### Run locally

```bash
git clone https://github.com/Mist10148/sinag-lab.git
cd sinag-lab
npm install

# Frontend env (public values only)
cp .env.example apps/web/.env.local
# edit VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

# Database
supabase link --project-ref <your-project-ref>
supabase db push

# AI Teacher secrets (server-side only)
supabase secrets set LLM_PROVIDER=gemini LLM_MODEL=<latest-gemini-flash-model-id> GEMINI_API_KEY=<key>
supabase functions deploy ai-teacher

# Start the app
npm run dev
```

The camera and WebXR need **HTTPS**. Use `localhost` on your computer. On a phone, use the deployed preview URL or a dev server with HTTPS (`npm run dev -- --host` with the HTTPS plugin).

### Switch the AI provider

```bash
supabase secrets set LLM_PROVIDER=anthropic LLM_MODEL=<claude-model-id> ANTHROPIC_API_KEY=<key>
```

No code changes are needed. See [docs/AI-TEACHER.md](docs/AI-TEACHER.md).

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
| [AI Teacher](docs/AI-TEACHER.md) | Adapter, context, prompt, hint ladder, guardrails |
| [Computer Vision](docs/COMPUTER-VISION.md) | Classes, datasets, training, color reading, Paper Mode |
| [Experiment Finder](docs/EXPERIMENT-FINDER.md) | Suggests experiments from available materials |
| [Experiment Catalog](docs/EXPERIMENT-CATALOG.md) | 16 safe, low-cost experiments |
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
| [References](docs/REFERENCES.md) | Sources |

Start at the [documentation index](docs/README.md) for the recommended reading order.

## Project status

| Phase | Status |
|-------|--------|
| Documentation and planning | ✅ Done |
| P0 Setup and spikes | ⏳ Next |
| P1–P6 MVP (app shell, vision, lesson engine, AI Teacher, Virtual Mode, dashboard) | ⬜ Planned |
| P7 Stretch (circuits + Paper Mode, Challenge Mode, lesson builder) | ⬜ Planned |
| P8–P9 Quality, release, and submission | ⬜ Planned |

## Project structure (planned)

```
sinag-lab/
├─ apps/web/            # React PWA (student + teacher)
├─ supabase/            # migrations (schema + RLS) and Edge Functions (ai-teacher)
├─ ml/                  # training notebooks and export scripts
├─ lessons/             # lesson JSON files + schema
├─ twa/                 # Android (Bubblewrap) wrapper
└─ docs/                # documentation
```

## Safety first

Sinag Lab lessons use **household-safe materials only**. Bleach, drain cleaners, mains electricity, and anything labelled corrosive or poison are never allowed. Hot water is handled by the teacher. The app shows safety warnings before risky steps and blocks unsafe setups. See [docs/PRIVACY-AND-SAFETY.md](docs/PRIVACY-AND-SAFETY.md).

## Privacy

- Groups join with a class code and a group name. **No student names are required.**
- Camera video is processed **on the device** and never stored.
- When a student asks the AI Teacher, only a **cropped, downscaled picture of the work area** is sent. Faces are excluded and nothing is stored.
- The design follows the Data Privacy Act (RA 10173) and DepEd's guidance on AI in basic education.

## Team

| Role | Responsibility |
|------|----------------|
| Frontend | PWA, UI, camera, AR/3D |
| CV/ML | Datasets, detector, color reading |
| AI/Backend | Supabase, Edge Functions, AI Teacher |
| Content/Pedagogy | Lessons, translations, assessment, pilot |
| Design/Docs | UI/UX, illustrations, documentation, poster, pitch |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit conventions, and the PR checklist.

## Credits

The third-party libraries, datasets, models, and assets, along with our **AI-use disclosure**, are listed in [CREDITS.md](CREDITS.md).

## License

[MIT](LICENSE). Third-party components keep their own licenses (see [CREDITS.md](CREDITS.md)).
