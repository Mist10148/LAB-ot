# System Architecture

This document explains how Sinag Lab is built: its main parts, how data moves between them, and how it keeps working on weak devices and poor connections.

> Related: [TECH-STACK](TECH-STACK.md) (why each tool) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-LAB-GUIDE](AI-LAB-GUIDE.md) · [DATA-MODEL](DATA-MODEL.md) · [LESSON-SPEC](LESSON-SPEC.md)

---

## 1. Architecture at a glance

Sinag Lab is a **client-heavy PWA**. Most of the intelligence runs **on the phone**: object detection, color reading, rule checks, predictions, and the AR scene. The cloud is used for three things only:

1. **Storing and syncing** classes, groups, and assessment events (Supabase Postgres).
2. **Proxying AI Lab Guide calls**, which keeps API keys secret (Supabase Edge Function).
3. **Hosting** the static app (Vercel or Netlify, over HTTPS).

```mermaid
flowchart TB
    subgraph Phone["Student phone (PWA in Chrome / TWA)"]
        UI[React UI<br/>lesson flow, step cards, i18n]
        CAM[Camera module<br/>getUserMedia]
        DET[Detector worker<br/>YOLO + ONNX Runtime Web]
        COL[Color reader<br/>white-card correction, Lab, delta E]
        RULE[Rule engine<br/>step checks, predictions, safety]
        AR[AR / 3D scene<br/>React Three Fiber + WebXR / marker]
        TEACH[AI Lab Guide client<br/>chat + voice, offline hints]
        STORE[(IndexedDB via Dexie<br/>lessons, progress, outbox)]
        SW[Service worker<br/>Workbox cache]
    end

    subgraph Cloud["Cloud"]
        HOST[Static hosting<br/>Vercel / Netlify]
        EF[Edge Function: ai-teacher<br/>LLM adapter]
        DB[(Supabase Postgres<br/>RLS)]
        AUTH[Supabase Auth]
        LLM[[LLM provider<br/>Gemini Flash default / Claude]]
    end

    subgraph Teacher["Teacher device"]
        DASH[Dashboard<br/>Recharts]
    end

    CAM --> DET --> RULE
    CAM --> COL --> RULE
    RULE --> UI
    RULE --> AR
    UI --> TEACH
    TEACH -->|question / Check + context| EF --> LLM
    UI --> STORE
    STORE -->|sync outbox when online| DB
    SW --- HOST
    DASH --> DB
    DASH --> AUTH
    UI --> AUTH
```

---

## 2. Main modules

