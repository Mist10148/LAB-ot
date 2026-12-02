# System Architecture

This document explains how Sinag Lab is built: its main parts, how data moves between them, and how it keeps working on weak devices and poor connections.

> Related: [TECH-STACK](TECH-STACK.md) (why each tool) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-TEACHER](AI-TEACHER.md) · [DATA-MODEL](DATA-MODEL.md) · [LESSON-SPEC](LESSON-SPEC.md)

---

## 1. Architecture at a glance

Sinag Lab is a **client-heavy PWA**. Most of the intelligence runs **on the phone**: object detection, color reading, rule checks, predictions, and the AR scene. The cloud is used for three things only:

1. **Storing and syncing** classes, groups, and assessment events (Supabase Postgres).
2. **Proxying AI Teacher calls**, which keeps API keys secret (Supabase Edge Function).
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
        TEACH[AI Teacher client<br/>chat + voice, offline hints]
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
| **App shell** | Routing, layout, theme, language switch, install prompt, online/offline indicator | Browser main thread | React, Vite, Tailwind, shadcn/ui, i18next |
| **Experiment Finder** | Builds the materials inventory from detections and the checklist, then scores the catalog into Ready / Almost / Virtual tiers | Main thread | Pure TypeScript scoring over `materials.json` + `catalog.json` |
| **Lesson engine** | Loads lesson JSON, manages stages and steps, holds the current state | Main thread | TypeScript state machine (Zustand store) |
| **Camera module** | Opens the rear camera, provides frames, handles permissions | Main thread | `getUserMedia`, `<video>`, `<canvas>` |
| **Detector** | Object detection on frames, multi-frame confirmation | **Web Worker** | ONNX Runtime Web (WebGPU → WASM) |
| **Color reader** | Finds the white card, corrects colors, reads liquid color, maps it to a pH range | Worker or main thread | Canvas pixel math; OpenCV.js lazily loaded only if needed |
| **Rule engine** | Evaluates step rules (presence, count, color range, order, safety), predictions, results | Main thread | Pure TypeScript functions (unit-tested) |
| **AR / 3D scene** | AR labels, virtual materials, Virtual Mode, Paper Mode overlay | Main thread (WebGL) | three.js, React Three Fiber, @react-three/xr, js-aruco2 |
| **AI Teacher client** | Chat UI, push-to-talk, text-to-speech, context builder, offline hints | Main thread | Web Speech API, fetch (SSE streaming) |
| **Assessment logger** | Records process events, computes local scores, stars | Main thread | Dexie outbox |
| **Sync service** | Pushes queued events to Supabase, pulls class/lesson updates | Main thread | supabase-js, `online` event, Background Sync |
| **Edge Function `ai-teacher`** | Authenticates request, applies rate limit and privacy filter, calls the configured LLM, streams the reply | Supabase (Deno) | Provider adapters (Gemini / Anthropic) |
| **Teacher dashboard** | Class management, live status, scores, exports | Browser | React, Recharts, Supabase Realtime |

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
    participant T as AI Teacher (optional)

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

## 5. AI Teacher flow

- The client builds a **context payload**: a downscaled frame (≤ 768 px, cropped to the work area), lesson ID and step, confirmed detections, failed rules, prediction status, language, hint level, and recent chat turns.
- It calls the `ai-teacher` Edge Function with the user's Supabase JWT.
- The Edge Function:
  1. Verifies the JWT and the group's class membership.
  2. Applies a rate limit (`LLM_RATE_LIMIT_PER_GROUP_PER_MIN`).
  3. Selects the adapter from `LLM_PROVIDER` and the model from `LLM_MODEL`.
  4. Builds the system prompt (hint ladder, language, safety rules, **no answer keys**).
  5. Streams the reply back (Server-Sent Events).
- Offline or on error, the client shows **prepared hints** from the lesson file instead.

Details: [AI-TEACHER](AI-TEACHER.md).

---

## 6. AR and 3D strategy (fallback chain)

| Level | Technique | When used |
|-------|-----------|-----------|
| 1 | **WebXR `immersive-ar` + hit-test** (place on desk) | Android Chrome on ARCore-supported devices |
| 2 | **Marker-anchored AR** with a printed ArUco marker mat (js-aruco2) over the camera feed | No WebXR (iOS, older Android) but camera available |
| 3 | **Plain 3D view** (React Three Fiber canvas, orbit controls) | No camera, laptops, or as a last resort |

AR **labels** in Full Kit and Improvised modes do not need WebXR. They are 2D overlays drawn at the detection bounding boxes over the video.

The app detects capabilities at startup (`navigator.xr?.isSessionSupported('immersive-ar')`) and picks the highest level available.

---

## 7. Offline strategy

| Asset / feature | Strategy |
|-----------------|----------|
| App shell (HTML, JS, CSS, fonts, icons) | Precached by Workbox (vite-plugin-pwa) |
| Lesson JSON, images, audio clips | Precached per lesson; runtime cache-first |
| ONNX model, 3D models (GLB) | Cache-first with versioned file names |
| Progress, assessment events | Written to IndexedDB first (Dexie), then synced |
| Sync | Outbox table; each event has a client UUID; upsert on UUID (idempotent); flush on `online` event, app focus, and Background Sync where supported |
| AI Teacher | Online only; offline → prepared hints from the lesson |
| Voice input | Online only on Android; offline → typed input |
| Text-to-speech | Uses device voices offline if installed; pre-generated clips for fixed text |

---

## 8. Security and privacy architecture

- **Secrets.** LLM API keys exist only as Supabase Edge Function secrets. The browser receives only the public Supabase URL and anon key.
- **Auth.** Teachers sign in with email (magic link or password). Groups join with a class code and receive an anonymous session tied to the class.
- **Authorization.** Postgres Row Level Security on every table. Roles (`teacher`, `group`) are added to the JWT with a custom access token hook. Policies read the claim from the JWT instead of querying role tables.
- **AI privacy filter.** Frames are cropped to the work area and downscaled before upload. The prompt contains no names. The Edge Function does not store images. See [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md).
- **Transport.** HTTPS only; this is required for the camera and WebXR.

---

## 9. Proposed repository layout

```
sinag-lab/
├─ apps/
│  └─ web/                     # React + Vite PWA (student + teacher)
│     ├─ public/
│     │  ├─ models/            # ONNX detector (versioned)
│     │  ├─ lessons/           # lesson JSON + media
│     │  └─ .well-known/       # assetlinks.json for TWA
│     └─ src/
│        ├─ app/               # routes, layout, providers
│        ├─ features/
│        │  ├─ lesson/         # lesson engine, step cards
│        │  ├─ camera/         # camera + overlays
│        │  ├─ detection/      # worker + post-processing
│        │  ├─ color/          # color reader
│        │  ├─ rules/          # rule engine
│        │  ├─ ar/             # R3F scenes, WebXR, markers
│        │  ├─ teacher-ai/     # AI Teacher client
│        │  ├─ assessment/     # event logger, scoring
│        │  ├─ dashboard/      # teacher views
│        │  └─ paper/          # Paper Mode (stretch)
│        ├─ lib/               # supabase client, dexie db, i18n
│        └─ locales/           # en, fil, hil
├─ supabase/
│  ├─ migrations/              # SQL schema + RLS
│  └─ functions/ai-teacher/    # Edge Function + provider adapters
├─ ml/                         # training notebooks, data.yaml, export scripts
├─ lessons/                    # source lesson files + JSON schema
├─ twa/                        # Bubblewrap Android wrapper config
└─ docs/                       # this documentation
```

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
