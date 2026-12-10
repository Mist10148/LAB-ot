# System Architecture

This document explains how LAB-ot is built: its main parts, how data moves between them, and how it keeps working on weak devices and poor connections. It describes the code as it is, not the plan; planned parts are marked as such.

> Related: [TECH-STACK](TECH-STACK.md) (why each tool) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-LAB-GUIDE](AI-LAB-GUIDE.md) · [DATA-MODEL](DATA-MODEL.md) · [LESSON-SPEC](LESSON-SPEC.md)

---

## 1. Architecture at a glance

LAB-ot is a **client-heavy, local-first PWA**. Most of the intelligence runs **on the phone**: two object detectors, color reading, rule checks, predictions, scoring, Challenge Mode and the 3D/AR bench. Without a backend the whole app still works with the bundled lessons and models. The cloud adds four things:

1. **Storing and syncing** classes, groups, sessions and assessment events (Supabase Postgres with Row Level Security).
2. **Live updates** for the teacher dashboard (Supabase Realtime on `sessions`).
3. **Two Edge Functions:** `ai-teacher` proxies the AI Lab Guide and keeps API keys secret; `score-session` recomputes scores on the server.
4. **Hosting** the static app over HTTPS (Vercel or Netlify).

### 1.1 System context

```mermaid
flowchart LR
    subgraph Users
        STU["Student group<br/>one shared phone"]
        TEA["Teacher<br/>phone or laptop"]
    end

    subgraph Device["Browser (PWA, Chrome / Edge, TWA on Android)"]
        APP["LAB-ot React app"]
        WK["Detector worker<br/>2 ONNX models"]
        IDB[("IndexedDB (Dexie)<br/>sessions, events, outbox")]
        LS[("localStorage<br/>settings, classroom, finder, quests")]
        SW["Service worker<br/>Workbox caches"]
    end

    subgraph Host["Static hosting"]
        CDN["Vercel / Netlify<br/>HTML, JS, models, ORT wasm<br/>CSP headers"]
    end

    subgraph Supa["Supabase"]
        AUTH["Auth<br/>teacher email + anonymous groups<br/>custom access token hook"]
        DB[("Postgres + RLS<br/>RPCs, score guard")]
        RT["Realtime<br/>sessions changes"]
        AIF["Edge Function<br/>ai-teacher"]
        SCF["Edge Function<br/>score-session"]
    end

    subgraph LLM["LLM providers"]
        GEM["Google Gemini (default)"]
        ANT["Anthropic Claude"]
    end

    STU --> APP
    TEA --> APP
    APP <--> WK
    APP <--> IDB
    APP <--> LS
    SW --- CDN
    APP -->|sign in, JWT| AUTH
    APP -->|outbox upsert, RPCs, reads| DB
    RT -->|postgres_changes| APP
    DB --> RT
    APP -->|chat SSE, pick, second opinion| AIF
    APP -->|recompute scores| SCF
    AIF --> GEM
    AIF --> ANT
    AIF -->|ai_usage rate limit| DB
    SCF --> DB
```

### 1.2 Inside the app

```mermaid
flowchart TB
    subgraph Pages["Pages (app/router.tsx, lazy routes with one retry)"]
        P1["Home · Finder · Lessons · Lesson start · Kit guide"]
        P2["Player · Summary"]
        P3["Missions · Badges · Bug hunt · Games · Kit challenge · Lab Book"]
        P4["Teacher · Join · Builder · Print · Settings"]
    end

    subgraph Features["features/"]
        FIN["finder<br/>inventory, scoring, hazards UI"]
        LES["lesson<br/>player store, step UI"]
        CAMF["camera<br/>getUserMedia, AR labels"]
        DETF["detection<br/>worker, decode, confirm, merge"]
        COLF["color<br/>white patch, Lab, CIEDE2000"]
        RULF["rules<br/>step rules, hazards"]
        VIR["virtual<br/>R3F bench, WebXR"]
        CIR["circuits<br/>MNA solver, board"]
        AIC["ai<br/>panel, context, safety, second opinion"]
        ASM["assessment<br/>events, rubric scoring"]
        CHL["challenge<br/>points, medals, missions, games"]
        CLS["classroom + dashboard<br/>classes, live view, CSV"]
        BLD["builder · print"]
    end

    subgraph Lib["lib/"]
        SUP["supabase · auth"]
        DBL["db (Dexie)"]
        SYN["sync"]
        SET["settings · flags · capabilities · speech · theme"]
    end

    CONT["content/<br/>bundled lessons + generated validator"]

    P1 --> FIN
    P1 --> CAMF
    P2 --> LES
    P3 --> CHL
    P4 --> CLS
    P4 --> BLD
    LES --> RULF
    LES --> CAMF
    LES --> COLF
    LES --> VIR
    LES --> CIR
    LES --> AIC
    LES --> ASM
    CAMF --> DETF
    FIN --> DETF
    FIN --> AIC
    RULF --> DETF
    ASM --> DBL
    CHL --> DBL
    SYN --> DBL
    SYN --> SUP
    CLS --> SUP
    AIC --> SUP
    LES --> CONT
    FIN --> CONT
    BLD --> DBL
```

---

## 2. Main modules