| Module | Responsibility | Runs where | Key tech |
|--------|----------------|-----------|----------|
| **App shell** | Routing (lazy routes with one retry on a stale chunk), responsive layout, light/dark theme, language switch, online/offline indicator, route error page | Browser main thread | React, React Router, Vite, Tailwind, i18next |
| **Experiment Finder** | Builds the materials inventory from detections and the checklist, then scores the catalog into Ready / Almost / Virtual tiers | Main thread | Pure TypeScript scoring over `materials.json` + `catalog.json` |
| **Lesson engine** | Loads lesson JSON, manages stages and steps, holds the current state | Main thread | TypeScript state machine (Zustand store) |
| **Camera module** | Opens the rear camera, provides frames, handles permissions | Main thread | `getUserMedia`, `<video>`, `<canvas>` |
| **Detector** | Object detection on frames, multi-frame confirmation | **Web Worker** | ONNX Runtime Web (WebGPU → WASM) |
| **Color reader** | Reads the white reference and each cup region of the colour guide, corrects colours, maps them to a pH range with an uncertainty flag | Main thread | Canvas pixel math, CIEDE2000 (no OpenCV) |
| **Rule engine** | Evaluates step rules (presence, count, color range, order, safety), predictions, results | Main thread | Pure TypeScript functions (unit-tested) |
| **AR / 3D scene** | AR labels, virtual bench (lazy-loaded), WebXR placement, 3D fallback | Main thread (WebGL) | three.js, React Three Fiber, @react-three/xr |
| **AI Lab Guide client** | Chat UI, push-to-talk, text-to-speech, context builder, offline hints | Main thread | Web Speech API, fetch (SSE streaming) |
| **Assessment logger** | Records process events, computes local scores, stars | Main thread | Dexie outbox |
| **Sync service** | Pushes queued sessions and events to Supabase with backoff and a dead-letter store; refreshes the class's assignments and goal | Main thread | supabase-js, `online` / focus events, interval |
| **Edge Function `ai-teacher`** | Authenticates request, applies rate limit and privacy filter, calls the configured LLM, streams the reply | Supabase (Deno) | Provider adapters (Gemini / Anthropic) |
| **Teacher dashboard** | Sign-in, classes and join codes, assignments, class goals, live status, scores, exports (demo data when no backend is configured) | Browser | React, Recharts, Supabase Auth + Realtime |
| **Challenge Mode** | Points, levels, skill medals, science days, mission path, bug hunts, roles, class lantern; computed from local events | Main thread | Pure TypeScript (`features/challenge`) |
| **Lesson builder** | Duplicate, edit, import and export lessons; validates against the precompiled schema; stores custom lessons in Dexie | Main thread | Ajv standalone validator, Dexie |
| **Print** | Kit guide and the A4 colour reference mat (SVG generated from the lesson's colour guide) | Main thread | Print CSS, SVG |

---

## 3. Core data flow: "Check my step"

This is the most important path in the app.

```mermaid
sequenceDiagram
    participant S as Student
    participant UI as Lesson UI
    participant D as Detector (worker)
    participant C as Color reader
    participant R as Rule engine
    participant L as Assessment logger
    participant T as AI Lab Guide (optional)

    Note over D: Runs continuously at low rate,<br/>keeps a rolling window of detections
    S->>UI: Tap "Check my step"
    UI->>D: Get confirmed detections (last N frames)
    UI->>C: Read color in target region (if step needs it)
    D-->>R: objects[] with confidence
    C-->>R: corrected color + pH range
    R->>R: Evaluate step rules
    R-->>UI: Correct / Not yet (failed rules) / Unsafe
    UI->>L: Log check_attempt event
    alt Not yet, and uncertain or student asks
        UI->>T: frame + step + objects + failed rules
        T-->>UI: Guiding question / hint
        UI->>L: Log hint_used event
    end
```

**Decision priority:** safety rules → deterministic rule checks → vision-AI second opinion (advisory only). The AI never overrides a failed safety rule.

---

## 4. Detection pipeline

1. **Capture.** Frames are taken from the `<video>` element every *N* frames (`VITE_DETECTOR_FRAME_STRIDE`, default 3) or when "Scan" is tapped.
2. **Pre-process.** Letterbox resize to 320×320, normalize, and convert to a tensor (in the worker using `OffscreenCanvas` where available).
3. **Infer.** ONNX Runtime Web session with execution providers `['webgpu', 'wasm']`.
4. **Post-process.** Confidence threshold, then non-maximum suppression (built into the model at export time, or done in JS).
5. **Confirm.** A class counts as *present* only if it is detected in **at least 3 of the last 5** processed frames (multi-frame confirmation). This reduces flicker and false positives.
6. **Map.** Detector classes map to lesson **roles** (e.g. `cup` → role `container`, shown as "Cup → beaker").

Details: [COMPUTER-VISION](COMPUTER-VISION.md).

---

## 5. AI Lab Guide flow

> Code identifiers keep the older name "AI Teacher" (`supabase/functions/ai-teacher`, `AiTeacherPanel`, the lesson field `aiTeacher`). The product name is **AI Lab Guide**.

- The client builds a **context payload**: a downscaled frame (≤ 768 px, cropped to the work area), lesson ID and step, confirmed detections, failed rules, prediction status, language, hint level, and recent chat turns.
- It calls the `ai-teacher` Edge Function with the user's Supabase JWT.
- The Edge Function:
  1. Verifies the JWT and the group's class membership.
  2. Applies a rate limit (`LLM_RATE_LIMIT_PER_GROUP_PER_MIN`).
  3. Selects the adapter from `LLM_PROVIDER` and the model from `LLM_MODEL`.
  4. Builds the system prompt (hint ladder, language, safety rules, **no answer keys**).
  5. Streams the reply back (Server-Sent Events).
- Offline or on error, the client shows **prepared hints** from the lesson file instead.

Details: [AI-LAB-GUIDE](AI-LAB-GUIDE.md).

---

## 6. AR and 3D strategy (fallback chain)

| Level | Technique | When used |
|-------|-----------|-----------|
| 1 | **WebXR `immersive-ar` + hit-test** (place on desk) | Android Chrome on ARCore-supported devices |
| 2 | **Marker-anchored AR** with a printed ArUco marker mat (js-aruco2) over the camera feed | No WebXR (iOS, older Android) but camera available |
| 3 | **Plain 3D view** (React Three Fiber canvas, orbit controls) | No camera, laptops, or as a last resort |

AR **labels** in Improvised mode (and for standard equipment) do not need WebXR. They are 2D overlays drawn at the detection bounding boxes over the video.

The app detects capabilities at startup (`navigator.xr?.isSessionSupported('immersive-ar')`) and picks the highest level available.

---

## 7. Offline strategy

| Asset / feature | Strategy |
|-----------------|----------|
| App shell (HTML, JS, CSS, fonts, icons) | Precached by Workbox (vite-plugin-pwa) |
| Lesson JSON | Bundled into the app build, so it is precached with the shell |
| ONNX model and runtime (`/models`, `/ort`) | Runtime cache-first (`sinag-models`), not precached, so the first install stays small |
| 3D bench and WebXR code | Separate lazy chunk, loaded only when a step shows the bench |
| Progress, assessment events | Written to IndexedDB first (Dexie), then synced |
| Sync | Outbox table; each row has a client UUID; sessions before events; upsert on UUID (idempotent); flush on `online`, app focus and every 30 s; exponential backoff, then a dead-letter store with manual retry |
| Classroom data | Assignments and the class goal are cached in localStorage and refreshed when online |
| Custom lessons | Dexie `lessons` store, registered before the first render |
| AI Lab Guide | Online only; offline → prepared hints from the lesson |
| Voice input | Online only on Android; offline → typed input |
| Text-to-speech | Uses device voices offline if installed; pre-generated clips for fixed text |

---

## 8. Security and privacy architecture

- **Secrets.** LLM API keys exist only as Supabase Edge Function secrets. The browser receives only the public Supabase URL and anon key.
- **Auth.** Teachers sign in with email and password (magic link is not built yet). Groups join with a class code and receive an anonymous session tied to the class.
- **Authorization.** Postgres Row Level Security on every table. Roles (`teacher`, `group`) are added to the JWT with a custom access token hook. Policies read the claim from the JWT instead of querying role tables.
- **AI privacy filter.** Frames are cropped to the work area and downscaled before upload. The prompt contains no names. The Edge Function does not store images. See [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md).
- **Transport.** HTTPS only; this is required for the camera and WebXR.
- **Headers.** `vercel.json` / `netlify.toml` set a Content-Security-Policy (`script-src 'self' 'wasm-unsafe-eval'`, `worker-src blob:`, `connect-src` limited to the app and Supabase), `Permissions-Policy` (camera and microphone for this origin only), `X-Content-Type-Options` and `Referrer-Policy`. Because `eval` is not allowed, the lesson schema is precompiled into a standalone validator.
- **Checks.** CI scans the production build for server secrets; pgTAP tests cover the RLS rules ([TESTING §1](TESTING-AND-EVALUATION.md#1-test-levels)).

---

## 9. Repository layout

```
sinag-lab/
├─ apps/
│  └─ web/                     # React + Vite PWA (student + teacher)
│     ├─ public/
│     │  ├─ models/            # ONNX detector + labels (versioned)
│     │  └─ ort/               # onnxruntime-web binary (copied by scripts/sync-assets.mjs)
│     ├─ e2e/                  # Playwright journeys (phone / tablet / desktop)
│     └─ src/
│        ├─ app/               # router, responsive layout, error page, lazy-load retry
│        ├─ components/        # UI kit (button, card, sheet, segmented, …)
│        ├─ content/           # lesson registry, types, generated lesson validator
│        ├─ features/
│        │  ├─ ai/             # AI Lab Guide client, second opinion
│        │  ├─ assessment/     # event logger, scoring
│        │  ├─ builder/        # lesson builder (custom lessons)
│        │  ├─ camera/         # camera hook + view
│        │  ├─ challenge/      # Challenge Mode: progress, missions, bug hunts, roles
│        │  ├─ classroom/      # teacher classes, assignments, goals, live dashboard
│        │  ├─ color/          # colour reader
│        │  ├─ dashboard/      # teacher views and demo data
│        │  ├─ detection/      # worker + post-processing
│        │  ├─ finder/         # Experiment Finder
│        │  ├─ lesson/         # player state, step components
│        │  ├─ print/          # reference mat generator
│        │  ├─ rules/          # rule engine
│        │  └─ virtual/        # 3D / WebXR bench
│        ├─ i18n/locales/      # en, fil, hil
│        ├─ lib/               # supabase client, auth, dexie db, sync, settings, flags
│        └─ pages/             # one file per route
├─ supabase/
│  ├─ migrations/              # SQL schema, RLS, security fixes, realtime
│  ├─ tests/                   # pgTAP RLS tests
│  └─ functions/ai-teacher/    # Edge Function, provider adapters, second opinion, eval set
├─ lessons/                    # lesson JSON, catalog, materials, missions, schema
├─ scripts/                    # content validator, schema → validator, asset sync, print export, secret scan
├─ ml/                         # training notebooks, export scripts
└─ docs/                       # this documentation (+ docs/print/ for printable files)
```

### 9.1 Responsive shell

| Width | Navigation | Content |
|-------|-----------|---------|
| < 768 px (phone) | Top bar plus a bottom tab bar (Home, Missions, Finder, Lessons, More) | One column; sheets slide up from the bottom |
| 768–1279 px (tablet) | Icon side rail | Two columns where it helps (lesson start, player) |
| ≥ 1280 px (desktop) | Side rail with labels | `max-w-6xl`; player shows camera/bench and the step side by side |

Safe-area insets are respected, the theme follows the system or the Settings choice, and motion follows the device's reduce-motion setting.

---

## 10. Key architectural decisions

| # | Decision | Reason | Trade-off |
|---|----------|--------|-----------|
| AD-1 | PWA instead of a native app | One codebase for phones and laptops; easy updates; installable; APK via TWA | Less native AR power; WebXR only on Android |
| AD-2 | On-device detection | Works offline, fast feedback, no frames uploaded for routine checks, no per-frame cost | Model must be small; accuracy is limited on low-end devices |
| AD-3 | Checkpoint verification, not continuous video analysis | Reliable, cheap, explainable; matches the lesson's step structure | Cannot catch every action between checks |
| AD-4 | Rules first, AI second | Deterministic, testable, safe; AI only advises | Rules must be authored per step |
| AD-5 | Provider-agnostic LLM adapter | Avoid lock-in; use free tiers; switch on outage | Must test both providers' prompt behavior |
| AD-6 | Group accounts, not individual student accounts | Privacy and simplicity; one phone per group | Individual-level analytics not available |
| AD-7 | Color ranges, not exact pH | Natural indicators and phone cameras cannot give exact pH | Less precise, but honest |
| AD-8 | Challenge Mode computed from local events, never synced | Works offline, adds no data to the server, and cannot affect teacher scores | Progress is per device; a group that switches phones starts its medals again |
| AD-9 | Precompiled lesson validator | The CSP forbids `eval`, which Ajv needs at runtime | The generated file must be rebuilt when the schema changes (CI checks it) |