| Module | Responsibility | Runs where | Key tech |
|--------|----------------|-----------|----------|
| **App shell** | Routing (lazy routes with one retry on a stale chunk), responsive layout, light/dark theme, language switch, online/offline badge, capability detection, route error page | Browser main thread | React, React Router, Vite, Tailwind, i18next |
| **Experiment Finder** | Builds the materials inventory from confirmed detections and the manual checklist, scores the catalog into Ready / Almost / Virtual tiers, lists nearby dangerous pairs, and can ask the AI to pick one of its own suggestions | Main thread | Pure TypeScript over `materials.json`, `catalog.json`, `hazards.json` |
| **Lesson engine** | Loads lesson JSON (bundled or custom), manages stages and steps, holds the player state | Main thread | Zustand store |
| **Camera module** | Opens the rear camera, provides frames, draws AR labels over the video | Main thread | `getUserMedia`, `<video>`, `<canvas>` |
| **Detector** | Runs the household model on every processed frame and the lab-equipment model on every third, merges and confirms detections | **Web Worker** | ONNX Runtime Web (WebGPU, else WASM) |
| **Color reader** | Reads the white reference and each cup region of the colour guide, corrects colours, maps them to a pH range with an uncertainty flag | Main thread | Canvas pixel math, CIELAB, CIEDE2000 (no OpenCV) |
| **Rule engine** | Evaluates step rules (presence, count, absence, colour, order, acknowledgement, self-report); unsafe rules first | Main thread | Pure TypeScript functions |
| **Virtual bench** | 3D bench for Virtual mode only (P5-13), WebXR placement where supported (lazy-loaded) | Main thread (WebGL) | three.js, React Three Fiber, drei, @react-three/xr |
| **Circuit board** | Tap-to-build circuits; a DC solver lights bulbs and flags short circuits (lazy-loaded) | Main thread | Modified nodal analysis in TypeScript |
| **AI Lab Guide client** | Chat UI, push-to-talk, text-to-speech, context builder (crop, face blur, downscale), safe Markdown, offline hints | Main thread | Web Speech API, fetch with SSE streaming |
| **Assessment logger** | Records process events, computes local scores and stars | Main thread | Dexie (event + outbox row in one transaction) |
| **Sync service** | Pushes queued sessions and events, then asks the server to rescore completed sessions | Main thread | supabase-js, `online` / focus events, 30 s interval |
| **Classroom (group side)** | Joins a class, caches assignments and the class goal | Main thread | RPC `join_class`, localStorage |
| **Teacher dashboard** | Sign-in, classes and join codes, assignments, class goals, live status, scores, CSV export. One state at a time (`teacherView()`, P8-223): without a backend, this phone's sessions with demo data; signed out, sign-in first and "On this phone" below it; a learner, a pointer to Settings; a teacher, the class tools, then that class only. Demo-path runs never show | Browser | React, Recharts, Supabase Auth + Realtime |
| **Challenge Mode** | Points, levels, medals, mission path, bug hunts, quests, Limited Kit Challenge, mini-games, almanac, roles, class lantern; computed from local events | Main thread | Pure TypeScript (`features/challenge`), behind `VITE_FEATURE_CHALLENGE_MODE` |
| **Lab Book** | What the group has found, in three tabs: materials (the Almanac's cards), lessons (done, started or not yet, with what each teaches: `learned` in each lesson file) and tools (the bench items: `lessons/labbook.json`). Worked out from the sessions and events already on the phone (`features/labbook/unlock.ts`); a note says what is new (`LabBookUnlocks`). `/almanac` redirects to `/labbook` | Main thread (lazy route) | Pure TypeScript, Challenge Mode flag |
| **Sandbox mode** | Free play with no lesson and no steps (Virtual, Real lab, Mixed): one reaction table built from the lessons' `virtual` blocks, the hazard gate (`checkCombos`), material cards from existing data, the shared bench and inventory scan, an on-device experiment matcher and the AI Lab Guide's prompt ([plan](plans/sandbox-mode.md)) | Main thread (lazy route) | Pure TypeScript (`features/sandbox`), `VITE_FEATURE_SANDBOX` (on by default since P8-114) |
| **Lesson builder** | Duplicate, edit (text, materials, AI options), import and export lessons; validates against the precompiled schema plus material and never-mix rules; stores custom lessons in Dexie | Main thread | Ajv standalone validator, Dexie, behind `VITE_FEATURE_LESSON_BUILDER` |
| **Print** | Kit guide and the A4 colour reference mat (SVG generated from the lesson's colour guide) | Main thread | Print CSS, SVG |
| **Edge Function `ai-teacher`** | Authenticates, rate-limits, builds the prompt, calls the configured LLM; modes: tutor chat (streamed), Finder pick, second opinion | Supabase (Deno) | Provider adapters (Gemini / Anthropic) |
| **Edge Function `score-session`** | Recomputes scores of completed sessions from their events with the same scoring code as the app and marks them `score_source = 'server'` | Supabase (Deno) | `_shared/scoring.ts`, generated `_shared/lessons.gen.ts` |

Build-time feature flags (`lib/flags.ts`): Challenge Mode (on), lesson builder (on), WebXR (on), AI second opinion (on, `VITE_FEATURE_SECOND_OPINION`; the server also needs `AI_SECOND_OPINION=true`), Paper Mode (on, `VITE_FEATURE_PAPER_MODE`; an optional pathway inside Virtual lesson steps), real physics (on, `VITE_FEATURE_PHYSICS`), Sandbox mode (on, `VITE_FEATURE_SANDBOX`), Hand mode (on, `VITE_FEATURE_HAND_TRACKING`; off, the Hand choice is hidden and its code and model never load; on, Hand over the camera overlay reads the hand from the overlay's own video on the mat, `HandCamera.tsx`, P8-295), full-screen camera (on, `VITE_FEATURE_FULLSCREEN_CAMERA`, P8-283), Lab Book journal (on, `VITE_FEATURE_LAB_JOURNAL`, P8-301), welcome page (on, `VITE_FEATURE_WELCOME`, P8-312), Teacher area (on, `VITE_FEATURE_TEACHER_AREA`, P8-318); the last seven are on by default since P8-331. Values are read as on for `true`, `1`, `yes` or `on` in any case (B-157). The defaults live in one place, `lib/flagDefaults.ts`: the build plugin hands the code `'true'`/`'false'` for **every** flag, set or not (an unset flag gets its default, B-168), so the raw compares that drop Paper Mode's and the sandbox's chunks agree with `lib/flags.ts`. `npm run check:flags` (CI) checks that the default build has the sandbox, Hand, welcome and Teacher area chunks with none of them in the first load, and that a build with those flags off has none of them. Paper Mode is a Virtual pathway for lessons in `PAPER_LESSON_IDS`; `paperEligible` also checks the lesson's Virtual mode and the teacher's assignment. It is offered in the player at the lesson steps that have a setup in `PAPER_SETUPS` (`paperStageAt`, P7-21), and its panel is a flag-guarded lazy chunk of `PlayerPage`; `/play/:sessionId/paper` only redirects to the player.

---

### 2.1 Sandbox mode (free play)

The sandbox reuses the lesson modules instead of forking them ([plan](plans/sandbox-mode.md)):

```mermaid
flowchart LR
    Shelf[Shelf: liquids, containers, never-mix chemicals] --> Bench[Shared bench model, 2D/3D]
    Scan[useInventoryScan: camera + detector + corrections] --> Report[What did you do?]
    Bench --> Gate{Hazard gate: checkCombos}
    Report --> Gate
    Gate -- dangerous pair --> Stop[Stop card: blocked in Virtual, warning in Real lab]
    Gate -- ok --> Engine[Rules engine: pour over the sandbox reaction table]
    Engine --> Log[Action log, ≤ 60 entries]
    Log --> Match[guessExperiment on the device]
    Match -- confident --> Guide[Guide prompt: hint, next step, lesson, Ask]
    Guide -- Ask, online --> AI[ai-teacher: mode sandbox + sandboxLog]
    Log --> Save[Dexie session + sandbox events → sync → teacher]
```

- **Reaction table** (`features/sandbox/table.ts`): the union of the bundled lessons' `virtual.reactions`, a source for every liquid they pour or start with, every lesson's colour table. A mix no lesson defines changes nothing and the bench says "Nothing visible happens".
- **Shared code:** `features/virtual/benchModel.ts` (the player and the sandbox build bench vessels and tip them the same way) and `features/finder/useInventoryScan.ts` with `ScanPanel.tsx` (the Finder and the Real-lab and Mixed sandboxes share one scan flow).
- **Sessions:** `lessonId: 'sandbox'`, an existing mode (Virtual → `virtual`, Real lab → `full_kit`, Mixed → `improvised`), status always `in_progress`; `sandbox_explored` and `sandbox_found` events sync (migration `20261213000000_sandbox_events.sql`). The scorer skips the session like a custom lesson.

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

    Note over D: Runs continuously, interval auto-tuned,<br/>keeps confirmed detections from recent frames
    S->>UI: Tap "Check my step"
    UI->>D: health() and confirmed detections
    UI->>C: Read colour in target region (if the step needs it)
    D-->>R: confirmed objects and counts
    C-->>R: corrected colour + pH range (or ambiguous)
    R->>R: Unsafe rules first, then step rules
    R-->>UI: Correct / Not yet (failed rules) / Unsafe
    UI->>L: Log check_attempt event
    alt Not yet, and the student asks
        UI->>T: cropped frame + step + objects + failed rules
        T-->>UI: Guiding question or hint
        UI->>L: Log hint_used event
    end
```

- **Decision priority:** safety rules → deterministic rule checks → AI second opinion (advisory only, off by default). The AI never overrides a failed safety rule.
- **Paper Mode gate (P7-25):** on the paper path of a drawable Virtual step, the step's self-reports are answered only by its saved setup, re-checked with the current rules (`paperPassed`), not by hand ticks. "Check my step" stays disabled and Next stays shut until it passes; the safety acknowledgements and other step rules still apply. The on-screen bench fallback stays on the same session and step and uses the normal self-reports and checks, and choosing it clears the last check result. `next()` refuses whatever the Next button would refuse.
- **Paper Mode on the bench (P7-29):** once a step's drawing passes, `benchPlan` (`features/paper/benchReplay.ts`) lists the lesson's own virtual sources for that step and `PaperReplay` plays them through the player's `onPour`, so the reaction engine decides the result and the saved bench contents are what the on-screen step would leave. A failed, unchecked, stale or other-step drawing has no plan. The bench keeps its own layout; the screen says it simulates the checked drawing.
- **Photo overlay (P7-31):** after a drawing passes, `PaperOverlay` marks the checked items and pours in page millimetres on the straightened photo of the page (both printed-sheet and plain-page photos are straightened to the same A4 frame, so the same marks fit). It is a still photo, never described as live or tracked; an edit or a new photo clears it, and it stays on the device unless the students tap Send.
- **Live sheet overlay (P7-07):** for a printed sheet only, `PaperLive` (one `useCamera`, released on stop, on a new scan and on leaving) feeds `usePaperTracking`, which posts at most 640 px frames about eight times a second to the marker worker with the sheet's four IDs; `fitSheet` needs three markers and a convex, unmirrored page, and the labels and pour arrows are placed with the page-to-frame homography. Lost for a second detaches the overlay; unavailable or slow phones get the photo view or the bench. Fallback order: live sheet, photo overlay, bench.
- **Freshness gate:** an "absent" rule (for example "no bleach on the table") passes only if the detector has produced a result in the last 3 s. Lab-equipment labels count only after a recent lab-model inference, so a skipped frame is never read as "not there".

---

## 4. Detection pipeline

Two YOLO11n models at 320 px, both exported to ONNX with NMS built in, share one worker:

| Model | File | Classes | Runs |
|-------|------|---------|------|
| Household (v0) | `sinag-detector-v0-coco-320.onnx` | COCO (cup, bottle, bowl, spoon, fruit, …), mapped to material IDs | Every processed frame |
| Lab equipment | `sinag-detector-lab-320.onnx` | 25 apparatus classes, prefixed `lab_` (beaker, funnel, measuring cylinder, test tube, …) | Every third processed frame |

```mermaid
flowchart LR
    V["video element"] -->|createImageBitmap, one frame in flight| W
    subgraph W["Detector worker"]
        LB["Letterbox 320x320<br/>OffscreenCanvas"] --> T["RGBA to CHW tensor"]
        T --> M1["Household model"]
        T -->|frame id mod 3 = 1| M2["Lab model"]
        M1 --> DEC["Decode (NMS output or JS NMS)<br/>min score 0.35"]
        M2 --> DEC
    end
    DEC --> H["useDetector"]
    H --> LH["LabHistory<br/>confirms real lab inferences,<br/>expires after 3 s"]
    H --> MG["mergeDetections<br/>confirmed beaker replaces overlapping cup"]
    LH --> MG
    MG --> FC["FrameConfirmer<br/>3 of last 5 frames, score ≥ 0.5,<br/>median count"]
    FC --> OUT["confirmed Map<br/>to Finder, rules, AR labels"]
    LH --> OUT
```

1. **Capture.** `useDetector` posts an `ImageBitmap` of the video to the worker, one frame at a time, skipping while the tab is hidden. The wait between frames **auto-tunes to about twice the last inference time, between 100 ms and 1 s**.
2. **Pre-process.** Letterbox resize to 320×320 (grey padding) with `OffscreenCanvas`, then RGBA → CHW float32.
3. **Infer.** Each model gets its own ONNX Runtime session. WebGPU is tried first when `navigator.gpu` exists; otherwise WASM with one thread (no COOP/COEP headers needed).
4. **Decode.** NMS output (`[1, 300, 6]`) is read directly; raw YOLO output falls back to JS NMS (IoU 0.45). Minimum score 0.35.
5. **Merge.** A `lab_beaker` with score ≥ 0.5 suppresses a `cup` or `wine glass` box that overlaps it (IoU ≥ 0.5), so one object is not counted twice.
6. **Confirm.** A household class counts as *present* only if seen in **at least 3 of the last 5** frames at score ≥ 0.5; the count is the median. Lab classes are confirmed the same way but only over frames where the lab model actually ran.
7. **Map.** Detector classes map to materials and lesson roles in `materials.json` (for example `cup`, `lab_beaker` → `container_clear`, shown as "Cup → beaker"). Other lab classes appear as camera labels only.

Model URLs carry the first 8 hex digits of the file's SHA-256 (`?v=…`, computed in `vite.config.ts`), so a new model is never served from an old cache. Setting `VITE_DETECTOR_MODEL_URL` runs that single model instead of the pair.

**Cost:** on a TECNO KJ8 (Android 14, WebGPU) the household model alone showed about 250 ms per processed frame and both models about 420–430 ms before the every-third-frame change ([TESTING §2.1](TESTING-AND-EVALUATION.md)). Classroom accuracy of the lab model is not yet established. Details: [COMPUTER-VISION](COMPUTER-VISION.md).

---

## 5. AI Lab Guide flow

> Code identifiers keep the older name "AI Teacher" (`supabase/functions/ai-teacher`, `AiTeacherPanel`, the lesson field `aiTeacher`). The product name is **AI Lab Guide**.

One Edge Function, `ai-teacher`, serves four request kinds:

| Kind | Caller | Reply | Notes |
|------|--------|-------|-------|
| Tutor chat (default) | AI panel in the player | Streamed text (SSE) | Hint ladder, ≤ 400 output tokens |
| `pick` | Finder "Ask LAB-ot" | JSON | May only choose among the candidate IDs the app sent |
| `second_opinion` | Colour check with low confidence | JSON: agree / disagree / unsure | Needs `AI_SECOND_OPINION=true` on the server and the client flag; advisory only |
| `paper_setup` | Paper Mode panel step 4, only when students tap Send | JSON setup: lesson apparatus, boxes in mm, `in` and `flow` relations, `heatSource` | Needs `AI_PAPER_SETUP=true` on the server and `VITE_FEATURE_PAPER_MODE`; validated on the server and in the app; students correct it before a deterministic setup check ([COMPUTER-VISION §6.3](COMPUTER-VISION.md#63-built-so-far-apparatus-recognition-correction-and-setup-check-p7-04-p7-05)) |

```mermaid
sequenceDiagram
    participant UI as AI panel
    participant CTX as Context builder
    participant EF as ai-teacher (Edge)
    participant DB as Postgres
    participant P as Gemini / Claude

    UI->>CTX: question, step, detections, failed rules
    CTX->>CTX: crop to work area, blur faces (FaceDetector),<br/>downscale ≤ 768 px, no names
    CTX->>EF: POST with Supabase JWT
    EF->>EF: verify JWT, caller has a group or teacher row
    EF->>DB: reserve ai_usage slot, count last 60 s
    alt over the limit
        EF-->>UI: 429, show prepared hints
    else allowed
        EF->>P: system prompt + setup data (stream)
        P-->>EF: tokens
        EF-->>UI: SSE chunks, then [DONE]
    end
```

- **Auth.** A signed-in caller with a `groups` row (class group) or `teachers` row is accepted; with solo mode on (`AI_SOLO_MODE`, default on; the older `AI_ALLOW_UNJOINED=true` also turns it on) any other signed-in device is a **solo** caller (`access.ts`). The client signs in anonymously only when the student first taps Ask.
- **Rate limit.** A usage row is written **before** the provider call and removed if over the limit, so failures are closed: `LLM_RATE_LIMIT_PER_GROUP_PER_MIN` (default 6) for groups and teachers; for solo callers 4 a minute and 40 a day per device, 200 a day per salted network hash, and an optional service cap (429 `solo_limit`). Only token estimates are stored, never content.
- **Escalation.** If `LLM_MODEL_ESCALATION` is set, the top hint rung may use the stronger model, at most `LLM_ESCALATIONS_PER_GROUP_PER_HOUR` (default 10) times; never for solo callers.
- **Providers.** `LLM_PROVIDER` picks the adapter (Gemini by default, Anthropic as the alternative); `LLM_MODEL` the model. If the student closes the panel, the upstream request is aborted.
- **Offline or on error** (including a 20 s idle timeout), the client shows **prepared hints** from the lesson file instead.

Details: [AI-LAB-GUIDE](AI-LAB-GUIDE.md).

---

## 6. Classroom flows

### 6.1 Group joins, syncs and gets a server score

```mermaid
sequenceDiagram
    participant G as Group phone
    participant A as Supabase Auth
    participant DB as Postgres (RLS)
    participant SC as score-session (Edge)

    G->>A: signInAnonymously
    G->>DB: rpc join_class(code, group name)
    DB-->>G: class id (null if the code is wrong, rate-limited)
    G->>A: refreshSession
    A-->>G: JWT with user_role = group, class_id
    G->>DB: read assignments, class goal, goal progress (cached locally)
    Note over G: Lesson runs offline, events go to IndexedDB + outbox
    G->>DB: upsert sessions, then events (idempotent by client UUID)
    G->>SC: POST completed session ids
    SC->>DB: read sessions (caller's RLS) and events (service role)
    SC->>DB: write score, score_source = server
```

### 6.2 Teacher live dashboard

```mermaid
sequenceDiagram
    participant T as Teacher browser
    participant A as Supabase Auth
    participant DB as Postgres (RLS)
    participant RT as Realtime
    participant SC as score-session

    T->>A: signInWithPassword
    A-->>T: JWT with user_role = teacher
    T->>DB: rpc create_class / manage assignments and goals
    T->>RT: subscribe sessions where class_id = X
    T->>DB: fetch sessions and key events (paged)
    RT-->>T: session inserts and updates
    T->>SC: recompute completed sessions not yet server-scored
    T->>T: aggregate, show stuck groups, export CSV
```

The page never mixes the two sources: once a teacher has a class, it shows that class (or "Loading the class…") and never falls back to this phone's sessions; the export button says whose data it holds (this phone or the class). "Clear demo sessions" deletes only demo data, after a confirm.

The schema also allows a teacher-set score (`score_source = 'teacher'`), though the app has no override screen yet. A database trigger stops groups from writing scores, and groups cannot add events to a session once it is server- or teacher-scored.

---

## 7. AR and 3D strategy (fallback chain)

The virtual bench always works: each level falls back to the next one.

| Level | Technique | When used | Status |
|-------|-----------|-----------|--------|
| 1 | **WebXR `immersive-ar` + hit-test** (tap to place on the desk) | Android Chrome on ARCore devices, with the WebXR flag on | Built |
| 2 | **Marker-anchored AR**: the camera overlay finds the printed reference mat's ArUco markers and stands the tray on it at real size (`useMatTracking`: a worker detects about 8 times a second; pose from the homography, one-euro smoothed) | A camera and the printed mat; on by default in the camera overlay, "Place by hand" turns it off | Built (P5-04) |
| 3 | **Camera overlay**: the 3D scene over the live camera feed, without tracking; placed by hand (arrow buttons or gestures) | Turned on with the bench's camera button when there is a camera; it also starts by itself when an AR session fails to start | Built |
| 4 | **Plain 3D view** (React Three Fiber canvas, orbit controls) | WebGL 2 available: laptops, iOS, phones without AR | Built |
| 5 | **Interactive 2D bench** (layered SVG from the same catalog: drag-and-tilt or tap to pour) | No WebGL 2 (three.js 0.187 needs it), the Low graphics preset, the user's choice, or a 3D failure at run time | Built (P8-14 to P8-16) |

**Graphics and touch settings** (`lib/settings.ts` v3, `lib/graphics.ts`, Settings › Graphics):

| Setting | Values | Effect |
|---------|--------|--------|
| `graphics.preset` | Auto · Low · Medium · High · Custom | `resolveGraphics(settings, device, perfCap)` gives the canvas pixel ratio, antialiasing, glass (physical or plain), model detail and its segments (16/32/48, `DETAIL_SEGMENTS`), 3D labels and frame loop. Low is the compatibility mode (pixel ratio 1, no antialiasing, plain glass, Low-poly, no 3D labels, suggests 2D). Auto picks a tier from `deviceMemory`, `hardwareConcurrency`, WebGL 2 and screen size; drei's `PerformanceMonitor` lowers it for the session while the frame rate stays under ~30, never raising it mid-lesson. Changing an advanced toggle switches to Custom. |
| `graphics.modelDetail` | Auto · Low-poly · Mid-poly · High-poly (realistic) | How detailed the bench items are ([BENCH-ART §8](BENCH-ART.md#8-materials-by-preset-and-model-detail)). A preset sets it; choosing it by hand switches the preset to Custom. Auto follows the tier and the device check. |
| `graphics.physics` | Auto · Realistic · Quirky | How items move when knocked. Realistic runs a rigid-body engine (Rapier in 3D, planck.js in 2D); Quirky is `motion.ts`. Always selectable, never changes the preset. Auto: Realistic with Mid-poly and High-poly when the device check says the engine fits, else Quirky. `VITE_FEATURE_PHYSICS=false` turns it all off (on by default). |
| `deviceCheck` | measured | The device check's result (physics step time per engine, frame rate per detail level), with a version and the device hints it was measured with, so a new release or new hints test again. "Test my device again" clears it. |
| `benchView` | Auto · 2D · 3D | Which bench to show (see the rules below). |
| `arInteraction` | Direct · Buttons only · View only | Direct: carry a source with its mouth over a cup (no waiting there; elsewhere a short rest first), then pull down (or wheel, ↑/↓, a second finger, the wrist in Hand mode, on the device or over the camera overlay on the mat) to tip it and pour; carrying never tips or knocks anything, and a stream that misses leaves a puddle only ([BENCH-ART §9](BENCH-ART.md#9-interaction-feel)), tap-to-pour, and in AR slide/pinch/twist the tray (camera overlay: move/resize/turn the setup). Buttons only: the source radio and "Pour into …" buttons. View only: no pour controls and the scene ignores taps (teacher demos). Also selectable on the bench and in the AR overlay. |

The 3D bench renders on demand (`frameloop="demand"`): animations ask for frames only while they move, and an immersive AR session renders every frame. In AR every overlay touch goes to one gesture layer (`beforexrselect` stays blocked), which raycasts taps and drives the same bottle-drag logic as the mouse; `GestureTracker` tells taps from drags so a gesture never pours. "Move tray" in the AR panel lets the tray follow the surface again.

**Physics and model detail** ([plan](plans/bench-physics.md), P8-48 to P8-62). Both benches drive one small interface (`features/bench/physics/types.ts`) behind `useBenchPour`, with three backends: **simple** (`motion.ts`, Quirky), **rapier3d** (Rapier, 3D) and **planck2d** (planck.js, 2D). Each engine is a dynamic import in its own chunk, out of the precache, so a device on Quirky never downloads it. The world runs in tray-local millimetres converted to SI units, at real size whatever the drawing scale (mat fit, camera overlay, WebXR). Masses, centres of mass and colliders come from the catalog (`physics/model.ts`). The held item is a real body pushed by a hand with a limited force. As a vessel leans, its liquid keeps a level surface and its centre of mass follows it to the low side (`bench/tilt.ts`, plan §11). A vessel past its tipping angle reports `tipped`, which goes through the usual `bench.knock(id, 'tip', dir)` to the rules engine's `tip()`; the rules engine stays the only source of truth for volumes, colours and spills. **One function decides** detail and engine for both benches: `chooseBenchQuality` in `lib/graphics.ts` (pure, unit-tested), fed by static hints (WebGL 2, WebAssembly, memory, cores, screen, reduced motion, data saver, GPU name) and a short device check the first time a bench opens (`useBenchQuality`): it times rendering at the candidate detail level, then, only if Realistic is still a candidate, steps the real engine on a typical bench. While a lesson runs, the frame-rate monitor steps down one level at a time (High-poly → Mid-poly → Low-poly, then Realistic → Quirky, on Auto only), and a switch of backend keeps every item where it is and the tipped state. The 2D bench never loads three.js or Rapier.

How the bench is chosen (`features/virtual/Bench.tsx`, `lib/graphics.ts` `chooseBenchView`):

- `capabilities.webgl` is a WebGL 2 probe on throwaway canvases (webgl2, then webgl, then experimental-webgl; each context is released at once). Without WebGL 2 the 2D bench is used whatever the setting.
- The **bench view** setting is Auto, 2D or 3D, and a 2D/3D toggle on the bench saves it. Auto shows 2D on the Low preset, or when Auto rates the device Low (≤ 2 GB memory, ≤ 2 cores, or a very large screen on a mid device); otherwise 3D.
- **Runtime fallback:** an error boundary around the lazy 3D bench catches render errors, a chunk that still fails after `lazyRetry`, and a canvas that cannot be created; the canvas also listens for `webglcontextlost`. Any of these switches to 2D for the rest of the session, with the notice "3D isn't available on this device, showing 2D".
- Both benches take the same props and share `bench-shared.ts` (`useBenchPour`) and `BenchControls` (source radiogroup, "Pour into …" buttons, aria-live summary with each liquid's name), so keyboard and screen-reader users get the same pours in 2D, 3D and AR. The 2D bench and the host never import three.js; the 3D bench is a lazy chunk.
- **Chemistry and visuals are separate** ([BENCH-ART §1](BENCH-ART.md#1-the-main-rule-chemistry-and-visuals-are-separate)). Every pour (drag, tilt, tap or button) goes through `onPour(sourceId, vesselId, via)` to the reaction engine (`features/rules/reactions.ts`), which reads the lesson's `virtual` block ([LESSON-SPEC §16](LESSON-SPEC.md#16-virtual-bench-virtual)) and returns the vessel's new contents, its liquid state, the effects and their timing. The player saves the contents with the session (`progress.bench`), reports a colour-guide cup's state to the colour checks as a virtual reading, and passes the engine's event to the bench, which only animates it. Both benches share one item catalog in real millimetres, one liquid colour table, one tray layout and one pour drag (`features/bench/*`).

AR **labels** in Improvised mode do not need WebXR. They are 2D boxes drawn over the video at the detection positions. The app checks `navigator.xr?.isSessionSupported('immersive-ar')` at startup and offers "Enter AR" only when it is supported. Bench apparatus is procedural, except the cup, bottle, jar and tray models that Mid-poly and High-poly load from `public/bench/` (precached; [BENCH-ART §7](BENCH-ART.md#7-real-objects)), and 3D cup labels are canvas-texture sprites, so they also show inside an immersive AR session.

The lesson overview links to its printable AR mat when Virtual is selected and the lesson has a marker-compatible bench. Lessons with a colour guide keep their colour reference mat; other compatible benches get a plain lesson-labelled A4 mat with the same four tracking markers. Lessons without such a bench do not offer this link.

The lesson overview links to its printable AR mat when Virtual is selected and the lesson has a marker-compatible bench. Lessons with a colour guide keep their colour reference mat; other compatible benches get a plain lesson-labelled A4 mat with the same four tracking markers. Lessons without such a bench do not offer this link.

**Shared AR Lab (experimental).** The red-cabbage Virtual lesson offers host and join choices at the start; the host's room remains open through lesson steps and the host's shared bench appears at `do-a`. An invite link fills the guest's helper address and room code. `scripts/shared-ar-helper.mjs` holds rooms in memory on a local laptop; it admits only an explicitly configured app origin and local network peers. The host approves guests and controls the turn; the helper enforces the current controller, generation, move sequence, and bounds. Each device composes the shared mat-relative position, yaw and uniform scale with its own marker pose; no camera frames or pose are sent. The shared activity never calls the pour or assessment paths. A guest uses a viewing-only player surface while joined. Losing tracking hides the scene and disables movement; losing the room leaves the saved host lesson available. The HTTP local relay is not encrypted and a short room code is not authentication; see [setup and limits](SHARED-AR.md). HTTPS-to-local access, fresh offline joining, hotspot behavior and two-phone alignment require real-device verification.

---

## 8. Offline strategy

| Asset / feature | Strategy |
|-----------------|----------|
| App shell (HTML, JS, CSS, fonts, icons) | Precached by Workbox (vite-plugin-pwa, auto-update) |
| Lesson JSON | Bundled into the app build, so it is precached with the shell |
| ONNX models and runtime (`/models`, `/ort`) | Runtime cache-first (`sinag-models`, 60 days), not precached, so the first install stays small; both models are cached after first use |
| 3D bench, WebXR and circuit board | Separate lazy chunks, loaded only when a step needs them |
| Progress, assessment events | Written to IndexedDB first (Dexie), then synced |
| Sync | Outbox rows with client UUIDs; ≤ 100 per batch; sessions before events; upsert on UUID; flush on `online`, focus and every 30 s; backoff 15 s × 2ⁿ up to 30 min; only real rejections count toward 8 attempts (network outages retry after a minute), then a row moves to a dead-letter store that is retried on `online` and from Settings. **Background Sync** (P6-07): the service worker queues outbox upserts that fail for lack of network (Workbox `BackgroundSyncPlugin`, queue `lab-ot-outbox`, kept 60 minutes since B-114) and replays them when the connection returns, even with the app closed on Chromium |
| Classroom data | Assignments and the class goal are cached in localStorage and refreshed when online |
| Custom lessons | Dexie `lessons` store, loaded before the first render |
| Challenge Mode | Computed from local events; never synced |
| AI Lab Guide | Online only; offline → prepared hints from the lesson |
| Voice input | Online only on Android; offline → typed input |
| Text-to-speech | Device voices (`speechSynthesis`), which work offline if installed |

### 8.1 Where data lives

| Store | Contents |
|-------|----------|
| Dexie `sinag-lab` | `sessions`, `events`, `outbox` (v1); `deadletter` (v2); custom `lessons` (v3); session and class indexes on `sessions`, `outbox` and `deadletter` (v4) |
| localStorage | `sinag-settings` v3 (language, group name, grade, class code, hint level, theme, graphics, bench view, touch controls), `sinag-classroom` (assignments, goal), `sinag-finder` (manual inventory, first-seen materials), `sinag-quests` (accepted weekly quests) |
| Postgres | `teachers`, `classes`, `groups`, `assignments`, `sessions`, `events`, `class_goals`, `join_attempts`, `ai_usage` (and a reserved, unused `lessons` table); RPCs `join_class`, `create_class`, `class_goal_progress` |

Full schema and policies: [DATA-MODEL](DATA-MODEL.md).

---

## 9. Security and privacy architecture

- **Secrets.** LLM API keys exist only as Supabase Edge Function secrets. The browser receives only the public Supabase URL and anon key. CI scans the build for key patterns.
- **Auth.** Teachers sign in with email and password (no magic link yet). Groups join with a class code and an anonymous session tied to the class. Learners on their own may keep an email account (P8-100 to P8-112).
- **One way in (flag `VITE_FEATURE_WELCOME`, on since P8-331).** `/welcome` (also `/signin`, `/signup`; `?role=student|group|teacher&next=`) replaces the first-run card: language and privacy first, then Student, Class group or Teacher, each with today's form (`LearnerAuthForm`, `JoinForm`, `AuthCard`), and **Continue without an account** always there. `WelcomeGate` sends a first start there once, waits for the auth check, and never shows it to someone signed in; the choice is kept in settings v8. Password reset uses Supabase's email link back to `/welcome?reset=1`. With no class server only Continue and the class code (kept on the phone) show.
- **Teacher area (flag `VITE_FEATURE_TEACHER_AREA`, on since P8-331).** `/teacher/*`: a landing and a demo for anyone, the area's pages (overview, classes, assignments, results, builder, print, class settings, on this phone) for a teacher, and the "for teachers" note for a learner or group (`areaView`). Class settings write `classes.ai_enabled` and `default_hint_level` under the teacher-owns-class policy; `ai-teacher` refuses a group whose class has the AI off (`ai_off`).
- **Authorization.** Row Level Security on every table. A custom access token hook (enabled by hand in the Supabase dashboard) adds `user_role` and, for groups, `class_id` to the JWT; policies read these claims. The client reads the claims only to decide what to show.
- **Integrity.** Correctness is recomputed from the answer key, never trusted from the client; a trigger blocks score writes by groups; join attempts are limited per user and per network.
- **AI privacy filter.** Frames are cropped to the work area, faces are blurred where the browser supports `FaceDetector`, and images are downscaled before upload. The prompt contains no names. The Edge Function does not store images. See [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md).
- **Transport.** HTTPS only; required for the camera and WebXR.
- **Headers.** `vercel.json` / `netlify.toml` set a Content-Security-Policy (`script-src 'self' 'wasm-unsafe-eval'`, `worker-src blob:`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`), `Permissions-Policy` (camera, microphone and `xr-spatial-tracking` for this origin only), `X-Frame-Options: DENY`, `X-Content-Type-Options` and `Referrer-Policy`. Because `eval` is not allowed, the lesson schema is precompiled into a standalone validator.
- **Checks.** pgTAP tests cover the RLS rules ([TESTING §1](TESTING-AND-EVALUATION.md#1-test-levels)); they run against a Supabase project and are not part of CI yet (P8-10).

---

## 10. Build, test and deploy pipeline

```mermaid
flowchart LR
    subgraph Content
        LJ["lessons/*.json<br/>catalog, materials, hazards,<br/>missions, minigames, almanac"]
        SCH["lessons/schema"]
    end
    subgraph ML["ml/ (Python)"]
        EXP["export_bootstrap.py<br/>prepare_chemeq.py, train.py"]
    end
    subgraph Gen["scripts/"]
        VAL["validate-lessons"]
        BLV["build-lesson-validator<br/>content/validateLesson.gen.js"]
        BSL["build-server-lessons<br/>_shared/lessons.gen.ts"]
        SYA["sync-assets<br/>public/ort"]
    end
    subgraph Build
        VITE["Vite + vite-plugin-pwa<br/>model hashes, chunks"]
        DIST["apps/web/dist"]
    end
    subgraph CI["GitHub Actions"]
        J1["web: validate, freshness,<br/>prettier, typecheck, lint,<br/>vitest, build, secret scan"]
        J2["e2e: Playwright<br/>3 profiles, production CSP"]
        J3["edge-functions:<br/>deno check, AI eval fixtures"]
    end
    LJ --> VAL
    SCH --> VAL
    SCH --> BLV
    LJ --> BSL
    EXP -->|ONNX + labels| PM["apps/web/public/models"]
    PM --> VITE
    SYA --> VITE
    BLV --> VITE
    LJ --> VITE
    VITE --> DIST
    DIST --> J2
    DIST --> HOST["Vercel / Netlify"]
    DIST --> PKG["package-build<br/>release/TeamName.zip"]
    DIST --> TWA["Bubblewrap TWA<br/>APK (planned)"]
    BSL --> EDGE["supabase functions deploy"]
```

CI checks the build; it does not deploy. Hosting, Edge Function deployment and the APK are manual steps ([supabase/README](../supabase/README.md), [HACKATHON-SUBMISSION](HACKATHON-SUBMISSION.md)).

---

## 11. Repository layout

```
sinag-lab/
├─ apps/
│  └─ web/                     # React + Vite PWA (student + teacher)
│     ├─ public/
│     │  ├─ models/            # household + lab ONNX detectors and labels
│     │  └─ ort/               # onnxruntime-web binary (copied by scripts/sync-assets.mjs)
│     ├─ e2e/                  # Playwright journeys (phone / tablet / desktop)
│     ├─ scripts/              # README screenshots
│     └─ src/
│        ├─ app/               # router, responsive layout, error page, lazy-load retry
│        ├─ components/        # UI kit (button, card, sheet, segmented, …), error boundary,
│        │                     #   graphics and touch-control settings
│        ├─ content/           # lesson registry, types, generated lesson validator
│        ├─ features/
│        │  ├─ ai/             # AI Lab Guide client, context, safety, second opinion
│        │  ├─ assessment/     # event logger, scoring
│        │  ├─ builder/        # lesson builder (custom lessons)
│        │  ├─ camera/         # camera hook + view, AR labels
│        │  ├─ challenge/      # Challenge Mode: progress, missions, bug hunts, games, kit
│        │  ├─ circuits/       # MNA DC solver and circuit board
│        │  ├─ classroom/      # classes, assignments, goals, live dashboard data
│        │  ├─ color/          # colour reader
│        │  ├─ dashboard/      # teacher aggregates, CSV, demo data
│        │  ├─ detection/      # worker, decode, confirm, merge, lab sampling
│        │  ├─ finder/         # Experiment Finder
│        │  ├─ lesson/         # player state, step components
│        │  ├─ paper/          # Paper Mode (Virtual pathway inside lesson steps): eligibility, setup sheet, scan, recognition (flagged off)
│        │  ├─ print/          # reference mat generator
│        │  ├─ rules/          # rule engine, hazards
│        │  └─ virtual/        # bench host (2D/3D choice, fallback), 2D SVG bench, shared pour
│        │                     #   state and controls, 3D scene, WebXR/AR placement and gestures
│        ├─ i18n/locales/      # en, fil
│        ├─ lib/               # supabase, auth, dexie db, sync, settings, flags, capabilities, speech,
│        │                     #   graphics (quality tiers), gestures (pinch/twist/tap), motion
│        └─ pages/             # one file per route
├─ supabase/
│  ├─ migrations/              # schema, RLS, security fixes, realtime, scoring integrity
│  ├─ tests/                   # pgTAP RLS tests
│  └─ functions/
│     ├─ ai-teacher/           # tutor chat, pick, second opinion, adapters, eval set
│     ├─ score-session/        # server-side score recompute
│     └─ _shared/              # CORS, scoring, generated lesson data
├─ lessons/                    # lesson JSON, catalog, materials, hazards, missions, mini-games, almanac, schema
├─ scripts/                    # lesson validation, validator + server lesson generation, asset sync, print export, secret scan, packaging, icons
├─ ml/                         # Python export, dataset preparation and training scripts
└─ docs/                       # this documentation (+ docs/print/, docs/img/)
```

### 11.1 Responsive shell

| Width | Navigation | Content |
|-------|-----------|---------|
| < 768 px (phone) | Wordmark header with the online badge and the EN/FIL switch; a floating bottom card, icon only: Home, Lessons, the raised Scan (Finder), Missions, More (Lab Book, Badges, Games, Teacher, Settings) | One column; sheets slide up from the bottom; Settings has section jump links |
| 768 px and up (tablet, touch) | The same header and bottom card, with names under the icons | Two columns where it helps (lesson start, player) |
| ≥ 1280 px and a mouse (laptop) | One floating top bar: wordmark and EN/FIL, then every page around the raised Scan, then Settings as a gear. The online badge appears under the bar only when offline | `max-w-[1376px]`; player shows camera/bench and the step side by side |

Safe-area insets are respected, the theme is Light unless the Settings choice says Dark or System, and motion follows the device's reduce-motion setting.

---

## 12. Key architectural decisions

| # | Decision | Reason | Trade-off |
|---|----------|--------|-----------|
| AD-1 | PWA instead of a native app | One codebase for phones and laptops; easy updates; installable; APK via TWA | Less native AR power; WebXR only on Android |
| AD-2 | On-device detection | Works offline, fast feedback, no frames uploaded for routine checks, no per-frame cost | Models must be small; accuracy is limited on low-end devices |
| AD-3 | Checkpoint verification, not continuous video analysis | Reliable, cheap, explainable; matches the lesson's step structure | Cannot catch every action between checks |
| AD-4 | Rules first, AI second | Deterministic, testable, safe; AI only advises | Rules must be authored per step |
| AD-5 | Provider-agnostic LLM adapter | Avoid lock-in; use free tiers; switch on outage | Must test both providers' prompt behaviour |
| AD-6 | Group accounts, not individual student accounts | Privacy and simplicity; one phone per group | Individual-level analytics not available |
| AD-7 | Colour ranges, not exact pH | Natural indicators and phone cameras cannot give exact pH | Less precise, but honest |
| AD-8 | Challenge Mode computed from local events, never synced | Works offline, adds no data to the server, and cannot affect teacher scores | Progress is per device; a group that switches phones starts its medals again |
| AD-9 | Precompiled lesson validator | The CSP forbids `eval`, which Ajv needs at runtime | The generated file must be rebuilt when the schema changes (CI checks it) |
| AD-10 | Server-side score recompute with shared scoring code | Client scores cannot be trusted; one module (`_shared/scoring.ts`) serves app and server | Needs the Edge Function deployed; custom lessons are scored only on the device |
| AD-11 | Second detector for lab equipment, run on every third frame | Recognizes real apparatus when a school has it, without doubling frame time | Larger download and memory; lab labels update more slowly |

Unused schema kept for later: `public.lessons` (published lessons) and `groups.member_count`.
