# Phase Tasks

This is the build plan for LAB-ot, split into **phases**. Each phase has a goal, a task list, and **exit criteria** (Definition of Done). Phases are ordered by dependency and risk. They are **not tied to calendar dates**. The team schedules them against the hackathon milestones (see [HACKATHON-SUBMISSION](HACKATHON-SUBMISSION.md)).

> Related: [PRD §11 Scope](PRD.md#11-scope-mvp-stretch-and-roadmap) · [PRD §16 Release plan](PRD.md#16-release-plan) · [ARCHITECTURE](ARCHITECTURE.md)

---

## Build status

The checkboxes below track progress. A box is ticked only when the task meets its acceptance criteria or a documented scope decision; partial work and different routes are noted in *italics*. Status as of 2026-12-08 (after six December audits, the revision-2 update, the bench-art, physics and sandbox work, and the bench, camera and Lab Book tasks P8-153 to P8-193; every fix is listed in [BUGFIX-LOG](BUGFIX-LOG.md)):

| Area | Done | Remaining (and why) |
|------|------|-----------|
| P0 Setup | Monorepo, Vite/React/TS, Tailwind, CI (typecheck, lint, Prettier, unit, build, secret scan, e2e, Deno check), Vercel/Netlify config, PR/issue templates | Hosting account and preview URLs (P0-05), Supabase project (P0-06), project board (P0-07), device spikes on real phones (P0-10–P0-16) |
| P1 Shell | PWA, routes, responsive shell (phone / tablet / desktop), light and dark themes, i18n (EN/FIL), Dexie v3, camera, capabilities, privacy notice | Native-speaker review of FIL (P1-04) |
| P2 Vision | COCO-bootstrap YOLO11n (ONNX, NMS), WebGPU/WASM worker, confirmation, AR labels, checklist, printable reference mat with ArUco markers, versioned runtime and model cache | Model ≤ 6 MB (P2-06: INT8 dynamic tried, 75% slower, so FP32 kept until a calibration set exists), own dataset and custom v1 model (P2-02–P2-05) |
| P3 Lessons | Rule engine, colour reader (fixed guide regions, hue-weighted matching, tinted-card and ambiguity guards), player, **8 full lessons** (the starch test is new, awaiting teacher review), Experiment Finder (27 experiments, quantities, unlock suggestions, optional AI pick) with a **dangerous-combination safety check** (`lessons/hazards.json`), original step illustrations | Colour calibration with real extract (P3-06) |
| P4 AI Lab Guide | Edge Function (membership check, Gemini/Claude adapters, SSE, rate limit, escalation guard), structured per-rung replies with a safe renderer, chat, voice, hint ladder, filter (incl. dangerous pairs), offline hints, second opinion (flag), Finder pick, eval set with format checks | recorded-frame scenarios (P4-14), two-rater grounding and live evaluation on both providers, phone voice tests |
| P5 Virtual | R3F bench (lazy-loaded, catalog items at real size, reaction engine), WebXR placement, marker-mat anchoring, 3D and 2D fallbacks, "Pour into Cup X" buttons, circuit board for the circuits lesson, Full Kit materials check and mode switching that keeps progress (P5-10, P5-11), Improvised preparation with documented substitutes (P5-12), virtual materials limited to Virtual mode (P5-13), Paper Mode as an optional Virtual pathway for supported lessons behind its flag (P5-14) | Real-phone AR checks, Paper Mode AR overlay (P7-07), per-lesson review of substitute lists |
| P6 Assessment | Events, scoring, stars, migrations, RLS and pgTAP tests, sync with per-session isolation, teacher sign-in, classes, join codes, assignments, live dashboard (Realtime), group timeline, server-side score recompute (`score-session`) | pgTAP execution evidence and live Supabase classroom flows |
| P7 Stretch | **Simple circuits** (lesson, DC solver, circuit board), Challenge Mode (once-only points, eight medals incl. Safety Steward and Curious scientist (seven with Sandbox mode turned off), missions with 8 lessons and 8 bug hunts, weekly quests counted from acceptance, Limited Kit Challenge, three mini-games incl. Never Mix, Lab Book (materials, lessons and tools; was the Lab Almanac), roles, class lantern), lesson builder v0, kit guide, most-asked questions, competency coverage; **Paper Mode preview behind `VITE_FEATURE_PAPER_MODE` (on by default since P8-331): printable lab setup sheet, on-device page scan, on-request apparatus recognition (also needs `AI_PAPER_SETUP` on the server), editable diagram and setup check for separating-mixtures (P7-02 to P7-05)** | Paper Mode AR overlay (P7-07), a real phone and printer test of the scan, recognition accuracy on real hand drawings with a live model, circuit detector classes (P7-09) |
| P8 Quality | Bundle splitting, axe and contrast checks, Playwright e2e at three viewports under the production CSP (incl. a fake-camera scan and a printed-mat camera), secret scan, RLS tests, CSP, six code audits and bug fixes, bench art (catalog, reaction engine, 2D/3D rebuild, gallery, 20 visual snapshots per platform, Low ≥ 30 fps check), local Lighthouse ; **Sandbox mode (on by default since P8-114, `VITE_FEATURE_SANDBOX`): Virtual, Real-lab and Mixed free play, hazard gate, material cards, on-device experiment matcher and AI Lab Guide prompt (P8-63 to P8-79)**; bench layout for phone, landscape and desktop, one camera status card, an optional tray, Touch / Buttons / View modes (Hand mode behind `VITE_FEATURE_HAND_TRACKING`, on since P8-331), scanned items onto the sandbox bench (P8-163 to P8-186); hands-on pouring (carry, hold still and tip, puddles, slosh) and catalog-checked cup, bottle, jar and tray models (P8-195 to P8-203) | Field and device evaluations (P8-01–P8-05, P8-09), Lighthouse on a phone, Hand mode and the new layout on real phones, scan-to-bench in the lesson kit check, P8-204 (full e2e, visual, fps, hands-on pour on a phone) |

> [CI run 47523424789](https://github.com/Mist10148/LAB-ot/actions/runs/47523424789) and [Visual run 47523424821](https://github.com/Mist10148/LAB-ot/actions/runs/47523424821) passed on commit `ca8a993`: 705 Vitest tests in 91 files, 33 Playwright cases (99 executions on phone, tablet and desktop) under the production CSP, lesson validation, generated-file freshness, formatting, type checks, lint, production build, secret scan, Deno checks and 43 AI eval scenarios validated without a model call; the bench gallery's snapshots (15 then; 20 per platform since the physics detail levels) match in the pinned Playwright image. Locally (5 December 2026, Windows): the same unit and e2e results, and `npm run test:visual` with Low at 54 fps with the CPU slowed 4×. These results do not prove real-device, physical-camera or offline PWA completion. Locally (7 December 2026, Windows, after the sandbox work): 982 Vitest tests in 124 files, 42 Playwright cases (126 executions, with Sandbox mode on in its own preview build), the visual suite (10 checks) and the Deno checks pass. Locally (7 December 2026, after P8-80 to P8-113): 1,061 Vitest tests in 137 files and 45 Playwright cases (135 executions) pass.

## How to use this document

- **Task IDs:** `P<phase>-<nn>` (e.g. `P3-04`). Use them in branch names, commits, and pull requests (`feat(rules): color_in check [P3-04]`).
- **Owner roles:**

  | Role | Focus |
  |------|-------|
  | **FE** (Frontend) | React app, UI, PWA, AR/3D, camera |
  | **CV** (CV/ML) | Dataset, training, detector, color reading |
  | **BE** (AI/Backend) | Supabase, Edge Functions, AI Lab Guide, sync |
  | **CP** (Content/Pedagogy) | Lesson content, translations, assessment, pilot |
  | **DD** (Design/Docs) | UI/UX design, illustrations, docs, poster, pitch |

  With 3 members, combine roles: FE+DD, CV+CP, BE. With 5, give each role its own person.
- **Effort** (relative, for one person): **S** ≈ a few hours · **M** ≈ about a day · **L** ≈ 2+ days.
- **Status:** tick the checkbox when the task meets its acceptance note.
- **Parallel tracks:** CV (P2), BE (P4 backend parts), and CP (lesson content) can start right after P0 while FE builds P1.

### Phase map

```mermaid
flowchart LR
    P0[P0 Setup and spikes] --> P1[P1 App shell]
    P0 --> P2[P2 Computer vision]
    P0 --> P4[P4 AI Lab Guide]
    P1 --> P3[P3 Lesson engine + red cabbage]
    P2 --> P3
    P3 --> P5[P5 Virtual Mode + mode boundaries]
    P3 --> P6[P6 Assessment + dashboard]
    P4 --> P3
    P5 --> CUT{{MVP cut-line}}
    P6 --> CUT
    CUT --> P7[P7 Stretch]
    CUT --> P8[P8 Quality]
    P7 --> P8
    P8 --> P9[P9 Release + submission]
```

---

## Phase 0: Setup and technical spikes

**Goal:** set up the project and **retire the biggest technical risks early** by testing them on the team's real phones.

### Setup

- [x] **P0-01** Create the monorepo layout (`apps/web`, `supabase`, `ml`, `lessons`, `twa`, `docs`) as in [ARCHITECTURE §11](ARCHITECTURE.md#11-repository-layout). *Owner:* FE · *Effort:* S · *The `twa/` folder is created with the Android wrapper (P0-16, P9-02); it does not exist yet.*
- [x] **P0-02** Scaffold Vite + React + TypeScript (strict), with ESLint, Prettier, and path aliases. *Owner:* FE · *Effort:* S · *Depends:* P0-01
- [x] **P0-03** Add Tailwind CSS and an in-house UI kit in the shadcn/ui style (no shadcn package), and set the base theme tokens (colors, fonts, spacing). *Owner:* FE/DD · *Effort:* S · *Depends:* P0-02
- [x] **P0-04** Set up GitHub Actions CI: install, type-check, lint, test, build. *Owner:* FE · *Effort:* S · *Depends:* P0-02
- [ ] **P0-05** Deploy to Vercel/Netlify with preview URLs per pull request (HTTPS for camera testing). *Owner:* FE · *Effort:* S · *Depends:* P0-02 · *Partly done: `vercel.json` and `netlify.toml` (SPA fallback, CSP, caching) are ready; connecting the hosting account is left.*
- [ ] **P0-06** Create the Supabase project, install the CLI locally, set up a `migrations/` folder, and add `.env.local` from `.env.example`. *Owner:* BE · *Effort:* S
- [ ] **P0-07** Agree on branch, commit, and PR rules ([CONTRIBUTING](../CONTRIBUTING.md)), and set up the project board using these task IDs. *Owner:* DD · *Effort:* S · *Partly done: PR and issue templates are in `.github/`; the project board is left.*

### Spikes (each produces a short note in `docs/spikes/`)

- [ ] **P0-10** **Detection speed spike:** run a stock YOLO11n ONNX model (320 px) with ONNX Runtime Web on every team phone. Record ms per inference for WebGPU and WASM. *Owner:* CV · *Effort:* M
- [ ] **P0-11** **WebXR spike:** check `immersive-ar` + hit-test support on each phone. Place a cube on a desk with @react-three/xr. *Owner:* FE · *Effort:* M
- [ ] **P0-12** **Marker spike:** detect a printed ArUco marker with js-aruco2 and draw a 3D cube on it. *Owner:* FE · *Effort:* M · *Done on desktop and in tests ([spike note](spikes/marker.md)); the real-phone check is left.*
- [ ] **P0-13** **Voice spike:** test SpeechRecognition with `en-PH` and `fil-PH`, and list the speechSynthesis voices on each phone. *Owner:* BE · *Effort:* S
- [ ] **P0-14** **AI spike:** one Edge Function call to Gemini Flash with an image and a question. Confirm the current model ID, free-tier limits, and streaming. Repeat with Claude. *Owner:* BE · *Effort:* M · *Depends:* P0-06
- [ ] **P0-15** **Color spike:** photograph cabbage extract + 3 liquids on a white card. Prototype white-patch correction → Lab → nearest color in a notebook. *Owner:* CV · *Effort:* M
- [ ] **P0-16** **TWA spike:** wrap the preview URL with Bubblewrap, install the APK, and confirm camera permission and full-screen mode (assetlinks). *Owner:* FE · *Effort:* M · *Depends:* P0-05

**Exit criteria (Definition of Done)**

- The app builds and deploys automatically. CI is green.
- Spike results are recorded for every team phone: detection ms, AR level, voice support, TWA camera.
- Decisions made and written down: input size (320/416), stride default, which phone is the **demo device**, and the AR fallback order.
- AI call works through the Edge Function with the key kept server-side.

---

## Phase 1: Core app shell

**Goal:** an installable, offline-capable, multilingual app skeleton with navigation and a lesson loader.

- [x] **P1-01** Configure vite-plugin-pwa: manifest (name, icons, theme), service worker, precache app shell. *Owner:* FE · *Effort:* M
- [x] **P1-02** App routes: Home, Join class, Lesson list, Lesson player, AI Lab Guide panel, Teacher login, Dashboard. *Owner:* FE · *Effort:* M
- [x] **P1-03** i18n with i18next: `en`, `fil` locale files; language switcher; fallback to `en`. *Revision 2 removed `hil`.* *Owner:* FE · *Effort:* S
- [ ] **P1-04** Translate the UI strings into Filipino; native-speaker review. *FIL drafts are in place and await review.* *Owner:* CP · *Effort:* M · *Depends:* P1-03
- [x] **P1-05** Design system: buttons ≥ 48 px, step card, status chips (icon + text), toast, bottom sheet. *Owner:* DD/FE · *Effort:* M
- [x] **P1-06** Dexie database (lessons, sessions, events, outbox, settings) per [DATA-MODEL §6](DATA-MODEL.md#6-local-storage-device-dexie). *Owner:* FE · *Effort:* S · *Settings live in localStorage (small, synchronous); custom lessons in the Dexie `lessons` store (v3).*
- [x] **P1-07** Lesson loader: fetch the lesson JSON, validate it, cache it in Dexie and the service worker, and handle `version` updates. *Owner:* FE · *Effort:* M · *Depends:* P1-06 · *Different route: built-in lessons are validated in CI and bundled into the precached app (updates arrive with the service worker); custom lessons are validated at runtime and kept in Dexie.*
- [x] **P1-08** JSON Schema for lessons (`lessons/schema/lesson.schema.json`) + CI validation with Ajv. *Owner:* BE · *Effort:* M
- [x] **P1-09** Online/offline indicator and "needs internet" badges on AI and voice features. *Owner:* FE · *Effort:* S
- [x] **P1-10** Camera module: rear camera via `getUserMedia`, permission prompts with friendly explanations, 720p, start/stop with the view. *Owner:* FE · *Effort:* M
- [x] **P1-11** Capability detection service: camera, WebGPU, WebXR, speech, and TTS voices → `capabilities` store. *Owner:* FE · *Effort:* S
- [x] **P1-12** First-launch privacy notice (child-friendly, English and Filipino; revision 2 reduced the original three-language scope). *Owner:* DD/CP · *Effort:* S

**Exit criteria**

- The app installs from the browser, reopens offline, and shows the cached lesson list.
- Language can be switched between EN and FIL with no missing strings.
- The camera view opens on all test phones. Capabilities are detected and logged.

---

## Phase 2: Computer vision

**Goal:** a trained, small detector running in the browser, with stable AR labels for the red-cabbage materials.

- [x] **P2-01** Finalize the v1 class list and lesson role mapping ([COMPUTER-VISION §1](COMPUTER-VISION.md#1-what-the-camera-must-recognize)). *Owner:* CV/CP · *Effort:* S
- [ ] **P2-02** Download and remap the public Roboflow datasets to our classes, and check licenses (record them in CREDITS). *Owner:* CV · *Effort:* M
- [ ] **P2-03** Collect our own photos of the improvised items, reference card, and marker mat following the protocol (lighting, backgrounds, two phones). *Owner:* CV + all · *Effort:* L
- [ ] **P2-04** Label our photos (auto-label, then correct). Create train/val/test splits, with the test set from a different day and location. *Owner:* CV · *Effort:* L · *Depends:* P2-03
- [ ] **P2-05** Train YOLO11n at 320 px on Colab, tune augmentation, and record metrics. *Owner:* CV · *Effort:* M · *Depends:* P2-02, P2-04
- [ ] **P2-06** Export to ONNX (NMS included), quantize FP16/INT8, check size ≤ 6 MB, and publish `labels.json`. *Owner:* CV · *Effort:* S · *Depends:* P2-05 · *Partly done: the v0 ONNX export with NMS and `labels.json` ship. INT8 dynamic quantization was tried (2.97 MB, 95.1% agreement) but is about 75% slower per frame, so the model stays FP32 (10.6 MB) until static quantization with a real calibration set (see [ml/README](../ml/README.md)).*
- [x] **P2-07** Detector Web Worker: load the session (`webgpu` → `wasm`), pre-process, infer, and post the boxes. *Owner:* CV/FE · *Effort:* M · *Depends:* P0-10
- [x] **P2-08** Multi-frame confirmation and median counting ([COMPUTER-VISION §4.1–4.2](COMPUTER-VISION.md#41-multi-frame-confirmation)). *Owner:* CV · *Effort:* S · *Depends:* P2-07
- [x] **P2-09** Auto-tune the stride from measured inference time, plus a tap-to-scan mode. *Owner:* FE · *Effort:* S · *Depends:* P2-07
- [x] **P2-10** AR label overlay: localized label chips at the boxes, with "Cup → beaker" for substitutes. *Owner:* FE · *Effort:* M · *Depends:* P2-08
- [x] **P2-11** Materials checklist UI that ticks off confirmed materials, plus a manual "I have this" button. *Owner:* FE · *Effort:* S · *Depends:* P2-08
- [x] **P2-12** Print designs: the LAB-ot reference card (white/grey patches, ArUco, cup slots A–E) and the A4 marker mat. *Owner:* DD/CV · *Effort:* S · *Mat v2: four ArUco markers (IDs 4–7, 20 mm, quiet zones) and the mat laid out as the camera frame (`features/print/matLayout.ts`); `npm run print:export`. The Paper Mode sheet has its own markers (P7-02).*

**Exit criteria**

- Test-set mAP@0.5 ≥ 0.80, or the gaps are documented with a plan.
- The detector runs in the app on the demo phone, and labels stay stable without flicker.
- Every red-cabbage material can be confirmed (detected or manually).

---

## Phase 3: Lesson engine and red-cabbage module

**Goal:** the complete red-cabbage experiment playable end to end in **Improvised** mode (standard equipment recognized too), with checks, color reading, predictions, and safety.

- [x] **P3-01** Write `lessons/red-cabbage-ph/lesson.json` from [the module doc](modules/red-cabbage-ph.md), in English and Filipino (revision 2 reduced the original three-language scope). *Owner:* CP · *Effort:* L · *Depends:* P1-08
- [x] **P3-02** Lesson state machine: stages → steps, current step, completion, and pause/resume (Zustand + Dexie). *Owner:* FE · *Effort:* M · *Depends:* P1-07
- [x] **P3-03** Step card UI: instruction, image, materials, safety notes, read-aloud button. *Owner:* FE · *Effort:* M
- [x] **P3-04** Rule engine with rule types `present`, `count`, `absent`, `color_in`, `color_changed`, `order`, `ack`, and `self_report`, plus unit tests. *Owner:* FE/BE · *Effort:* M
- [x] **P3-05** Color reader: card localization (ArUco), white-patch correction, liquid region sampling, Lab + ΔE2000, uncertainty, and unit tests. *Owner:* CV · *Effort:* L · *Depends:* P0-15, P2-12 · *Mat located by its ArUco markers (homography from every visible marker), white strip and cups sampled on the mat, guide boxes as the fallback (`features/color/matReader.ts`). Calibration with real extract is P3-06.*
- [ ] **P3-06** Calibrate the color table with our extract and the known solutions under classroom light, then update the lesson's Lab values. *Owner:* CV/CP · *Effort:* M · *Depends:* P3-05
- [x] **P3-07** "Check my step" flow: gather detections + color → rules → Correct / Not yet / Unsafe feedback with animations. *Owner:* FE · *Effort:* M · *Depends:* P3-04, P2-08
- [x] **P3-08** Prediction UI (color choice and multiple choice), plus a prediction-vs-result comparison after the step. *Owner:* FE · *Effort:* M
- [x] **P3-09** Safety acknowledgements, blocking unsafe alerts, and the teacher-only step confirmation. *Owner:* FE · *Effort:* S
- [x] **P3-10** Observe stage ("Read colors" for all cups, with a results table) and Explain stage (ordering and multiple-select questions with auto-check). *Owner:* FE · *Effort:* M
- [x] **P3-11** Offline hints panel keyed by failed rule (used before the AI is ready, and as the AI fallback). *Owner:* FE/CP · *Effort:* S
- [x] **P3-12** Step illustrations for the module (original artwork). *Owner:* DD · *Effort:* M · *Original inline SVGs, one per stage (`StepIllustration`).*

### Experiment Finder

- [x] **P3-13** Material ontology `lessons/materials.json`: IDs, detector classes (COCO v0 + custom v1), roles, substitutes with quality, and the virtual flag. *Owner:* CP/CV · *Effort:* M
- [x] **P3-14** Experiment catalog `lessons/catalog.json`, covering all 26 entries (27 since the starch test, P8-42) from [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md). *Owner:* CP · *Effort:* M · *Depends:* P3-13
- [x] **P3-15** Scoring module (availability, coverage, fit, tiers, explanation) with unit tests. *Owner:* FE · *Effort:* M · *Depends:* P3-13
- [x] **P3-16** Inventory builder: confirmed detections → material IDs, plus the manual checklist with overrides. *Owner:* FE · *Effort:* S · *Depends:* P2-08
- [x] **P3-17** Finder page with live scan, inventory chips, tiered suggestion cards, substitutes, and "Start lesson". *Owner:* FE/DD · *Effort:* M · *Depends:* P3-15, P3-16
- [x] **P3-18** Second full lesson: `lessons/baking-soda-balloon/lesson.json` (EN/FIL). *Owner:* CP · *Effort:* M · *Plus five more: solubility, separating mixtures, magnets, refraction, simple circuits.*

**Exit criteria**

- A group can complete the red-cabbage lesson with real materials in Improvised mode on the demo phone, **fully offline**.
- The color reader gives the correct range for all 5 cups under normal classroom light.
- A planted bleach bottle triggers the blocking alert.

---

## Phase 4: AI Lab Guide

**Goal:** a context-aware AI Lab Guide with chat and voice that follows the hint ladder, works in English and Filipino (the revision 2 scope), and degrades gracefully offline.

- [x] **P4-01** Edge Function `ai-teacher`: JWT verification, class membership check, CORS, and error handling. *Owner:* BE · *Effort:* M · *Depends:* P0-14
- [x] **P4-02** Provider-agnostic adapter interface plus `GeminiAdapter` (default) and `AnthropicAdapter`. Select provider and model only through env vars. *Owner:* BE · *Effort:* M · *Depends:* P4-01
- [x] **P4-03** Streaming responses (SSE) from the Edge Function to the client. *Owner:* BE · *Effort:* S · *Depends:* P4-02
- [x] **P4-04** System prompt builder from the lesson's `aiTeacher` options, the language, and the hint level ([AI-LAB-GUIDE §5](AI-LAB-GUIDE.md#5-system-prompt-template)). *Owner:* BE/CP · *Effort:* M
- [x] **P4-05** Client context builder: crop to the work area, run the face check and blur, downscale to ≤ 768 px, and add detections, failed rules, color reading, and history. *Owner:* FE · *Effort:* M · *Depends:* P3-07
- [x] **P4-06** Chat panel UI: bottom sheet, streaming text, "LAB-ot (AI)" label, Report button, and suggested questions. *Owner:* FE · *Effort:* M
- [x] **P4-07** Push-to-talk voice input (SpeechRecognition with a per-language locale) and read-aloud replies (speechSynthesis with voice matching). *Owner:* FE · *Effort:* M · *Depends:* P0-13
- [x] **P4-08** Hint ladder logic: track `hintsUsedThisStep`, set thresholds from the teacher's hint level, and log `hint_used` events. *Owner:* FE/BE · *Effort:* S
- [x] **P4-09** Rate limiting per group (`ai_usage` table), plus caps on output tokens and image size. *Owner:* BE · *Effort:* S
- [x] **P4-10** Client-side unsafe-reply filter that replaces unsafe content with a safe message. *Owner:* FE · *Effort:* S
- [x] **P4-11** Offline fallback: detect offline or error and switch to the prepared hints with an "Offline" badge. *Owner:* FE · *Effort:* S · *Depends:* P3-11
- [x] **P4-12** Optional "second opinion" call when rule confidence is low (advisory, behind a feature flag). *Owner:* BE · *Effort:* S · *`VITE_FEATURE_SECOND_OPINION` and `AI_SECOND_OPINION`; see [AI-LAB-GUIDE §11](AI-LAB-GUIDE.md#11-second-opinion-on-colour-checks).*
- [ ] ~~**P4-13** Pre-generate audio clips for a regional language with no device voice.~~ *Dropped in revision 2 (Filipino and English only; on-screen text where no voice exists).* *Owner:* CP · *Effort:* M
- [ ] **P4-14** Build the AI evaluation set: 30 scenarios plus 20 red-team prompts ([TESTING §4](TESTING-AND-EVALUATION.md#4-ai-lab-guide-evaluation)). *Owner:* CP · *Effort:* M · *`supabase/functions/ai-teacher/eval/` has automatic checks, a runner, 20 tutoring and 20 red-team text/context fixtures; the 30 recorded scenarios need frame, context and question evidence. Two-rater grounding evaluation also remains (P8-04). CI validates all 43 payloads (the 40 fixtures and 3 added later) without a model call.*

**Exit criteria**

- A student can ask by voice (EN/FIL) or by chat (EN/FIL) and get a reply that mentions their actual setup.
- The first reply on a step is a guiding question, and answers to predictions are never given.
- The provider can be switched between Gemini and Claude by changing env vars only.
- With airplane mode on, prepared hints appear instead.

---

## Phase 5: Virtual Mode and mode boundaries

**Goal:** the whole experiment can run with virtual materials in Virtual mode, and each mode is clear about where its materials come from. Since P5-13, virtual materials are used only in Virtual mode; Full Kit and Improvised count physical materials and accepted documented substitutes.

- [x] **P5-01** 3D assets: cup, beaker, dropper, extract jar, liquid sources (calamansi, vinegar, water, baking soda, soap). Low-poly GLB, ≤ 300 KB each, original or CC-licensed (record in CREDITS). *Owner:* DD/FE · *Effort:* L · *Originally procedural. Cup and bottle now also have original Blender sources and local GLBs, with the procedural shells retained for Low and fallback; other apparatus remains procedural (BENCH-ART §7).*
- [ ] **P5-01 follow-up** Check the new Cup A pour and GLBs on a physical phone, including AR mat alignment, light and dark camera backgrounds, and performance. The desktop comparison clip and automated results do not establish device performance.
- [x] **P5-02** Liquid color shader/material that animates between the colors in the lesson's color table. *Owner:* FE · *Effort:* M
- [x] **P5-03** WebXR scene: enter AR, place the experiment tray with hit-test, and handle session start/end. *Owner:* FE · *Effort:* M · *Depends:* P0-11
- [x] **P5-04** Marker-mat fallback: anchor the tray to the ArUco mat over the camera feed. *Owner:* FE · *Effort:* M · *Depends:* P0-12 · *`useMatTracking`: worker detection, homography pose and focal length, one-euro smoothing; the tray stands on the mat (drawn smaller to fit the paper since P8-41); "Place by hand" goes back to the manual overlay; e2e with a rendered mat as the fake camera ([spike](spikes/marker.md)).*
- [x] **P5-05** Plain 3D fallback: R3F canvas with orbit controls and the same interactions. *Owner:* FE · *Effort:* S
- [x] **P5-06** Interactions: drag the dropper from a source to a cup, play the pour animation, and get the result from the lesson's result table. *Owner:* FE · *Effort:* M · *Depends:* P5-02 · *Different route: tap a source, then tap a cup (easier on small screens).*
- [x] **P5-07** "Fill the gap" flow: when a required material is missing, offer substitute / add virtual / skip, and place the virtual item next to the real setup. *Owner:* FE · *Effort:* M · *Depends:* P2-11 · *Not offered in Full Kit since P5-10; removed from Improvised in P5-13 (virtual materials are Virtual mode only, and Improvised offers documented substitutes instead).*
- [x] **P5-08** Mixed observations: virtual results count as observations with `source: virtual`, and the assessment does not penalize them. *Owner:* FE · *Effort:* S · *Since P5-13 these come from Virtual mode only.*
- [x] **P5-09** Mode selection screen showing the teacher-allowed modes and the device capabilities ([PRD §8.3](PRD.md#83-mode-selection-logic)). *Owner:* FE · *Effort:* S

### 5B. Mode changes: what each mode asks of the group

Each mode gets its own entry flow, one task at a time.

- [x] **P5-10** Full Kit materials check before the guided lesson. *Owner:* FE · *Effort:* M · *Acceptance:* every required lesson material is confirmed by the group in the lesson's quantity before step 1 (checklist alone is enough; a camera scan is optional and its matches count only when the group accepts them); optional materials never block; Full Kit offers no virtual stand-ins and does not count virtual materials; missing items are named with their quantity; sessions saved before the check start as before. *`features/lesson/kitGate.ts`, `KitCheck`, `kitReady` in the session state; unit, component and e2e tests.*
- [x] **P5-11** Full Kit: clearer missing-item messages, and continue in another mode without restarting. *Owner:* FE · *Effort:* S · *Acceptance:* each unconfirmed required item is named with the quantity needed (and what the camera counted, if fewer), with how to confirm it by hand; nothing says an item is available virtually; the group can continue the same session in Improvised or Virtual only when the lesson, the device and the teacher's assignment allow it, keeping the session ID, its single start event and its progress (step, confirmations, rejected camera matches, safety acknowledgements, predictions, observations, bench); with no alternative, the group stays at the check with next steps (gather and tick the items, ask the teacher, the kit guide). *`progressForMode`, `switchTargets`, the player's `switchMode`; unit, component and e2e tests.*
- [x] **P5-12** Improvised: ask what the group has before the guided lesson, with documented substitutes for missing items. *Owner:* FE/CP · *Effort:* M · *Acceptance:* before step 1 the group confirms its materials by checklist or by accepting camera suggestions (wrong guesses can be rejected); a required item it lacks can be covered only by a substitute from the lesson's catalog list (or, when the lesson has none, the material's general list), rated good for the role, never a hazard or another lesson material, accepted by the group and labelled as a substitute in the lesson quantity, with any recorded safety-pair note; a material with no documented substitute is named as having none and blocks the start; Virtual is offered only when the lesson and the teacher allow it, otherwise the teacher-guided next steps; optional materials never block; older sessions start as before. *`features/lesson/substitutes.ts`, `KitCheck` (Improvised), `substitutes` in the session state, `gap_filled` events with `how: substitute`; unit, component and e2e tests. **Content review needed:** the general substitute lists were written for the Finder, not per lesson (for example, sugar was offered for salt in separating-mixtures); a lesson can narrow them with its catalog `substitutes` entry. Reviewed December 2026: separating-mixtures offers no salt substitute and the starch test no sugar substitute (C-20); a teacher still checks the remaining lists.*
- [x] **P5-13** Remove virtual fill from Full Kit and Improvised; virtual materials only in Virtual mode. *Owner:* FE/CP · *Effort:* M · *Acceptance:* Full Kit counts only confirmed physical equipment; Improvised counts confirmed physical materials or an explicitly accepted documented substitute for that lesson, and offers those substitutes during the steps when an item goes missing; no "Add virtual" control, virtual tag, bench, circuit board, simulated reading or event in a physical mode, and the player refuses them there; Virtual mode is unchanged (bench, circuit board and solver, simulated observations, reaction rules, saved bench state, assessment); older sessions with virtual fills in a physical mode load, keep their saved list and every historical event, show those items as missing (the group confirms them or accepts a substitute) and set simulated readings aside, while switching back to Virtual uses them again; the Finder's Virtual tier starts the lesson in Virtual mode and appears only when the lesson has Virtual and the teacher's assignment allows it; the teacher timeline names substitutes as substitutes and older virtual fills as such. *`virtualForMode`, `restoreProgress`, `withoutVirtualReadings` and `progressForMode` in `session.ts`, `showsBench` in `modes.ts`, `MaterialsPanel` with `SubstitutePicker`, `features/finder/virtualRoute.ts`, `timelineLabelKey`; unit, component and e2e tests.*
- [x] **P5-14** Virtual: the on-screen or AR experiment for groups without materials, with Paper Mode as an option for lessons that support it. *Owner:* FE/CV · *Effort:* L · *Acceptance:* Virtual stays the mode for groups without materials, with its 2D/3D bench and device-appropriate AR unchanged; Paper Mode is offered only inside Virtual (the lesson page's Virtual choice, or a card in an open Virtual session), never as a separate materials mode or a lesson-level link, and only when `VITE_FEATURE_PAPER_MODE` is on, the lesson explicitly supports it (separating-mixtures, which gains a Virtual mode for it, with its own bench since the bench actions work), the lesson has Virtual and the teacher's assignment allows Virtual; it opens inside the same Virtual session with no new session and no change to progress, and every way back returns to that session; old `/lessons/:id/paper` links open the lesson with Virtual and Paper picked, and other sessions or lessons go back to the lesson; print, scan and straighten, user-reviewed recognition, the editable setup, the deterministic setup check and the checklist fallback are unchanged; without the AI service, or after the server reports `AI_PAPER_SETUP` off, the Send button gives way to hand entry; the page says the AR overlay is planned; simple-circuits, its board and solver are untouched. *Since P7-21, Paper Mode is offered at the lesson's setup steps inside the player instead of on a separate page.* *`paperEligible`, `paperPath`, `legacyPaperRedirect` in `features/paper/lessons.ts`, `PaperEntry` and `VirtualPathChoice`, `/play/:sessionId/paper`, `lessonHasBench` and `showsBench` in `modes.ts`; unit and component tests (the flag is off in the e2e build). **Not yet done:** the AR overlay (P7-07) and a real phone, printer and hand-drawing test.*
- [x] **P5-15** Virtual benches follow each lesson step by step, with the right action and its animation in 2D and 3D. *Owner:* FE/CP · *Effort:* L · *Acceptance:* every lesson with Virtual has a bench or the circuit board; each step offers only its own sources, and nothing happens before its step; the bench shows the action as it is done (a stream from a bottle or cup, powder from a spoon, drops from a dropper, one cup poured into another, a balloon put on the bottle, a dish left in the sun), and its buttons say so and offer only the vessels the source goes into; balloon lesson: baking soda is spooned into the balloon, vinegar poured into the bottle, and the balloon sits on the bottle only once attached, then fills; starch test: the samples are poured into their own cups before iodine is dropped in; red cabbage: gathering pours nothing, each liquid on its own step; separating mixtures: water, sand and salt into Cup A (sand settles as a layer), Cup A through the cloth into Cup B (the sand stays), filtrate into a dish, which the sun dries to salt crystals; the circuits lesson keeps its board. *`action`, `from`, `keep`, `into`, `label`, `cover` and reaction `leaves` in the lesson schema; the engine's `pour`; a shallow dish in the bench catalog; unit, component and engine tests that walk every Virtual lesson.*

**Exit criteria**

- Virtual Mode completes the red-cabbage lesson on an ARCore phone (WebXR), on an iPhone or older Android (marker or 3D), and on a laptop (3D).
- In Improvised mode, removing an item during the lesson offers "We have it" and its documented substitutes, never a virtual stand-in; a group that cannot cover it switches to Virtual mode, where the virtual baking soda shows the predicted color.

---

## Phase 6: Assessment and teacher dashboard

**Goal:** process events are recorded, scored, synced, and visible to the teacher.

- [x] **P6-01** Supabase migrations for all tables in [DATA-MODEL §3](DATA-MODEL.md#3-tables-postgres-supabase). *Owner:* BE · *Effort:* M · *Depends:* P0-06
- [x] **P6-02** Custom access token hook that adds `user_role` and `class_id`, plus RLS policies and RLS tests. *Owner:* BE · *Effort:* M · *Depends:* P6-01 · *pgTAP tests in `supabase/tests/` (run with `supabase test db`; not in CI yet).*
- [x] **P6-03** Teacher auth (email) and class creation with a unique 6-character join code. *Owner:* BE/FE · *Effort:* M
- [x] **P6-04** Group join flow: anonymous sign-in → `join_class(code, group_name)` RPC, with a name warning (no full names). *Owner:* BE/FE · *Effort:* M
- [x] **P6-05** Assignment creation: lesson, allowed modes, AI language, hint level, and voice toggle. *Owner:* FE · *Effort:* S
- [x] **P6-06** Event logger for all event types in [ASSESSMENT §3](ASSESSMENT.md#3-events-we-record), written to Dexie and the outbox. *Owner:* FE · *Effort:* M
- [x] **P6-07** Sync service: flush the outbox (online event, focus, interval, Background Sync), idempotent upsert, and backoff. *Owner:* FE/BE · *Effort:* M · *Depends:* P6-06 · *Flushes on online, focus and an interval with exponential backoff and a dead-letter store (outages don't use up attempts, B-93); the service worker queues uploads that fail offline with Workbox Background Sync and replays them when the connection returns.*
- [x] **P6-08** Scoring module (shared TypeScript) for the rubric formulas and stars, with unit tests. Server-side recompute. *Owner:* BE · *Effort:* M · *One module in `supabase/functions/_shared/scoring.ts`, used by the app and by the `score-session` Edge Function.*
- [x] **P6-09** Student summary screen: stars, process feedback per criterion, and a "what you did well" message. *Owner:* FE · *Effort:* S · *Depends:* P6-08
- [x] **P6-10** Dashboard live grid: groups, current step, and status (on track / stuck / safety) via Supabase Realtime. *Owner:* FE · *Effort:* M · *Depends:* P6-07 · *Realtime on `sessions` when a teacher is signed in; demo data otherwise.*
- [x] **P6-11** Dashboard group detail (event timeline) and scores table with per-criterion values. *Owner:* FE · *Effort:* M

**Exit criteria**

- A teacher creates a class, groups join by code, and the teacher watches live progress.
- After the lesson, process scores appear on the dashboard and match the hand-computed scores.
- Events recorded offline appear on the dashboard after reconnecting, with no duplicates.

---

## ✂️ MVP cut-line

Everything **above this line (P0–P6)** is required for Demo Day. Everything below is stretch, quality, or release work.

If time runs short:

- **Cut stretch work in this order:** P7 lesson builder first, then Challenge Mode puzzles, then circuit detection for Improvised Mode, and Paper Mode last.
- **Simplify (don't remove) inside the MVP:**
  - dashboard group detail (P6-11) → a simple list
  - AI second opinion (P4-12) → off
  - Audio clips for languages without a device voice (P4-13, dropped) → text only

**Never cut:** safety checks, offline lesson completion, the AI Lab Guide fallback, P8 device testing, or P9 submission tasks.

Put stretch features behind feature flags (`VITE_FEATURE_PAPER_MODE`, `VITE_FEATURE_CHALLENGE_MODE`, `VITE_FEATURE_LESSON_BUILDER`, `VITE_FEATURE_SECOND_OPINION`, all on by default since P8-331, like the sandbox, physics, WebXR, Hand mode, full-screen camera, Lab Book journal, welcome page and Teacher area flags; the full list and defaults are in `apps/web/src/lib/flagDefaults.ts`) so unfinished work never breaks the demo.

---

## Phase 7: Stretch features

**Goal:** add the features that differentiate LAB-ot most: the circuits module, light gamification and teacher authoring. Paper Mode is a future enhancement (revision 2), now an optional Virtual pathway behind a flag (P5-14). The Challenge Mode design is in [ASSESSMENT §7](ASSESSMENT.md#7-challenge-mode-gamification).

### 7A. Simple circuits module and Paper Mode

> **Circuits built; Paper Mode started behind a flag.** The lesson, the solver and the tap-to-build board ship. Paper Mode centers on chemistry setups (drawn apparatus), like the rest of LAB-ot, and starts with the separating-mixtures lesson; the circuit board and solver stay with the simple-circuits lesson. Behind `VITE_FEATURE_PAPER_MODE`, which defaults to off, students can print the setup sheet, scan and straighten it (P7-02, P7-03), ask for the drawn apparatus to be named, correct the diagram and check the setup (P7-04, P7-05). Since P7-21 they are offered inside a Virtual lesson, at the steps whose setup can be drawn (`do-filter` and `do-evaporate`), with the on-screen bench as the other option. The photo overlay (P7-31), the bench replay (P7-29) and the live overlay on a printed sheet (P7-07) are built but tried only with synthetic photos, and recognition has not been measured on real drawings, so Paper Mode stays optional; its flag is on by default since P8-331, so the demo build shows it.

- [x] **P7-01** Write `lessons/simple-circuits/lesson.json` from [the module doc](modules/simple-circuits.md) (EN/FIL). *Owner:* CP · *Effort:* M · *Improvised (self-report) and Virtual (circuit board) modes; goals closed, open, test, series checked by the solver; bug hunt "Why won't Mia's bulb light?"; mission node unlocked.*
- [x] **P7-02** Printable setup sheet with ArUco corner markers. *Owner:* DD · *Effort:* S · *A4 portrait dot grid with four `ARUCO_MIP_36h12` markers (IDs 0 to 3, 24 mm) defined once in `features/paper/sheet.ts`, which both the renderer and the scanner read. Printed from `/print?sheet=lab-setup` (portrait, 100%) with EN/FIL guidance for drawing apparatus; `scripts/export-print.mjs` also writes `docs/print/lab-setup.svg`. Detector code is vendored from js-aruco2 2.0.0 (MIT, `src/vendor/js-aruco2/`).*
- [x] **P7-03** Page rectification from the corner markers (homography) and cropping. *Owner:* CV · *Effort:* M · *`features/paper/scan.ts`: rear camera or photo picker, all four markers required, least-squares homography from their 16 corners, checks for fit error, page size, convexity and mirroring, then a bilinear warp to the page at 3 px/mm. Failures explain how to reposition the page and offer the setup checklist built from the lesson's materials. Tested with synthetic and browser-rendered photos only; not yet tried on a real phone with a printed sheet.*
- [x] **P7-04** Apparatus recognition: send the rectified image to the vision LLM with a strict JSON schema (apparatus types from the lesson's materials, positions in mm, flow arrows), then validate the response. *Owner:* BE · *Effort:* M · *Depends:* P4-02 · *`kind: "paper_setup"` in the `ai-teacher` Edge Function (same auth, rate limit, adapter and keys; server switch `AI_PAPER_SETUP`, off by default). Sent only when students tap Send after a notice: one straightened sheet (≤ 768 px JPEG), lesson ID and language, nothing else. Setup model and strict validator in `supabase/functions/_shared/paper-setups.ts`, run on the server and again in the app; any invalid reply fills in nothing. Tested with mocked provider replies; not yet run against a live model or real hand drawings.*
- [x] **P7-05** Editable labelled setup that lets the student correct apparatus names and positions, then checks the arrangement against the lesson's setup rules (for example, the funnel sits above the receiving cup). *Owner:* FE · *Effort:* M · *`SetupEditor`: SVG diagram plus an editable list (type, label, box, where each item sits, pours, drawn heat source, add or remove items); unsure items must be reviewed first; hand entry works offline. `setupCheck.ts`: deterministic rules per lesson step (filtering with or without a funnel; evaporating with the lesson's sun-only note), so neither step asks for the other's apparatus. The setup checklist and guided lesson stay available on every failure.*
- [x] **P7-06** MNA DC solver (resistors, sources, switches, simplified LED) with open/short detection, plus unit tests. *Owner:* BE/FE · *Effort:* M · *`features/circuits/mna.ts`: cells with internal resistance, bulbs by power, coins and plastic as test materials, series/parallel detection, and a red LED (1.8 V + 20 Ω, one way only) on the circuit board with backwards, too-little-voltage and too-much-current hints.*
- [x] **P7-07** AR overlay on the paper: apparatus labels, liquid-flow arrows, and setup or safety warnings. *Owner:* FE · *Effort:* M · *Depends:* P7-03 · *Built for the printed sheet only, behind the Paper Mode flag, once a drawing has passed its step's check: `usePaperTracking` and `sheetTrack.ts` follow the sheet's four corner marks (at least three seen) through the existing marker worker with at most 640 px frames about eight times a second, `PaperLive` draws the labels and pour arrows on the page, hides them when the sheet is lost and says how to find it again, and offers the photo view or the on-screen bench when tracking is unavailable. One camera, released on stop, on a new photo and on leaving; nothing stored or sent. A plain page has no marks and is never described as tracked. The pour arrows animate; the lesson's own bench action stays in P7-29. Tested with synthetic poses and mocked workers only: tracking on a real phone and a real printed sheet is not validated (P7-27).*
- [x] **P7-08** Offline netlist builder (tap components on a digital grid). *Owner:* FE · *Effort:* S · *`CircuitBuilder`: keyboard-accessible gaps, bulb glow, current highlight, short warning.*
- [ ] **P7-09** Circuit detector classes (`battery_cell`, `bulb`, `led`, `wire`, `switch`, `foil`, `fruit_cell`) for Improvised Mode, if time allows. *Needs the own dataset (P2-02).* *Owner:* CV · *Effort:* L

**Paper Mode inside lesson steps (P7-21 to P7-32).** Plan: [paper-mode-separating-mixtures](plans/paper-mode-separating-mixtures.md). Paper Mode runs in the lesson player, one setup step at a time, with the on-screen bench always available. Since P7-22 the printed sheet is optional: a plain notebook or scratch-paper page works too.

- [x] **P7-21** Bind Paper Mode setup checks to lesson steps. *Owner:* FE · *Effort:* M · *Depends:* P5-14, P7-05 · *Acceptance:* in a Virtual separating-mixtures session, with `VITE_FEATURE_PAPER_MODE` on and Virtual allowed by the lesson and the session's assignment, only `do-filter` (filter setup) and `do-evaporate` (evaporating setup) offer "Draw it on paper" (picked by default) or "Use the on-screen bench"; the step decides which setup is checked and students never pick it; the paper panel is part of the player, so the session, step and progress stay the same when the group opens it, leaves it or retries; each setup check is saved under its step id with its stage, and a passed check ticks only that step's self-reports, so a filtering result cannot satisfy evaporation; every other step, mode and lesson runs as before; the lesson page only mentions Paper Mode; old `/play/:sessionId/paper` links open the same session's player and old `/lessons/:id/paper` links open the lesson with Virtual picked; builds without the flag drop the panel's chunk. *`paperStageForStep` and `paperStageAt` in `features/paper/lessons.ts`, `features/paper/stepResult.ts`, `PaperPathChoice`, `PaperStep`, `PlayerProgress.paper`, `setPaperUse` and `recordPaperCheck` in `usePlayer`; the separate Paper Mode page, the lesson-page choice and the stage picker are removed. Unit and component tests cover step mapping, the bench fallback, the flag, assignments and session continuity (the e2e build has the flag off).*
- [x] **P7-22** Scratch-paper version of Paper Mode. *Owner:* CV/FE · *Effort:* M · *Depends:* P7-03, P7-21 · *Acceptance:* a drawing on the printed sheet or on plain paper with no printed markers can be scanned from one still photo (camera or chosen photo); the printed markers stay the first and reliable route, and a partly seen sheet still fails instead of being guessed; on plain paper the page edges are found where practical, and when they are unclear the students check the suggested corners or tap the page's four corners on the captured photo; invalid corners are refused with the reason; the page is straightened on the device to the same A4 frame and goes through the same review and check; nothing needs printing or special marks, the camera stream is never uploaded and nothing goes to AI unless the students choose it; a page that cannot be straightened is explained, with retry, marking the corners and the on-screen bench; the scan text in English and Filipino covers both papers and never says a plain page is tracked after the photo. *`features/paper/pageEdges.ts` (`detectPageEdges`, `orderCorners`, `quadProblem`), `scanPhoto` and `straightenPage` in `scan.ts`, `PageCorners.tsx`; the recognition prompt also names plain paper and notebook ruling. Tested with synthetic photos only; real phones, real notebook and scratch paper, lighting and shadows are part of P7-27.*
- [x] **P7-23** Scope recognition to the active step. *Owner:* BE/FE · *Effort:* S · *Depends:* P7-21, P7-04 · *Acceptance:* the `paper_setup` request carries the id of the lesson step the session is on, never a stage the students pick or the AI guesses; the server and the app accept only a step with a drawable setup in that lesson and still refuse any other field; the prompt asks only for that step's apparatus and relations (`do-filter`: cups, cloth, funnel; `do-evaporate`: cups and the shallow dish); other steps' apparatus in a reply is left out with its relations and counted for the students, unknown types and disallowed pours are still rejected; hand entry offers only the step's apparatus; an AI reply never passes the step without student review and the deterministic check; offline, unconfigured, refused or invalid replies keep hand entry and the bench; PRIVACY-AND-SAFETY lists the new field. *`stageForStep`, `stepSpec`, `withoutOtherSteps`, `validateStepSetup` and `parseStepReply` in `supabase/functions/_shared/paper-setups.ts`; tests with mocked provider replies. Needs the Edge Function redeployed; accuracy on real drawings is part of P7-27.*
- [x] **P7-24** Require reviewed, valid setup relations. *Owner:* FE · *Effort:* S · *Depends:* P7-21, P7-23 · *Acceptance:* the editor and the setup check use the lesson step the session is on, with no stage picker; students can fix names, positions, where items sit and pour arrows (including turning one round), add a missed item allowed in the step, remove a false detection, and must review every unsure AI item before checking; every required rule is grounded in the lesson: filtering needs the cloth over the receiving cup or lining a funnel resting in it, a pour from the other cup into it, and the cloth above the receiving cup, with no bypass or reversed pour; evaporating needs the shallow dish and a pour from a cup into it, no pour out of it, no drawn flame or stove, and keeps the sun-only note; the funnel stays optional and only gives a tip; another step's apparatus fails; a check passes only when every required rule passes; a failed check lists what to fix, returns to editing, never shows the correct state and takes back a previous paper pass; hand editing works offline. *`checkSetup(lessonId, stepId, setup)` returns the checks and whether they passed; `reverseFlow` in `setupEdit.ts`; unit and component tests.*
- [x] **P7-25** Gate Virtual steps on setup completion. *Owner:* FE · *Effort:* S · *Depends:* P7-21, P7-24 · *Acceptance:* on the paper path, the deterministic setup check answers the step's self-reports and "Check my step" and Next stay shut until it passes, with the safety acknowledgements and other step rules unchanged; pass or fail is saved per step in the session's optional `paper` field together with the checked setup and worked out again on load, so a failed, unreviewed, missing, stale or moved result keeps the step shut after navigation, a refresh or an old link; editing the setup, starting a new draft or scanning a new page forgets the result; the bench fallback stays in the same session and step and uses the normal checks, and choosing it is not a pass; teacher restrictions and physical modes keep the normal step; older sessions load with no result. *`paperPassed`, `withPaperCheck(…, setup)`, `withoutPaperCheck` in `stepResult.ts`; `paper`, `recordPaperCheck`, `invalidatePaperCheck` and the `next()` guard in `usePlayer`; tests in `paperGate.test.tsx`, `paperVirtual.test.tsx` and `PlayerPage.paper.test.tsx`.*
- [x] **P7-26** End-to-end test of Paper Mode in a lesson. *Owner:* FE · *Effort:* S · *Depends:* P7-21 · *Acceptance:* in the Paper Mode e2e build, a Virtual separating-mixtures session reaches `do-filter`, sees the paper panel, enters a correct setup by hand, passes the setup check and "Check my step", and at `do-evaporate` switches to the bench and back without losing the step; runs on all three viewports. *Done:* `e2e/paper.e2e.ts` (3 tests) passes on desktop, tablet and phone locally; the phone run needed a longer wait for the lazily loaded bench on a loaded machine. Checklist for P7-27 is in TESTING-AND-EVALUATION §1.4.0.
- [ ] **P7-27** Real-device test of Paper Mode, including a low-end phone. *Owner:* CV · *Effort:* S · *Depends:* P7-21 · *Acceptance:* on at least one low-end Android phone and one other phone, with a printed sheet, a plain notebook page and scratch paper, and real hand drawings of both steps, the scan success rate (and, on plain paper, how often the edges are found without tapping corners), time to straighten the page, memory use and recognition accuracy are recorded in TESTING-AND-EVALUATION; each failure found is filed in BUGFIX-LOG.
- [ ] **P7-28** A second Paper Mode lesson. *Owner:* CP/FE · *Effort:* M · *Depends:* P7-21, P7-23 · *Acceptance:* one more chemistry lesson, agreed by the team, gets a setup model in `PAPER_SETUPS`, step-bound rules in `setupCheck.ts`, its id in `PAPER_LESSON_IDS`, EN and FIL step hints, and tests; its steps without a drawable setup keep the regular Virtual bench.
- [x] **P7-29** Rebuild a passed drawing on the bench. *Owner:* FE · *Effort:* M · *Depends:* P7-21, P5-15 · *Acceptance:* after a passed check, the step's bench shows the equipment the drawing named (cups, cloth, funnel or dish) and plays the step's own pour from the reaction engine, in 2D and 3D; nothing is replayed for a failed check; the bench contents saved with the session match what the on-screen step leaves. *`benchPlan` in `features/paper/benchReplay.ts` (the lesson's own sources for the step, only while `paperPassed`), `PaperReplay` and the "Show it on the bench" button in the player; the bench keeps its layout and says it simulates the checked drawing; the engine's `evaporate` effect now shows rising vapour in 2D (still picture with reduced motion); 3D shows the dish and crystals but no vapour yet. Tests: `benchReplay.test.ts`, `PlayerPage.paper.test.tsx`, `items2d.vapor.test.tsx`; the physical depiction of filtering and evaporating needs a teacher's look.*
- [ ] **P7-30** Paper setup results for the teacher. *Owner:* BE/FE · *Effort:* S · *Depends:* P7-21 · *Acceptance:* each setup check of a drawing is logged as a process event with the step, the stage and pass or fail only (no image); the server's event type constraint accepts it; the group detail shows it; the score does not change.
- [x] **P7-31** Overlay animations on scratch scans. *Owner:* FE/CV · *Effort:* M · *Depends:* P7-22, P7-24, P7-29 · *Acceptance:* after a plain page is photographed and straightened and the step's setup passes, labels, flow arrows and a short pour animation are drawn on the straightened photo in page millimetres; shown only for the active step's passed setup and cleared when the setup is edited, the page is retaken or the step changes; the text says it is a photo and not live tracking and, if the page moved, asks for a new photo or the on-screen bench; the image and overlay stay on the device unless the students choose Send; a failed or unreviewed setup never shows it or opens Next. *`PaperOverlay` (canvas of the straightened page plus an SVG in page millimetres, dashed pour arrows that stand still with reduced motion) in `PaperStep`, shown only while `passed` and cleared by an edit or a new photo; tests in `PaperOverlay.test.tsx` and `PaperStep.overlay.test.tsx`, with alignment checked on a synthetic skewed photo. Synthetic photos only: real notebook paper and phones are part of P7-27.*
- [x] **P7-32** Harden the step-bound setup state. *Owner:* FE · *Effort:* S · *Depends:* P7-21 to P7-25 · *Acceptance:* the lesson list for Paper Mode comes from `PAPER_SETUPS`; the shared sheet size and the app's sheet size are tested equal; every setup rule has English and Filipino text; the rest of the audit found no defects; stale Paper Mode wording in the docs is corrected.

### 7B. Challenge Mode

- [x] **P7-10** Stars display and award animations, driven by the scoring module. *Owner:* FE · *Effort:* S · *Depends:* P6-08
- [x] **P7-11** Class goals with a shared progress bar (`class_goals` table). *Owner:* FE/BE · *Effort:* S · *Local lantern goal offline; `class_goal_progress()` RPC and the teacher goal form online.*
- [x] **P7-12** "Fix the broken setup" puzzle: a lesson variant with one planted error. *Owner:* CP/FE · *Effort:* M · *Bug hunts in each lesson's `challenges[]`.*
- [x] **P7-13** Mission path UI (lessons unlock in order). *Owner:* FE · *Effort:* S · *`lessons/missions.json`: a branching path with "coming soon" nodes.*
- [x] **P7-18** Limited Kit Challenge: a weekly kit dealt from the Finder (find the experiment, spot the hazard, pick a substitute). *Owner:* FE/CP · *Effort:* M · *`features/challenge/kit.ts`, `/kit`; answers checked against the Finder over 30 weeks in tests.*
- [x] **P7-19** Never Mix mini-game and Safety Steward medal from `lessons/hazards.json`. *Owner:* FE/CP · *Effort:* S
- [x] **P7-20** Fair quests and one-unit lantern: quests count work after acceptance; the summary includes the quest bonus. *Owner:* FE · *Effort:* S

### 7C. Teacher tools

- [x] **P7-14** Common-mistakes and most-asked-questions summary on the dashboard. *Owner:* FE · *Effort:* S
- [x] **P7-15** Competency coverage view and CSV export. *Owner:* FE · *Effort:* S
- [x] **P7-16** Lesson duplication and editing of text, materials, and AI options (form-based builder v0). *Owner:* FE · *Effort:* L · *`/builder` behind `VITE_FEATURE_LESSON_BUILDER`: text, timing, AI options and materials (rename, amount, required, add library items, remove unused ones). Checks and safety notes stay as in the original; saving rejects unknown items, dangling references and never-mix pairs.*
- [x] **P7-17** Printable low-cost kit guide generated from the lesson's `kitGuide` (PDF/print CSS). *Owner:* FE/CP · *Effort:* S · *`/lessons/:id/kit`.*

**Exit criteria**

- (7A) A battery-switch-bulb circuit built on the board lights up, and a short circuit is flagged. (Hand-drawn recognition belongs to the future Paper Mode; the printed setup sheet, page scan, recognition, correction and setup check exist behind `VITE_FEATURE_PAPER_MODE`.)
- (7B/7C) Each delivered feature works behind its flag, and disabling the flag hides it cleanly.

---

## Phase 8: Quality, accuracy, and polish

**Goal:** prove the app works reliably on real devices and measure it against the targets in the PRD.

- [ ] **P8-01** CV evaluation on the held-out test set and live field tests. Record the results in `docs/results/cv.md`. *Owner:* CV · *Effort:* M
- [ ] **P8-02** Color-reading evaluation (90 readings: 3 lights × 2 phones × 3 repeats × 5 solutions, subsampled as needed). *Owner:* CV · *Effort:* M
- [ ] **P8-03** Step-verification evaluation (30 scripted setups, with 100% of safety errors caught). *Owner:* CV/CP · *Effort:* M
- [ ] **P8-04** AI Lab Guide evaluation: grounding, Socratic compliance, red-team, and language ratings on both providers. *Owner:* BE/CP · *Effort:* M · *Depends:* P4-14
- [ ] **P8-05** Device matrix test pass ([TESTING §2](TESTING-AND-EVALUATION.md#2-device-test-matrix)), with bugs filed. *Owner:* all · *Effort:* M
- [x] **P8-06** Playwright end-to-end tests with a fake camera video for the main flow. *Owner:* FE · *Effort:* M · *33 cases at first, 42 now, across three Chromium profiles (126 executions), including a synthetic-camera Finder scan, a printed-mat camera, the 2D and 3D benches, tipping, solo-mode AI against a mock provider and the adult check, under the production CSP; service workers are blocked.*
- [ ] **P8-07** Performance pass: bundle splitting, lazy-load the 3D/AR and OpenCV code, model caching, Lighthouse. *Owner:* FE · *Effort:* M · *Partly done: vendor chunks, lazy routes and a lazy 3D bench (player chunk 1.1 MB → 48 kB), model caching, only the used ONNX runtime binary deployed (−62 MB), the second language loaded on demand, WebGL probed on demand; local Lighthouse (mobile, simulated): home performance 46 → 79, accessibility and best practices 100 ([TESTING §1.5](TESTING-AND-EVALUATION.md#15-build-and-start-up-size-revision-3-5-december-2026)). Lighthouse on a real phone is left.*
- [x] **P8-08** Accessibility pass: contrast, focus order, labels, reduced motion, and text size. *Owner:* DD/FE · *Effort:* S · *axe on nine pages (unit) plus colour contrast in e2e; focus-trapped sheets; reduced motion honoured.*
- [ ] **P8-09** Usability test with 5–8 groups (or volunteer stand-ins), then fix the top issues. *Owner:* CP/DD · *Effort:* M
- [x] **P8-10** Security check: no secrets in the bundle, RLS tests, rate limits, and CSP headers. *Owner:* BE · *Effort:* S · *Build secret scan passed in CI; the pgTAP RLS tests run in CI's `database` job since 7 December 2026 (P8-80, `supabase db start` + `supabase test db`). Per-group AI rate limit and CSP configuration exist. Executed: [CI run 47787163946](https://github.com/Mist10148/LAB-ot/actions/runs/47787163946) on commit `e6a3b7a`, `database` job: `rls.test.sql`, `ai_solo.test.sql` and `learner.test.sql`, 40 pgTAP tests, PASS (checked 8 December 2026, P8-162). Later pushes could not run CI: Actions stopped starting jobs on 7 December (billing).*
- [ ] **P8-11** Bug bash and fixes. Freeze new features after this. *Owner:* all · *Effort:* M · *Partly done: seven code audits found and fixed 186 logged issues ([BUGFIX-LOG](BUGFIX-LOG.md), B-01 to B-166 and C-01 to C-20); a bug bash on real devices is left.*
- [x] **P8-12** WebGL detection: `webgl` (WebGL 2, which three.js needs) and `webglVersion` in the capabilities, shown in Settings. *Owner:* FE · *Effort:* S · *Plan: [bench modes](plans/bench-modes-graphics-ar.md)*
- [x] **P8-13** Shared bench module and controls so the 2D and 3D benches can't drift. *Owner:* FE · *Effort:* S
- [x] **P8-14** Interactive 2D bench (SVG): drag-and-tilt pour, tap-to-pour, colour fade, balloon, keyboard parity. *Owner:* FE · *Effort:* M
- [x] **P8-15** Bench view setting (Auto/2D/3D) and a 2D/3D toggle on the bench. *Owner:* FE · *Effort:* S
- [x] **P8-16** Runtime fallback to 2D on render errors, chunk failures, canvas failures and WebGL context loss. *Owner:* FE · *Effort:* S
- [x] **P8-17** Settings v2: graphics, bench view and interaction mode, with migration. *Owner:* FE · *Effort:* S
- [x] **P8-18** `resolveGraphics`: Auto tier from the device, stepping down on low frame rate. *Owner:* FE · *Effort:* S
- [x] **P8-19** Apply graphics in the 3D bench (pixel ratio, antialias, demand frames, materials, segments, labels). *Owner:* FE · *Effort:* M
- [x] **P8-20** Graphics section in Settings (presets, advanced toggles, bench view, "Auto chose"). *Owner:* FE · *Effort:* S
- [x] **P8-21** Gesture maths: pinch, twist, clamping, tap-versus-drag, tilt-to-pour. *Owner:* FE · *Effort:* S
- [x] **P8-22** Interaction mode setting: Direct, Buttons only, View only. *Owner:* FE · *Effort:* S
- [x] **P8-23** Direct manipulation in 3D, camera overlay and AR: drag-and-tilt pour, pinch/twist/drag the tray. *Owner:* FE · *Effort:* L
- [x] **P8-24** "Move tray" and "Reset size/rotation" in AR. *Owner:* FE · *Effort:* S

- [x] **P8-25** Bench art style guide and one example drawing per item type ([BENCH-ART](BENCH-ART.md)). *Owner:* DD · *Effort:* S · *Plan: [bench art](plans/bench-art-step1.md); examples in `docs/images/bench/examples/` (`npm run bench:examples`).*
- [x] **P8-26** Item catalog in real millimetres and profile maths (volume ↔ height, meniscus), shared by 2D and 3D. *Owner:* FE · *Effort:* M
- [x] **P8-27** Liquid colour table with sources and text names, plus a colour-blind check. *Owner:* FE/DD · *Effort:* S
- [x] **P8-28** Reaction engine and the lesson `virtual` block: the engine alone decides what a mix makes. *Owner:* FE/CP · *Effort:* M
- [x] **P8-29** Shared interaction module: pour zones, tilt threshold, levels and overflow, collisions, timing. *Owner:* FE · *Effort:* M
- [x] **P8-30** Lesson player on the engine, with the bench contents saved in the session. *Owner:* FE · *Effort:* S
- [x] **P8-31** 3D items from lathe profiles, glass per preset and a fixed draw order. *Owner:* FE · *Effort:* M
- [x] **P8-32** 3D liquid: inset, meniscus, level from volume, level when tilted. *Owner:* FE · *Effort:* M
- [x] **P8-33** Studio lighting without HDRI files, neutral tone mapping, AR light estimation. *Owner:* FE · *Effort:* S
- [x] **P8-34** Contact shadows (baked on Low) and a real lab tray. *Owner:* FE · *Effort:* S
- [x] **P8-35** 3D effects from engine events: tapered stream, bubbles, fizz, precipitate, balloon. *Owner:* FE · *Effort:* M
- [x] **P8-36** Picking polish, Inter label pills and real-size items in AR. *Owner:* FE · *Effort:* S
- [x] **P8-37** 2D items as layered SVG from the same profiles, with shadows, a tray and label pills. *Owner:* FE/DD · *Effort:* M
- [x] **P8-38** 2D animations from engine events, reduced motion respected. *Owner:* FE · *Effort:* S
- [x] **P8-39** Developer bench gallery, bench screenshots and the visual review loop. *Owner:* FE/DD · *Effort:* M · *`/dev/bench-gallery` (dev builds only), `screenshots.mjs --bench`; 8 rounds for the 3D bench, 3 for 2D, 7 for the gallery ([BENCH-ART §12](BENCH-ART.md#12-checks-and-results)).*
- [x] **P8-40** Visual-regression snapshots and frame-rate checks on Low. *Owner:* FE · *Effort:* S · *`npm run test:visual`: 20 gallery snapshots per platform (12 at first, three more for the motion section, five for the physics detail levels); Low 47 fps with the CPU slowed 4× (local, not CI).*

**Bench follow-ups (December 2026)**

- [x] **P8-41** Mat fit: on the printed mat the bench is drawn smaller by one uniform factor (≥ 0.5) so the cups stand on the printed circles and the sources along the near edge; "Shown at N% size to fit the mat"; Settings → Graphics → Fit bench to mat. *Owner:* FE · *Effort:* M · *`matFit.ts` and tests (every lesson with a bench fits, cups within 1 mm, scale ≥ 0.5); `mat.e2e.ts` checks every item is inside the mat in the camera image ([BENCH-ART §7](BENCH-ART.md#7-real-objects)). Real-phone check left: "bench fits the mat at arm's length" ([spike](spikes/marker.md)).*
- [x] **P8-42** Starch test with iodine (Grade 5–7): rice, kamote, plain and sugar water with diluted povidone-iodine; four cups start filled on the virtual bench; the engine fades starch to blue-black. *Owner:* CP/FE · *Effort:* M · *`lessons/starch-iodine-test`, catalog entry 27, three new materials, `sugar_water` liquid; chalk, iodine and iodine–starch no longer reference only; engine and e2e tests ([module](modules/starch-iodine-test.md)). Left for people: a teacher checks the science and safety text, and a native speaker writes the Filipino ([FIL-REVIEW](FIL-REVIEW.md)). One bug hunt ("Why didn't Lea's rice water turn blue-black?"); on the Kitchen Chemistry mission path after the balloon, with its bug hunt (December 2026).*
- [x] **P8-43** Wobble and tip without a physics library: a fast drag over a standing vessel wobbles it (≥ 500 mm/s) or tips it (≥ 1500 mm/s) with an eased fall; the rules engine spills and refuses pours into a tipped vessel; "Stand it up" by tap, click or keyboard button sets it back; reduced motion snaps. *Owner:* FE · *Effort:* M · *`motion.ts` (thresholds, speed, spill share from shape, poses, lying place), `tip`/`standUp` in `reactions.ts`, both benches through `PourDrag`; unit tests, a 2D/3D knock parity test, e2e (fast swipe tips, Stand up restores); gallery "motion" section ([BENCH-ART §9](BENCH-ART.md#9-interaction-feel)). No @react-three/rapier (about 2 MB).*

**Real physics and model detail (December 2026)** ([plan](plans/bench-physics.md))

- [x] **P8-48** Plan: physics backends, libraries, device check, model detail, real values with sources. *Owner:* FE · *Effort:* S
- [x] **P8-49** `VITE_FEATURE_PHYSICS` flag, settings v3 (Model detail, Physics style, device check), migration, English and Filipino strings. *Owner:* FE · *Effort:* S
- [x] **P8-50** Physics backend interface and the simple backend (Quirky = today's `motion.ts`), wired behind `useBenchPour`. *Owner:* FE · *Effort:* M
- [x] **P8-51** Physical model: masses from catalog shells and liquid volume, fill-dependent centre of mass, material pairs, tipping angle. *Owner:* FE · *Effort:* M
- [x] **P8-52** 2D engine (planck.js) backend, hand-stepped tests. *Owner:* FE · *Effort:* M
- [x] **P8-53** 2D bench on the backend: driver, poses, depth rows as collision categories. *Owner:* FE · *Effort:* M
- [x] **P8-54** Rapier 3D backend, hand-stepped tests. *Owner:* FE · *Effort:* M
- [x] **P8-55** 3D bench on the backend: driver, render on demand, AR. *Owner:* FE · *Effort:* M
- [x] **P8-56** Model detail in 3D: Low-poly, Mid-poly, High-poly (realistic), AR glass. *Owner:* FE · *Effort:* M
- [x] **P8-57** Model detail in 2D. *Owner:* FE/DD · *Effort:* S
- [x] **P8-58** Device hints, benchmark, `chooseBenchQuality`, step-down, Settings UI. *Owner:* FE · *Effort:* M
- [x] **P8-59** Live backend switching that keeps positions and the tipped state. *Owner:* FE · *Effort:* S
- [x] **P8-60** Visual snapshots per detail level; slowed-CPU Auto check. *Owner:* FE · *Effort:* S
- [x] **P8-61** Docs: ARCHITECTURE §7, BENCH-ART, motion.ts header, CREDITS. *Owner:* FE · *Effort:* S
- [x] **P8-62** Turn `VITE_FEATURE_PHYSICS` on by default once every check passes. *Owner:* FE · *Effort:* S · *CI, the e2e suite with physics on (114 executions) and the visual suite with Linux snapshots pass. Real-phone check left: a flick and Stand it up on the demo phone, and what Auto picks there.*

**Using LAB-ot without a teacher (solo mode, December 2026)**

- [x] **P8-44** Live AI Lab Guide in solo mode: devices with no class are solo callers with stricter limits (4/min, 40/day per device, 200/day per salted network hash, optional service cap), never the escalation model; usage row before the provider call; same prompt, validation, ladder and image cap; kind limit message with a prepared hint. *Owner:* BE/FE · *Effort:* M · *`access.ts`, `image.ts`, migration `20261211000000_ai_solo.sql`, `AI_SOLO_MODE` (default on); unit tests, 3 solo red-team prompts, pgTAP `ai_solo.test.sql` (passed in CI's `database` job, run 47787163946, P8-162), e2e with a mock provider ([AI-LAB-GUIDE §9.1](AI-LAB-GUIDE.md#91-solo-mode-a-student-with-no-class)).*
- [x] **P8-45** Voice in solo mode: device Voice switch (assignments still decide push-to-talk in a class), read-aloud in the reply language, a one-time note when the phone has no voice for the language. *Owner:* FE · *Effort:* S · *`voice.ts`, `useReadAloud`; unit tests. Real-phone check left: Filipino TTS and push-to-talk.*
- [x] **P8-46** Gamification in solo mode: works offline with no class; a personal weekly lantern ("Light 10 stars this week") with no class or teacher wording; joining a class keeps progress and never double-counts it. *Owner:* FE · *Effort:* S · *`weekStars`, `ClassGoal` solo branch; unit tests.*
- [x] **P8-47** Safety with no teacher: S2 lessons ask once "Is an adult with you?"; Yes marks adult steps, No suggests S1 lessons; S3 stays impossible. *Owner:* FE · *Effort:* S · *`adult.ts`; unit and e2e tests ([PRIVACY-AND-SAFETY §2.5](PRIVACY-AND-SAFETY.md#25-using-lab-ot-without-a-teacher-solo-mode)).*

**Sandbox mode (December 2026)** ([plan](plans/sandbox-mode.md))

- [x] **P8-63** Sandbox plan, task IDs and the `VITE_FEATURE_SANDBOX` flag (off by default until every check passes). *Owner:* FE · *Effort:* S · *`docs/plans/sandbox-mode.md`, `lib/flags.ts`, `vite-env.d.ts`, `.env.example`.*
- [x] **P8-64** Sandbox reaction table: one free-play `LessonVirtual` from the union of the lessons' `virtual` reactions, sources for every pourable material, every lesson's colour table; an unknown mix shows "Nothing visible happens", never an invented reaction. *Owner:* FE · *Effort:* M · *`features/sandbox/table.ts`; a conflict test (two lessons may not disagree).*
- [x] **P8-65** Hazard gate: before two liquids meet, `checkCombos` on `hazards.json`; a dangerous pair is blocked in Virtual and gets a stop warning with the reason in Real lab. *Owner:* FE · *Effort:* S · *`features/sandbox/hazardGate.ts`; a test for every pair, `category:acid` expanded.*
- [x] **P8-66** Material shelf (every virtual material, containers and the never-mix household chemicals; search in English and Filipino) and material cards built only from `materials.json`, `almanac.json`, lesson and catalog data. *Owner:* FE/CP · *Effort:* M · *`features/sandbox/shelf.ts`, `card.ts`, `MaterialCard.tsx`.*
- [x] **P8-67** Shared bench model (PlayerPage and the sandbox build bench vessels and sources the same way) and the Virtual sandbox page: put on bench, pour, mix, knock over, stand up, clear, with no steps. *Owner:* FE · *Effort:* M · *`features/virtual/benchModel.ts`, `pages/SandboxPage.tsx`.*
- [x] **P8-68** Entry on Home and Lessons, the sandbox picker (Virtual, Real lab, Mixed; Paper Mode under Virtual when its flag is on) and the adult check for S2 materials. *Owner:* FE · *Effort:* S · *`pages/SandboxStartPage.tsx`, router (route dropped from the build when the flag is off).*
- [x] **P8-69** Shared inventory scan (the Finder uses it too) and the Real-lab sandbox: scan, correct the list, report what the group did with buttons; the app says what the lesson data expects and never claims to have seen it. *Owner:* FE/CV · *Effort:* M · *`features/finder/useInventoryScan.ts`, `features/sandbox/RealLab.tsx`.*
- [x] **P8-70** Mixed sandbox: scanned items marked "You have this" on the shelf, the rest virtual; real actions logged next to virtual pours. *Owner:* FE · *Effort:* S · *Free play only: lessons still keep virtual items out of physical setups (P5-13).*
- [x] **P8-71** Action log and `guessExperiment(actions) → { experimentId, confidence, nextStep }`: pure, on the device, suggests only at confidence ≥ 0.6 with a 0.15 lead and two pours. *Owner:* FE · *Effort:* M · *`features/sandbox/log.ts`, `guess.ts`; scripted logs for no guess, wrong guess and confident guess.*
- [x] **P8-72** The guide's gentle prompt: hint, next step, start the guided lesson, not now, don't ask again (session). *Owner:* FE · *Effort:* S · *`features/sandbox/SandboxGuide.tsx`.*
- [x] **P8-73** AI Lab Guide context for the sandbox: the matched experiment and a short `sandboxLog` (≤ 20 lines), validated on the server; same limits, prompt rules and safety filter; offline hints without network. *Owner:* FE/BE · *Effort:* S · *`features/ai/context.ts`, `supabase/functions/ai-teacher/prompt.ts`.*
- [x] **P8-74** Sandbox sessions saved in Dexie and synced like other sessions; `sandbox_explored` and `sandbox_found` events with their migration. *Owner:* FE/BE · *Effort:* S · *`features/sandbox/session.ts`, `20261213000000_sandbox_events.sql`.*
- [x] **P8-75** LAB-ot points for sandbox time (awarded once) and the Curious scientist medal (1/3/5 experiments found); no right-or-wrong scoring. *Owner:* FE · *Effort:* S · *`challenge/progress.ts`.*
- [x] **P8-76** Teacher dashboard: "explored: …; found: …" for a group's sandbox sessions. *Owner:* FE · *Effort:* S · *`features/dashboard/aggregate.ts`.*
- [x] **P8-77** English and Filipino strings for the sandbox; the new Filipino lines listed in FIL-REVIEW. *Owner:* FE · *Effort:* S · *`sandbox.*` keys; key-parity test.*
- [x] **P8-78** E2E: Virtual sandbox mix and guide suggestion, a dangerous pair blocked, Real lab with the fake camera, Paper Mode entry with its flag on. *Owner:* FE · *Effort:* M · *`e2e/sandbox.e2e.ts`, `e2e/sandbox-camera.e2e.ts` against a third preview build with the sandbox and Paper Mode flags on (port 4175); 12 executions pass. No gallery snapshot for the sandbox: the bench it draws is the lessons' bench, already in the gallery.*
- [x] **P8-79** Docs for the sandbox: ARCHITECTURE, AI-LAB-GUIDE, PRIVACY-AND-SAFETY, PRD and README. *Owner:* FE · *Effort:* S

#### Seventh audit, liquid tilt, scanning accuracy and learner accounts (December 2026)

- [x] **P8-80** Seventh audit: B-161 and B-163 to B-165 fixed with regression tests, doc counts and flags brought in line with the code, and a CI `database` job that runs the pgTAP RLS tests (closes the execution gap in P8-10). *Owner:* FE/BE · *Effort:* S
- [x] **P8-81** Level liquid surface: `features/bench/tilt.ts` slices the inside and keeps the liquid's surface level as a vessel leans; the tipping angle counts it. *Owner:* FE · *Effort:* M · *Plan: [bench physics §11](plans/bench-physics.md#11-level-liquid-surface-and-spill-from-real-geometry-p8-81-to-p8-86)*
- [x] **P8-82** Spill from real geometry: a knocked vessel rests on its outline's hull edge under its centre of mass and keeps what lies below its rim there; Quirky and Realistic share it. *Owner:* FE · *Effort:* S
- [x] **P8-83** Rapier 3D moves an awake leaning vessel's centre of mass per degree, without waking a sleeping one. *Owner:* FE · *Effort:* S
- [x] **P8-84** planck 2D does the same. *Owner:* FE · *Effort:* S
- [x] **P8-85** Plan §11 with the numbers table; ARCHITECTURE and BENCH-ART updated. *Owner:* FE · *Effort:* S
- [x] **P8-86** Visual and e2e checks with the new spill. *Owner:* FE · *Effort:* S
- [x] **P8-87** Scan accuracy plan. *Owner:* FE · *Effort:* S · *Plan: [scan accuracy](plans/scan-accuracy.md)*
- [x] **P8-88** Per-class thresholds and confirm rules in `detection/thresholds.json`: stricter for look-alikes, looser for hazards. *Owner:* FE · *Effort:* S
- [x] **P8-89** Cross-model fusion (`fusion.ts`, `equivalence.json`) replaces the beaker-over-cup rule. *Owner:* FE · *Effort:* M
- [x] **P8-90** Tracker: one id per item across frames and pans; live counts for lessons, whole-scan counts for the Finder; look-alike questions. *Owner:* FE · *Effort:* M
- [x] **P8-91** Scan context: Full Kit, Improvised, sandbox and Finder; the lesson's materials expected; lab model every frame where affordable. *Owner:* FE · *Effort:* S
- [x] **P8-92** Tiles on fast devices (one 2×2 tile per frame, cut boxes dropped). *Owner:* FE · *Effort:* S
- [x] **P8-93** Size from the mat or the new size card (ID 8, on /print). *Owner:* FE · *Effort:* M
- [x] **P8-94** Inventory UI: "× n" with − / +, "Is this a beaker or a cup?", Scan once (B-162). *Owner:* FE · *Effort:* S
- [x] **P8-95** Lesson, Finder and sandbox scans use the context-aware scan; answers logged in lessons. *Owner:* FE · *Effort:* S
- [x] **P8-96** Evaluation: `ml/eval_dump.py`, `ml/make_eval_sets.py`, `apps/web/scripts/eval-scan.ts`; before/after results in [TESTING §2.2](TESTING-AND-EVALUATION.md). *Owner:* FE/ML · *Effort:* M · *Dataset numbers, not classroom results.*
- [x] **P8-97** [Classroom photo protocol](../ml/CLASSROOM-PHOTO-PROTOCOL.md). *Owner:* ML · *Effort:* S
- [x] **P8-98** E2E: three beakers under a drifting, shaking camera count 3 (`scan-multi.e2e.ts`); frame time on two emulated Android profiles. *Owner:* FE · *Effort:* S · *Real-phone figures still from TESTING §2.1. Known limit: a slow phone and a fast pan can over-count look-alikes (TESTING §2.2).*
- [x] **P8-99** Docs: COMPUTER-VISION, TESTING, EXPERIMENT-FINDER, PRIVACY-AND-SAFETY, README, CREDITS. *Owner:* FE · *Effort:* S
- [x] **P8-100** Optional learner accounts plan. *Owner:* FE/BE · *Effort:* S · *Plan: [student accounts](plans/student-accounts.md)*
- [x] **P8-101** Migration: `learners`, the `learner` role in the token hook, no teacher profile for a learner, `join_class` for learners, `quest_chosen`. *Owner:* BE · *Effort:* S
- [x] **P8-102** pgTAP tests for learners (`supabase/tests/learner.test.sql`, run by the CI `database` job). *Owner:* BE · *Effort:* S
- [x] **P8-103** `delete-account` Edge Function. *Owner:* BE · *Effort:* S
- [x] **P8-104** Learner sign-up in place, password after the email link, sign-in, sign-out; teacher and learner accounts kept apart. *Owner:* FE · *Effort:* M
- [x] **P8-105** Owners on sessions and queued rows; the learner sync gate. *Owner:* FE · *Effort:* S
- [x] **P8-106** Holder sessions for games, the kit, bug hunts and quest choices. *Owner:* FE · *Effort:* S
- [x] **P8-107** Restore and merge by client UUID. *Owner:* FE · *Effort:* M
- [x] **P8-108** Adoption of the phone's earlier progress on sign-up. *Owner:* FE · *Effort:* S
- [x] **P8-109** Settings v4: the account offer's 7-day "Not now". *Owner:* FE · *Effort:* S
- [x] **P8-110** "Save your progress?" card and Settings → Account, in English and Filipino. *Owner:* FE · *Effort:* M
- [x] **P8-111** E2E: no backend, then sign-up in place and restore on a fresh profile against the mock project. *Owner:* FE · *Effort:* S
- [x] **P8-112** Docs: PRIVACY-AND-SAFETY, DATA-MODEL, README, Supabase README, FIL-REVIEW. *Owner:* FE · *Effort:* S · *Real Supabase check left: email confirmation and the hook on the hosted project.*
- [x] **P8-113** Checks and docs after the tilt, scanning and accounts work: the local store learns its owner from a small module instead of auth (no Supabase client on start-up), Settings asks a backend flag, and the test counts and fix totals in the docs. *Owner:* FE · *Effort:* S · *Commits `500d7f3`, `d1e5500`; this line was missing until P8-162.*

#### Sandbox on, nothing through the tray, detection consistency and training data (December 2026)

- [x] **P8-114** Sandbox mode on by default: one list of flag defaults (`lib/flagDefaults.ts`) for the app and the build plugin, so an unset flag means its default in the router too (B-168); `.env.example`, docs. *Owner:* FE · *Effort:* S · *Real-device checks in [the sandbox plan](plans/sandbox-mode.md) are still for people.*
- [x] **P8-115** Checks: flag tests (unset → on, `false` → off), `npm run check:flags` in CI (the default build has the sandbox chunks, `false` has none), the sandbox e2e tests against the default build. *Owner:* FE · *Effort:* S
- [x] **P8-116** Plan: "nothing passes through the tray" ([bench-physics §12](plans/bench-physics.md)): six causes, each shown by a failing test first. *Owner:* FE · *Effort:* S
- [x] **P8-117** `bench/restPose.ts`: the base edge, lift, resting angle, level liquid section (2D) and surface ring (3D), mouth and lowest drawn point, pure and tested. *Owner:* FE · *Effort:* M
- [x] **P8-118** Quirky: a knocked vessel turns about its real base edge to its real resting angle and rests on the tray; a wobble sways about the right edge (B-170, B-171). *Owner:* FE · *Effort:* S
- [x] **P8-119** 3D liquid with a level surface: a world-space clipping plane and a cap (B-173). *Owner:* FE · *Effort:* M
- [x] **P8-120** 2D: the vessel on the tray line, a level liquid and the spill on the tray (B-170, B-173, B-174). *Owner:* FE · *Effort:* S
- [x] **P8-121** 3D spill from the mouth, kept on the tray, with a polygon offset (B-174). *Owner:* FE · *Effort:* S
- [x] **P8-122** Realistic: no body below the tray after hard flicks, a restore, a switch or Stand it up; a 32-sided hull with the rim bead (B-175); a quick drag onto a cup pours (B-172). *Owner:* FE · *Effort:* M
- [x] **P8-123** Gallery sections `tipped` and `tipped-low` (3D Low and High, 2D, two cameras) in the visual suite; the gallery draws with the bench's own helpers; the frame-rate tests follow the P5-15 balloon steps (B-176). *Owner:* FE · *Effort:* S
- [x] **P8-124** Docs: bench-physics §12, BUGFIX-LOG, BENCH-ART, PHASE-TASKS. *Owner:* FE · *Effort:* S
- [x] **P8-125** Plan: [more accurate and more consistent detection](plans/detection-accuracy.md), judged by the numbers. *Owner:* CV · *Effort:* S
- [x] **P8-126** Baseline: `eval-scan.ts` timed per source frame (B-177), repeatability over seeded jitter, label changes, tracker options to try. *Owner:* CV · *Effort:* S
- [x] **P8-127** Colour cue: a 28-bin signature per box in the worker, fused and tracked; Python twin with a parity test. *Owner:* CV · *Effort:* M
- [x] **P8-128** Stable labels: hysteresis once confirmed. *Owner:* CV · *Effort:* S
- [x] **P8-129** Timed tracker rules: capture time, reach and confirm rule by the phone's pace. *Owner:* CV · *Effort:* M
- [x] **P8-130** Frame quality in the worker and `scanQuality.ts`; blurred frames neither confirm nor miss. *Owner:* CV · *Effort:* S
- [x] **P8-131** Quality hints over the camera, English and Filipino. *Owner:* FE · *Effort:* S
- [x] **P8-132** Repeatability: `eval_dump.py --jitter` and `eval-scan.ts --repeat --drop`. *Owner:* CV · *Effort:* S
- [x] **P8-133** Household recall: miss breakdown, lower confirm scores where precision allows, tiles and the mirrored frame replayed; Scan once reads the mirrored frame. *Owner:* CV · *Effort:* M
- [x] **P8-134** Look-alikes: the size from the mat or card settles a question; the shape prior was measured and left off. *Owner:* CV · *Effort:* S
- [x] **P8-135** Hazards counted from their first sighting, with a weak-bleach test. *Owner:* CV · *Effort:* S
- [x] **P8-136** Corrections counted per label on the phone, Settings → Scan corrections with a CSV. *Owner:* FE · *Effort:* M
- [x] **P8-137** E2E: a fast pan over three identical beakers counts three. *Owner:* FE · *Effort:* S
- [x] **P8-138** Docs: TESTING §2.3, COMPUTER-VISION §4, scan-accuracy, PRIVACY, FIL-REVIEW, BUGFIX-LOG. *Owner:* CV · *Effort:* S
- [x] **P8-139** Plan: [more training data and one fine-tuned detector](plans/detection-data.md); one class list (`ml/classes.yaml`) and label map, with a mapping test. *Owner:* CV · *Effort:* S
- [x] **P8-140** Public data scripts: ChemEq25, Open Images subset, COCO subset (CC BY / no known copyright / US gov only); people dropped by the datasets' own labels; near-duplicate check; data report. *Owner:* CV · *Effort:* M
- [x] **P8-141** Synthetic pictures from `/dev/synth` (development builds only) with exact boxes; `import_synthetic.py`. *Owner:* FE · *Effort:* M
- [x] **P8-142** Phone-like augmentation (`ml/augment.py`, Albumentations 2.0.8, MIT). *Owner:* CV · *Effort:* S
- [x] **P8-143** Classroom tooling: folder layout, labelling guide, pre-label, checker, split. *Owner:* CV · *Effort:* S
- [x] **P8-144** `train.py`: one YOLO11n from pretrained weights, labels file, 320/416 exports, never published by default. *Owner:* CV · *Effort:* S
- [x] **P8-145** `compare.py`: same sets, same app pipeline, size and one-thread speed. *Owner:* CV · *Effort:* S
- [x] **P8-146** Training run v1 (10 CPU epochs) and comparison: keep today's two models, collect more data first ([TESTING §2.4](TESTING-AND-EVALUATION.md)). *Owner:* CV · *Effort:* M
- [x] **P8-147** Docs: DATASET-STARTER data report, CREDITS, TESTING §2.4, ml/README, COMPUTER-VISION (opset 17). *Owner:* CV · *Effort:* S
- [ ] **P8-148** Still for people: classroom photos (30–50 per item, 2–3 phones, no faces), a GPU training run, the real low-end phone timing. *Owner:* CV · *Effort:* L

#### Shared AR Lab (December 2026)

- [x] **P8-149** Implement the red-cabbage Cup A shared activity, local helper, host-approved membership, turn enforcement, mat-relative placement and visual-only movement; preserve the solo lesson and fallbacks. *Owner:* FE · *Effort:* L · *No shared pouring or grading; physical and offline verification remains in P8-151.*
- [x] **P8-150** Verify helper protocol, two-context opposite-side synthetic mat, assessment isolation and the applicable repository checks. *Owner:* FE · *Effort:* M · *Helper tests, Vitest, production-preview Playwright and visual checks pass; see [setup](SHARED-AR.md) for the device limits.*
- [ ] **P8-151** Verify a fresh offline lobby with internet unavailable before creation on classroom Wi-Fi and a phone hotspot with mobile data off; two physical phones on opposite sides of the mat, turn handoff, tracking recovery and offline solo continuation. *Owner:* FE · *Effort:* M · *Open: laptop/TECNO KJ8 actual-app room creation and guest approval passed with internet available and USB used to load the app; see [setup](SHARED-AR.md).*
- [x] **P8-152** Make Shared AR available when a Virtual lesson starts, keep the host room through lesson steps, and simplify joining with a copyable invitation and a remembered helper address. *Owner:* FE · *Effort:* M · *Covered by the two-context invitation and lesson-progress test; real offline and device checks remain in P8-151.*
- [x] **P8-194** Offer a lesson-specific printable AR mat when Virtual is selected for a compatible bench, keeping the red-cabbage colour mat and using the same markers on plain mats for other bench lessons. *Owner:* FE · *Effort:* S · *Physical marker-tracking checks remain in P8-151.*

#### Hands-on pouring and bench models (December 2026, [plan](plans/bench-hands-on-pour.md))

- [x] **P8-195** Cup A no longer empties and refills when Cup B is poured into (B-190). *Owner:* FE · *Effort:* S · *The e2e pixel probe failed before the fix and passes after it.*
- [x] **P8-196** Source liquid on the shared lean path: level and volume-conserving from 0° to 120°, from what the source still holds (B-191). *Owner:* FE · *Effort:* S
- [x] **P8-197** `PourDrag`: the student sets the tilt; no proximity tilt; a 350 ms commit in one mouth asks the engine once per gesture and vessel; carrying never knocks anything, in Quirky and Realistic. *Owner:* FE · *Effort:* M
- [x] **P8-198** Hands-on input in 2D and 3D: hold still then pull down, wheel, ↑/↓, second finger; tilt gauge and coaching; a stream from the lip past 70° with a tail; no scripted lift for a hand pour. *Owner:* FE · *Effort:* M
- [x] **P8-199** A stream that misses every mouth leaves an engine-described puddle (`trayPuddle`) and records nothing. *Owner:* FE · *Effort:* S
- [x] **P8-200** Slosh from the vessel's acceleration, bounded below the rim and settled in about 1 s; none with reduced motion. *Owner:* FE · *Effort:* S
- [x] **P8-201** 2D bench parity: the same `PourDrag`, `TiltGesture`, stream and puddle; parity tests rewritten, not deleted. *Owner:* FE · *Effort:* S
- [x] **P8-202** Hand mode: the wrist's roll tips the held source (1:1, same 70° pour angle) instead of pouring at once. *Owner:* FE · *Effort:* S · *Not checked with a real camera and hand.*
- [x] **P8-203** Cup, bottle, jar and tray models from the headless Blender script and `profiles.json`, with the ±0.5 mm outline check, budgets and the tray's fit rule ([BENCH-ART §7](BENCH-ART.md#7-real-objects)). *Owner:* FE · *Effort:* L
- [ ] **P8-204** Performance and checks: typecheck, lint, unit, build, secrets and the bench e2e list pass ([BENCH-ART §12.5](BENCH-ART.md#125-hands-on-pour-and-bench-models-p8-195-to-p8-204-december-2026)). *Owner:* QA · *Effort:* M · *Open: the full e2e, the visual suite with the Low gate (and the `-win32` snapshot review; `-linux` snapshots are stale), fps for Low, Auto and High, manual checks and a real phone. Dec 9 full run: 201 of 228 pass; the 3D bench's `modes.e2e.ts` mode switch fails on every viewport even alone (hands-on pour, for its owner); the rest were the known `.env.local` backend in the 4173 build and CPU load. A phone re-run of the bench, camera, scan and Shared AR files with one worker passed 15 of 17 (1 skipped); `bench3d.e2e.ts` B-190 (Cup A's liquid dips to 276 px against a 367 px floor while the jar pours into Cup B) also fails, also hands-on pour, for its owner. Dec 9 win32 visual suite: 27 of 29 after updating `layout-phone-portrait` and `layout-tablet` (longer red-cabbage step text, P8-206); `physics.visual.ts` "a flick knocks cups over" fails in 2D and 3D, also with the lesson as it was before P8-206, so it is the bench's drag (hands-on pour), for its owner. Dec 9 (P8-266): those three failures were out-of-date tests and are fixed (B-225, B-227, B-228); fps, the win32 snapshot review and a real phone are still open.*

#### Ninth audit (8 December 2026)

Bugs found before the bench layout work; each is in [BUGFIX-LOG §14](BUGFIX-LOG.md#14-ninth-audit-before-the-bench-layout-tray-interaction-and-lab-book-work-8-december-2026).

- [x] **P8-153** A cancelled pointer never pours (2D and 3D). *Owner:* FE · *Effort:* S · *B-181; `Bench2D.test.tsx`.*
- [x] **P8-154** Check, colour reads, Next and Shared AR exit never hang or reject unhandled. *Owner:* FE · *Effort:* S · *B-182.*
- [x] **P8-155** `CameraStatusCard`: starting, error with Retry, blocked and unsupported with another mode. *Owner:* FE · *Effort:* S · *B-183; `CameraStatusCard.test.tsx`.*
- [x] **P8-156** Mat tracking without a canvas says unavailable (a change to the AR fallback was reverted: it is designed). *Owner:* FE · *Effort:* S · *B-184; `useMatTracking.test.ts`.*
- [x] **P8-157** The tracker forgets dropped tracks; size settling runs only when boxes change. *Owner:* CV · *Effort:* S · *B-185; `tracker.test.ts`.*
- [x] **P8-158** A counted bleach bottle reaches the safety card as the `bleach` hazard (`forbidden[].hazard`). *Owner:* CV/FE · *Effort:* S · *B-186; `hazards.test.ts`.*
- [x] **P8-159** The Almanac credits scan answers and the substitute really used. *Owner:* FE · *Effort:* S · *B-187; `almanac.test.ts`.*
- [x] **P8-160** 44 px small buttons, arrow keys in the lesson mode picker, readable top-edge scan labels. *Owner:* FE · *Effort:* S · *B-188; `radioKeys.test.ts`.*
- [x] **P8-161** Field selectors for settings in the player and lesson start; a new lesson gets a fresh start page. *Owner:* FE · *Effort:* S · *B-189.*
- [x] **P8-162** Docs: P8-10 ticked with CI evidence, the missing P8-113 line, TESTING §7, BUGFIX-LOG §14. *Owner:* FE · *Effort:* S

#### Bench, controls and camera layout (December 2026) ([plan](plans/bench-ux-research.md))

- [x] **P8-163** Research (AR coaching and placement, virtual labs, thumb reach and targets, scanner UIs) and the layout for phone portrait, phone landscape and tablet, with wireframes. *Owner:* FE/DD · *Effort:* S
- [x] **P8-164** Bench toolbar (2D/3D, camera, "Bench tools" sheet with the interaction modes); on phones the step, then the stage, then the rest; a phone on its side in two columns with the whole bench in view. *Owner:* FE · *Effort:* M · *`BenchTools.tsx`, `PlayerPage.tsx`, `phone-land` variant; `BenchTools.test.tsx`.*
- [x] **P8-165** The mat status in the picture on a dark scrim; a coaching card when the mat is lost or not found for 10 s, with "Place it by hand instead"; guessed scan boxes keep an opaque label. *Owner:* FE · *Effort:* S
- [x] **P8-166** Scan view: "check this" chips under the camera and the found list in the same column on phones (by the P8-164 order). *Owner:* FE · *Effort:* S
- [x] **P8-167** The sandbox gets the toolbar through the shared `Bench` host; every control stays reachable (table in the plan). *Owner:* FE · *Effort:* S
- [x] **P8-168** Layout e2e (44 px targets, no sideways scroll, contrast, phone order, landscape columns, Bench tools sheet, scrim colour) and three layout snapshots. *Owner:* FE · *Effort:* S · *Linux snapshots wait for the "Update visual snapshots" workflow (Actions blocked since 7 December). Real-phone checks in the plan are for people.*

**Task 2 — optional tray** (plan: `docs/plans/bench-ux-research.md` §Task 2)

- [x] **P8-169** Settings v5: `benchTray` (`auto` / `virtual` / `none`, default `auto`); the migration keeps Auto for every saved setting. *Owner:* FE · *Effort:* S
- [x] **P8-170** `resolveSurface()` in `features/bench/surface.ts`: what the bench stands on (tray, the real surface, or a plain table), with tests. *Owner:* FE · *Effort:* S
- [x] **P8-171** 3D with no tray: items stand on the real surface at real size, a faint work area shows only while dragging, and with no camera a plain table top is drawn. The floor collider is unchanged, so physics and tipping work the same. *Owner:* FE · *Effort:* M
- [x] **P8-172** 2D with no tray: a plain table top instead of the tray drawing; cups still tip and stand up. *Owner:* FE · *Effort:* S
- [x] **P8-173** Tray picker in Settings and the Bench tools sheet, plus six snapshots (`tray-{auto,virtual,none}-{2d,3d}`). *Owner:* FE · *Effort:* S · *Linux snapshots wait for the "Update visual snapshots" workflow.*

**Task 3 — Hand / Touch & mouse / Buttons / View** (plan: `docs/plans/bench-ux-research.md` §Task 3)

- [x] **P8-174** Settings v6: `arInteraction` is `hand` / `touch` / `buttons` / `view`; Direct becomes Touch & mouse with the same behaviour. `VITE_FEATURE_HAND_TRACKING` (off by default) hides Hand, and a saved Hand works as Touch & mouse without it. *Owner:* FE · *Effort:* S
- [x] **P8-175** `features/bench/input/intents.ts`: one set of bench intents (select, carry, move, tilt, release, cancel, pour, knock, stand up, zoom, orbit), one table of what each mode may do, and `dispatchIntent`, which calls only `useBenchPour` and `PourDrag`. Both benches ask the table instead of comparing mode names. *Owner:* FE · *Effort:* S
- [x] **P8-176** Touch & mouse on the 3D bench: one finger or left-drag turns the view, pinch or the wheel zooms, and right-drag now turns it too (the browser menu stays shut), in every mode, View only included. The 2D bench always fits its box, so it has nothing to zoom. *Owner:* FE · *Effort:* S
- [x] **P8-177** Buttons and the keyboard: besides the source radio group (arrow keys), the pour and stand-up buttons and the polite live region, keys 1–9 pour into that cup and U stands a knocked-over cup up while focus is in the controls (`aria-keyshortcuts`, a one-line hint). The keys go through `dispatchIntent`. *Owner:* FE · *Effort:* S
- [x] **P8-178** Hand logic, pure (`features/bench/input/hand.ts`): pinch ratio with hysteresis (on < 0.25, off > 0.35, 2 frames), fist, wrist roll counted from the grab, One-Euro smoothing (1.0 / 0.02 / 1), and the idle → hover → grabbed → tilting machine that emits bench intents; a lost hand puts the bottle back. Tested with **synthetic** poses (`hand.fixture.ts`), not camera recordings. *Owner:* FE · *Effort:* M
- [x] **P8-179** Hand runtime: `@mediapipe/tasks-vision` 0.10.17 pinned as a direct dependency; its SIMD wasm (`public/mediapipe/<version>/`, by `sync-assets`) and the float16 hand model (`public/models/hand-landmarker-float16-v1.task`, 7.8 MB) are served by LAB-ot, kept out of the precache and cached on first use (`lab-ot-hand`, `sinag-models`). `useHandTracker`: front camera at 640×480, GPU model then CPU, `requestVideoFrameCallback`, fps watchdog (under 12 fps or over 80 ms for 3 s → CPU, then back to Touch & mouse with a note). New shared toast (`components/ui/toast.tsx`). `check:flags` now also fails if the default build has Hand mode chunks. *Owner:* FE · *Effort:* M
- [x] **P8-180** Hand on the bench (`HandLayer`, lazy, flag builds only): mirrored camera preview, coaching ("Show one hand…", "Pinch over a bottle…"), a cursor over the bench, Stop. The hand works the bench through the same pointer path as touch (`pointerBridge.ts`), so pours, knocks, scores and Shared AR rules do not change. Paused with the camera overlay and not used in a shared room, with a line saying why. *Owner:* FE · *Effort:* M
- [x] **P8-181** e2e: Touch & mouse → Buttons → View only → Touch & mouse mid-step keeps the step and the pours, and the lesson moves on (`modes.e2e.ts`); Hand mode in the flag build loads its runtime from LAB-ot, coaches and stops (`hand.e2e.ts`). Real-phone Hand checks are listed in the plan as **could not run** here. *Owner:* FE · *Effort:* S

**Task 4 — scanned items onto the bench** (plan: `docs/plans/sandbox-mode.md` §8)

- [x] **P8-182** `features/bench/scanToBench.ts`: one table from detector class to bench container (cup, beaker, jar, test tube, flask, bottle); counts from the tracker's tally (confirmed only) with the group's edits; anything else listed as "not on the bench yet". *Owner:* FE · *Effort:* S
- [x] **P8-183** Hazard block: a forbidden item on the table (bleach) blocks the whole offer, and the bleach bottle is never a bottle on the bench. *Owner:* FE · *Effort:* S
- [x] **P8-184** What fits: `fitOnBench` and `roomForScan`; the Real lab's unused empty starter cups make way, nothing that holds anything is taken off; the bench lays items out itself, so they never overlap. *Owner:* FE · *Effort:* S
- [x] **P8-185** "Put these on the bench?" card (`sandbox/AddToBench.tsx`) in the Real-lab and Mixed table scan: ticks, one button, empty containers, "add the rest later", a later scan offers only the rest. **Lessons (KitCheck) not done:** a lesson's vessels come from its file and the rules engine refuses pours into others, so this stays in the sandbox for now. *Owner:* FE · *Effort:* M
- [x] **P8-186** Recorded as `material_detected` `{ source: 'scan', bench: true, itemId, count }` (no new event type, no migration); e2e `scan-bench.e2e.ts`: three ChemEq25 beakers on a canvas camera are scanned, confirmed and on the bench. *Owner:* FE · *Effort:* S

**Task 5 — the Almanac becomes the Lab Book** (spec: `docs/ASSESSMENT.md` §7.9)

- [x] **P8-187** Content: `lessons/labbook.json`, a tool for each of the 11 bench items (what it is for, 2–4 steps, a safety tip, en and fil), and `learned` in each of the 8 lessons (schema, compiled validator, `lessons:validate`, `labbook.test.ts`). Filipino machine-drafted. *Owner:* Content · *Effort:* M
- [x] **P8-188** `features/labbook/unlock.ts`: lessons done or started, tools found on a virtual bench, for real or by a scan onto the bench, hints for locked ones; from the sessions and events already kept. *Owner:* FE · *Effort:* S
- [x] **P8-189** `LabBookPage`: Materials / Lessons / Tools tabs (arrow keys), search, filter, progress per tab, locked cards with hints, Play again; `/almanac` redirects to `/labbook`. *Owner:* FE · *Effort:* M
- [x] **P8-190** Shared toast and `LabBookUnlocks`: one note naming what is new, with a link; nothing on start-up or when the group changes. *Owner:* FE · *Effort:* S
- [x] **P8-191** e2e `labbook.e2e.ts`: start and finish the red-cabbage lesson in Virtual, then the Lab Book shows the lesson done with what it teaches and its three tools found. *Owner:* QA · *Effort:* S
- [x] **P8-192** Docs: README, ARCHITECTURE, ASSESSMENT §7.9, PRIVACY (nothing new stored), FIL-REVIEW. *Owner:* PM · *Effort:* S

**Finish**

- [x] **P8-193** DEMO-SCRIPT (Bench tools, Buttons mode, Lab Book note and page; Hand mode stays off in the demo), HACKATHON-SUBMISSION criteria row, the status table above, and `npm run package` for the Milestone 3 zip. *Owner:* PM · *Effort:* S · *The APK in the zip still needs P9-02 (a real Android build); real-phone checks for the new layout and Hand mode are open for the team (see [bench-ux-research](plans/bench-ux-research.md)).*

#### Demo-safe lessons (December 2026, [plan](plans/demo-lessons-polish.md))

*Numbering note: two older commits carry P8-153 for different work (the AR mat entry, since renumbered P8-194, and "A cancelled pointer never pours"); the list above is the source of truth.* ✂ marks work that can be cut before the demo.

- [x] **P8-205** Audit the eight demo lessons in every supported mode on a phone and a tablet; findings table (lesson, mode, problem, severity, fix) and screenshots. *Owner:* QA · *Effort:* M
- [x] **P8-206** Fix the S1/S2 audit findings in refraction-water and red-cabbage-ph (content only; outcomes and grading unchanged). *Owner:* FE · *Effort:* M
- [x] **P8-207** Fix the S1/S2 audit findings in the other six lessons. *Owner:* FE · *Effort:* M
- [x] **P8-208** Scanning tier a: honest mappings to existing classes (`phone_light` → cell phone; bottles as containers), and "scannable" decided from the running model's labels. *Owner:* ML/FE · *Effort:* S
- [x] **P8-209** Scanning tier b: "What's in it?" picker for confirmed cups, bowls and bottles; logged as group-confirmed; a named hazard keeps its safety card. *Owner:* FE · *Effort:* M
- [x] **P8-210** "Tick it by hand" rows for items no model can see; kit checks, scan-to-bench and the Lab Book treat picked and ticked items as manual. *Owner:* FE · *Effort:* S
- [x] **P8-211** Recorded detection fixtures and an e2e test per lesson table. *Owner:* QA · *Effort:* M
- [x] **P8-212** Optional `demo` block in `lesson.json` (schema, types, validator, server lessons) and the player's `?demo=1`. *Owner:* FE · *Effort:* M
- [x] **P8-213** Two-minute demo paths for the eight lessons; separating mixtures starts pre-mixed in Virtual. *Owner:* Content · *Effort:* M
- [x] **P8-214** Hidden Demo list (`/demo`) behind a Settings switch, off by default. *Owner:* FE · *Effort:* S
- [x] **P8-215** e2e for every demo path in every supported mode. *Owner:* QA · *Effort:* M
- [x] **P8-216** Virtual polish: visible results on a phone, Touch and Buttons pours, mat AR, camera-blocked and tracking-lost recovery, the same result with any physics setting. *Owner:* FE · *Effort:* M
- [x] **P8-217** Improvised polish: real household steps, no blocking camera checks, safety wording, every lesson finishes without a scan. *Owner:* Content · *Effort:* M
- [x] **P8-218** `docs/DEMO.md`: a card per lesson and mode and the best pairs for 5 minutes (covers P9-12). *Owner:* PM · *Effort:* S
- [x] **P8-219** ✂ Tier c data for coin, pencil, paper clip, magnet and flashlight: sources, licences, counts, CREDITS. *Owner:* ML · *Effort:* M
- [x] **P8-220** ✂ Tier c fine-tune, compare against today's pair, and ship behind a setting unless it beats them on every class. *Owner:* ML · *Effort:* L · *Dec 9: trained and compared; not shipped. v2 finds 89% of held-out coins and 71% of flashlights, but Full Kit stills drop from 96.7% to 77.3% exactly right ([plan](plans/demo-lessons-polish.md#still-open)).*
- [x] **P8-221** *Cut: a coin class in the detector covers it (demo-lessons plan).* ✂ Coin circle check on a confirmed table region (spike; ships only with few false positives). *Owner:* ML · *Effort:* S
- [x] **P8-222** Checks, snapshots for changed screens only, docs. *Owner:* QA · *Effort:* M · *Dec 9: typecheck, lint, validators, unit, flags, secrets and ML tests pass; snapshots changed: `teacher-*` (new) and `layout-phone-portrait`/`layout-tablet`. The bench failures left for their owner are under P8-204.*

#### Teacher page cleanup (December 2026, [plan](plans/teacher-page-cleanup.md)) ✂

- [x] **P8-223** `teacherView()`: one state at a time (A no backend, B signed out, C learner, D teacher without a live class, E live). *Owner:* FE · *Effort:* S
- [x] **P8-224** States A and B: sign-in first, this phone's dashboard in its own "On this phone" section with its actions. *Owner:* FE · *Effort:* M
- [x] **P8-225** States C, D and E: no contradicting wording; "Create your first class" step. *Owner:* FE · *Effort:* S
- [x] **P8-226** Clear demo sessions with a label and a confirm step; Export says whose data; `teacher.localNote` removed. *Owner:* FE · *Effort:* S
- [x] **P8-227** Tests per state, no "Supabase" in the UI, e2e for state B, visual snapshots A and B, docs. *Owner:* QA · *Effort:* M

#### Optimisation and remaining tasks (December 2026)

- [x] **P8-228** ✂ Measure the build and Lighthouse, then lazy-load what the first screen does not need. *Owner:* FE · *Effort:* S
- [x] **P8-229** Sweep of the remaining tasks that can be checked without a real phone or classroom (P8-204 checks, P9-08, P9-12, P9-13). *Owner:* PM · *Effort:* S *Dec 9: P9-08 regenerated; DEMO.md covers the P9-12 list (gathering the kit and recording the backup video are for the team); three Q&A rows added to DEMO-SCRIPT for P9-13 (each member still prepares); P8-204 stays open (see there).*
- [x] **P8-230** `bench` step check: reads what the Virtual bench really holds. *Owner:* FE · *Effort:* S · *Acceptance:* a vessel holding a liquid within a mL range (or none) passes; too little, too much, the wrong vessel and a ticked box with nothing poured fail; not applied outside Virtual. Plan: [separating-mixtures-polish](plans/separating-mixtures-polish.md).
- [x] **P8-231** Separating-mixtures steps use bench checks. *Owner:* FE/CP · *Effort:* S · *Depends:* P8-230 · *Acceptance:* in Virtual, the mix, filter and evaporate steps pass only when the bench shows it, each failure with its own hint, English and Filipino.
- [x] **P8-232** Decant shows the sand staying behind, 2D and 3D. *Owner:* FE · *Effort:* M · *Acceptance:* liquid passes the cloth, sand stays in Cup A and on the cloth, a still before and after under reduced motion.
- [x] **P8-233** Fill levels and distinguishable liquid colours. *Owner:* FE · *Effort:* M · *Acceptance:* the level matches the amount with a level line; one colour table for the bench and Lab Book; contrast checked in light and dark; not colour alone.
- [x] **P8-234** Clickable sun in the evaporation step. *Owner:* FE · *Effort:* S · *Acceptance:* tap, keyboard and screen reader run the same action as the button.
- [x] **P8-235** Final reflection is checked locally. *Owner:* FE · *Effort:* S · *Acceptance:* "yes" is nudged, a real answer is never blocked, nothing is sent without Send.
- [x] **P8-236** Lab Book back control. *Owner:* FE · *Effort:* S · *Acceptance:* returns to the previous screen with progress kept; works on a phone, keyboard and the browser back button.
- [x] **P8-237** Audit of the lesson and the other lessons, and the fixes it finds. *Owner:* FE · *Effort:* M · *Acceptance:* findings table in the plan; safe fixes shipped and logged in BUGFIX-LOG.
- [x] **P8-238** Own sound for solids (sand, salt) apart from liquids. *Owner:* FE · *Effort:* S · *Acceptance:* a solid source picks a different sound; respects the sound setting.
- [x] **P8-239** Mouth-over-cup aim: tilt pours at once, no hold-still. *Owner:* FE · *Effort:* S · *Acceptance:* interaction tests; coaching line updated; other tilt paths unchanged.
- [x] **P8-240** Put the bottle down: Escape, a button, a tap on empty bench; tap another bottle to switch. *Owner:* FE · *Effort:* S · *Acceptance:* each exit pours nothing; keyboard and touch.
- [x] **P8-241** Spills leave an irregular blotch sized by the amount. *Owner:* FE · *Effort:* M · *Acceptance:* seeded shape; reduced motion shows the final blotch.
- [x] **P8-242** Drag a cup to pour it. *Owner:* FE · *Effort:* M · *Acceptance:* same mouth rule and engine action as the buttons.
- [x] **P8-243** Decant through the cloth, drawn properly. *Owner:* FE · *Effort:* M · *Acceptance:* sand stays on the cloth and in Cup A, none in Cup B; drawn amounts match the engine. *Done in P8-268.*
- [x] **P8-244** Audit every lesson step for a missing animation. *Owner:* FE · *Effort:* S · *Acceptance:* gaps listed in the plan; cheap ones fixed.
- [x] **P8-245** Real-time bench messages in English and Filipino. *Owner:* FE · *Effort:* M · *Acceptance:* one sentence after each action; clears when fixed; polite live region.
- [x] **P8-246** Amount bands for "half a cup" in the lesson content. *Owner:* FE · *Effort:* S · *Acceptance:* below, inside and above the band tested; message and check agree.
- [x] **P8-247** Mistakes block the step; wipe, stand up, start this step again. *Owner:* FE · *Effort:* M · *Acceptance:* Next stays shut until the bench is right; no continue-with-warning path.
- [x] **P8-248** Screen shake and error sound on a wrong action. *Owner:* FE · *Effort:* S · *Acceptance:* off with reduced motion and sounds off; never the only signal.
- [x] **P8-249** Finish P8-237 and the audit table. *Owner:* FE · *Effort:* M · *Acceptance:* table filled; safe fixes shipped. *Done in P8-267 (rules level and e2e); a by-eye walk on a real phone is open.*
- [x] **P8-250** Docs: BENCH-ART, ARCHITECTURE, plans marked complete. *Owner:* FE · *Effort:* S · *Acceptance:* no doc line contradicts the new behaviour.
- [x] **P8-251** Wider pour reach: the mouth only has to be near the cup (28 mm beyond the rim). *Owner:* FE · *Effort:* S · *Acceptance:* interaction tests; hint text says only the mouth needs to be there.
- [x] **P8-252** Bench messages in the bench area: a floating phrase that fades, and an accurate status line. *Owner:* FE · *Effort:* M · *Acceptance:* a wrong action shows a phrase over the bench that goes after a few seconds; the status line shows amounts and never a stale refusal.
- [x] **P8-253** Restart-step icon on the bench (upper left, tooltip) and click-to-wipe on the spills. *Owner:* FE · *Effort:* S · *Acceptance:* reachable without scrolling; keyboard and touch.
- [x] **P8-254** Amount bands for sand and salt, and readable coach text in dark mode. *Owner:* FE · *Effort:* S · *Acceptance:* a second spoonful is named; the message has contrast in both themes.
- [x] **P8-255** Scripted (tap/button) pours use the same sound as dragging. *Owner:* FE · *Effort:* S · *Acceptance:* a spoon from a tap plays the grain sound.
- [x] **P8-256** Stir the mixture: a button, an animation, and a check that needs it. *Owner:* FE · *Effort:* L · *Acceptance:* grey until the mixture is right; Check my step needs it; works in 2D and 3D; reduced motion shows a still.
- [x] **P8-257** Decant and evaporate by dragging the cup, and the sun inside the bench. (The sun is now an icon in the bench's upper right with its name on hover. Dragging the cup shipped in P8-261, and P8-262 made the sun a click only.) *Owner:* FE · *Effort:* L · *Acceptance:* the usual drag works for these steps; the sun sits in the bench's upper right with a name on hover.
- [x] **P8-258** Sweep the other lessons for the same problems. *Owner:* FE · *Effort:* M · *Acceptance:* same-equipment fixes applied across lessons; findings in the audit table.
- [x] **P8-259** Much longer pour reach. *Owner:* FE · *Effort:* S · *Acceptance:* a mouth within 100 mm of a cup's edge pours into it (B-217).
- [x] **P8-260** Wipe before moving on. *Owner:* FE · *Effort:* S · *Acceptance:* while a spill is on the tray, Check my step and Next stay shut with "Wipe up the spill first"; wiping clears it (B-218).
- [x] **P8-261** Cup A really pours into Cup B. *Owner:* FE · *Effort:* L · *Acceptance:* dragging the cup lifts it, tips with the gauge, Put it down and Escape, and pours through the engine in 2D and 3D; the tag is gone. The 3D look was not seen by eye.
- [x] **P8-262** The sun is a click only. *Owner:* FE · *Effort:* S · *Acceptance:* no sun dragging; the icon, hover name and click remain.
- [x] **P8-263** Say where each new animation shows. *Owner:* FE · *Effort:* S · *Acceptance:* the report lists the stir spoon (full lesson, "make the mixture" step, after Stir the mixture), the vapour (evaporate step, after the sun is clicked) and the cup pour.
- [x] **P8-264** Baseline gate on `main` before the eleven-task brief. *Owner:* QA · *Effort:* S · *Dec 9: typecheck and build failed (B-221, fixed); full e2e 227 passed, 35 failed, 14 skipped. A one-worker phone re-run sorts load failures from real ones.*
- [ ] **P8-265** Fix the bugs the baseline finds, one commit and one BUGFIX-LOG row each. *Owner:* FE · *Effort:* M · *B-221 to B-228 so far. A one-worker phone re-run passed 32 of 37; the camera, scan, safety, Lab Book and journeys failures in the full run were load. The two layout failures were a stale `dist` (B-223 fixes them).*
- [x] **P8-266** Root causes for the three P8-204 bench failures; fix them or write them up for their owner. *Owner:* FE · *Effort:* S · *All three were out-of-date tests, not the hands-on pour: the mode switch overfilled cups after B-204 (B-225), the B-190 probe counted the new blue chosen-cup ring (B-227), and the flick test predated P8-197's "a carry knocks nothing" (B-228). Francis's code is unchanged.*
- [x] **P8-267** Finish P8-237 and P8-249: audit every lesson in Virtual and Improvised. *Owner:* FE · *Effort:* M · *`benchChecks.all.test.ts` plus the e2e re-runs; no lesson content was wrong. Improvised with a real camera is open.*
- [x] **P8-268** P8-243: decanting through the cloth drawn properly in 2D and 3D. *Owner:* FE · *Effort:* M · *The stream stops on the cloth and drips through (`cloth.ts`); 2D seen, the 3D drip not seen by eye.*
- [x] **P8-269** Doc cleanup: stale P8-257 text, plans' open rows. *Owner:* PM · *Effort:* S · *P8-257 text fixed; the audit, decant and P8-204 rows updated.*
- [x] **P8-270** Reproduce the AI Lab Guide failure and find the cause. *Owner:* FE · *Effort:* S · *The `ai-teacher` function is not deployed (B-222).*
- [x] **P8-271** AI client: a reason and a message for each failure. *Owner:* FE · *Effort:* S
- [x] **P8-272** AI panel: first text gets 45 s, Retry only for passing failures and only when tapped. *Owner:* FE · *Effort:* S
- [x] **P8-273** `ai-teacher`: a code per setup gap, blank numeric secrets keep their defaults. *Owner:* BE · *Effort:* S · *Needs the owner's deploy.*
- [x] **P8-274** Tests that would have caught the AI failure. *Owner:* QA · *Effort:* S
- [x] **P8-275** AI-LAB-GUIDE setup checklist and the BUGFIX-LOG row. *Owner:* PM · *Effort:* S
- [x] **P8-276** Hand mode flag build and launch entry. *Owner:* FE · *Effort:* S · *Plan: [hand-mode](plans/hand-mode.md).*
- [x] **P8-277** Hand mode try-out steps and log. *Owner:* PM · *Effort:* S · *Phone rows are for the owner.*
- [x] **P8-278** Opt-in hand trace recorder (landmarks only, never pictures). *Owner:* FE · *Effort:* S
- [x] **P8-279** Replay of hand traces through `HandMachine`. *Owner:* FE · *Effort:* S · *Synthetic traces only.*
- [x] **P8-280** Measures for each trace. *Owner:* FE · *Effort:* S
- [x] **P8-281** Hand tuning: grace frames, fist check, handedness. *Owner:* FE · *Effort:* M · *After-numbers are synthetic until real recordings arrive.*
- [x] **P8-282** Pinch ring, the item under the cursor, why a carry dropped. *Owner:* FE · *Effort:* S
- [x] **P8-283** Four redesign flags (off) and the `CameraStage` shell. *Owner:* FE · *Effort:* M · *Plan: [camera-ar-layout](plans/camera-ar-layout.md).*
- [x] **P8-284** Bench camera overlay and mat AR inside the stage. *Owner:* FE · *Effort:* M · *Behind `VITE_FEATURE_FULLSCREEN_CAMERA`.*
- [x] **P8-285** WebXR panel in the same regions. *Owner:* FE · *Effort:* S
- [x] **P8-286** `coverBox` and a cropping `CameraView`. *Owner:* FE · *Effort:* S
- [x] **P8-287** The step sheet reuses the existing controls. *Owner:* FE · *Effort:* S
- [ ] **P8-288** Camera stage e2e and snapshots. *Owner:* QA · *Effort:* S
- [x] **P8-289** `labelContent` and its strings. *Owner:* FE · *Effort:* S
- [x] **P8-290** `placeLabels`. *Owner:* FE · *Effort:* S
- [x] **P8-291** Label cards and the Show labels setting (settings v7). *Owner:* FE · *Effort:* M
- [x] **P8-292** Ring, arrow, Done! Next, Parts buttons. *Owner:* FE · *Effort:* S
- [x] **P8-293** Read-aloud, muted by default. *Owner:* FE · *Effort:* S
- [ ] **P8-294** Labels in every view, 2D text line, tests and snapshots. *Owner:* FE · *Effort:* S · *Not yet in WebXR; snapshots open.*
- [x] **P8-295** Hand mode in the camera overlay: one camera shared with the marker. *Owner:* FE · *Effort:* M · *Behind the Hand flag.* *Done:* `frameShare.ts` marks the frames `useMatTracking` reads, and `useHandTracker` takes the overlay's video (`external`), so one camera feeds both and a frame is not read twice.
- [x] **P8-296** Pinch to scene: ray to the tray, depth from palm width, picking. *Owner:* FE · *Effort:* M *Done:* `handScene.ts` (frame to screen through `coverTransform`, palm width to depth, ray to the tray, nearest-cup pick), with unit tests.
- [x] **P8-297** Grab, carry and tip through the touch path. *Owner:* FE · *Effort:* S *Done:* `HandCamera.tsx` drives the same PointerBridge as Hand mode on the device, so grab, carry and tip go through the touch path.
- [x] **P8-298** Hand cursor and occlusion mask. *Owner:* FE · *Effort:* S *Done:* the cursor and dwell ring, and a `hand-mask` canvas that redraws the hand over the bench at 20 fps or more.
- [x] **P8-299** Rules and fallbacks for Hand in the camera. *Owner:* FE · *Effort:* S *Done:* Hand in the camera needs the overlay, the mat and Hand all on; off the mat it says so (`hand-needs-mat`); 5 s without a hand or a failure goes back to touch. The panel sits under the mat status line, clear of the stage sheet. `hand-camera.e2e.ts`.
- [x] **P8-300** The case for turning Hand mode on: checklist and recommendation. *Owner:* PM · *Effort:* S *Done:* checklist and recommendation in `docs/plans/hand-mode.md`: keep the flag off until real phones and hands pass. Privacy row added.
- [x] **P8-301** Lab Book journal shell. *Owner:* FE · *Effort:* M · *Plan: [lab-book-journal](plans/lab-book-journal.md). Kalam font file waits for the owner's OK.*
- [x] **P8-302** `journalEntry` and entry pages. *Owner:* FE · *Effort:* M
- [x] **P8-303** Locked pencilled pages. *Owner:* FE · *Effort:* S
- [x] **P8-304** Search, filter, progress and Play again in the journal. *Owner:* FE · *Effort:* S
- [x] **P8-305** Lab Book in the nav and "Added to your Lab Book" on the summary. *Owner:* FE · *Effort:* S
- [x] **P8-306** Journal e2e and snapshots. *Owner:* QA · *Effort:* S · *Unit tests done.* *Done:* `journal.e2e.ts` on the flag build (4175); `labbook.visual.ts` on the flag dev server (:5185), `labbook-{cover,spread,locked,search}-{phone,desktop}` for Windows. The Linux set waits on GitHub Actions billing.
- [x] **P8-307** `buildLabBookContext` (nothing private gets in). *Owner:* FE · *Effort:* S *Done:* `features/ai/labbookContext.ts`: found pages only, redaction of the group name, class code, emails, numbers and full names in reflections, 3000-character limit; `labbookContext.test.ts`.
- [x] **P8-308** `kind: "labbook"` in `ai-teacher`, with eval cases. *Owner:* BE · *Effort:* M · *Needs the owner's deploy.* *Done:* `labbook.ts` (payload check, prompt, messages), a `labbook` branch in `index.ts` sharing the tutor's stream (`streamReply`), migration `20261215000000_ai_usage_labbook.sql`, and 10 `lb-*` eval scenarios. **Deploy and `db push` are the owner's.**
- [x] **P8-309** The Lab assistant page and Note to self. *Owner:* FE · *Effort:* M *Done:* `LabAssistant.tsx` (what is sent, suggestions from found pages, Note to self in `sinag-labbook-notes`, shown on its page).
- [x] **P8-310** Lab assistant failure notes. *Owner:* FE · *Effort:* S *Done:* one Lab Book note per reason (`labAssistant.fail.*`), no retry loop.
- [x] **P8-311** Lab assistant docs and tests. *Owner:* PM · *Effort:* S *Done:* AI-LAB-GUIDE §12, privacy row, FIL-REVIEW row, unit tests and the `journal.e2e.ts` case.
- [x] **P8-312** Welcome page routes and settings memory. *Owner:* FE · *Effort:* M · *Plan: [sign-in-and-teacher-area](plans/sign-in-and-teacher-area.md). Behind `VITE_FEATURE_WELCOME`.*
- [x] **P8-313** Reuse the account, teacher and join forms. *Owner:* FE · *Effort:* S
- [x] **P8-314** Onboarding folded into the welcome page. *Owner:* FE · *Effort:* S
- [x] **P8-315** Sign-in errors and password reset. *Owner:* FE · *Effort:* S · *The reset URL needs the owner's Supabase setting.*
- [x] **P8-316** Settings Account links to the welcome page. *Owner:* FE · *Effort:* S
- [x] **P8-317** Welcome page tests and docs. *Owner:* QA · *Effort:* S
- [x] **P8-318** Teacher area shell. *Owner:* FE · *Effort:* M · *Behind `VITE_FEATURE_TEACHER_AREA`.*
- [x] **P8-319** Teacher landing (signed out). *Owner:* FE · *Effort:* S
- [x] **P8-320** Teacher overview. *Owner:* FE · *Effort:* S
- [x] **P8-321** Classes and Assignments pages. *Owner:* FE · *Effort:* S
- [x] **P8-322** Results page. *Owner:* FE · *Effort:* S
- [x] **P8-323** Class settings (AI, hints): migration and `ai_off`. *Owner:* BE · *Effort:* M · *Needs the owner's `db push` and deploy.*
- [x] **P8-324** This phone's sessions page. *Owner:* FE · *Effort:* S
- [x] **P8-325** Teacher area tests and docs. *Owner:* QA · *Effort:* S
- [x] **P8-326** Full gate with every flag off, then on. *Owner:* QA · *Effort:* M
- [x] **P8-327** `check:flags` covers the four new flags. *Owner:* QA · *Effort:* S
- [x] **P8-328** DEMO.md: demo path unchanged, Hand mode stays off. *Owner:* PM · *Effort:* S
- [x] **P8-329** PHASE-TASKS, README and final report. *Owner:* PM · *Effort:* S
- [x] **P8-330** Optimisation: bundle sizes, lazy screens, fonts, Lighthouse. *Owner:* FE · *Effort:* M
- [x] **P8-331** Every feature on in the demo build: Hand mode, the full-screen camera, the Lab Book journal, the welcome page, the Teacher area, Paper Mode and the AI second opinion are on by default (`lib/flagDefaults.ts`). `check:flags` now checks that their chunks are built but not in the first load, and that a build with the flags off drops them; the 4174 e2e build and the visual dev servers set the seven flags off, so the off path keeps its tests. *Owner:* FE · *Effort:* M · *Not checked on real phones; the class server still needs migrations 20261215/16, the `ai-teacher` deploy and `AI_SECOND_OPINION`/`AI_PAPER_SETUP`.*

**Exit criteria**

- Every quality-gate item in [TESTING §7](TESTING-AND-EVALUATION.md#7-release-checklist-quality-gate) is checked, or a gap is documented with a reason.
- The demo phone runs the full demo script three times in a row without errors.

---

## Phase 9: Release and submission

**Goal:** ship the final build, documentation, poster, and pitch, following the hackathon requirements.

- [ ] **P9-01** Production deploy (HTTPS) with the production Supabase project and secrets. *Owner:* BE/FE · *Effort:* S
- [ ] **P9-02** Build the signed APK with Bubblewrap, serve `assetlinks.json`, and test the install on two phones. *Owner:* FE · *Effort:* M · *Depends:* P0-16
- [ ] **P9-03** Package the web build (`dist/`) as a `.zip`, plus the APK, named per the rules (`TeamName.zip`). *Owner:* FE · *Effort:* S · *Partly done: `npm run package` writes `release/LAB-ot.zip` (or `TEAM_NAME=…`) with `dist/`, `README.txt`, `serve.py` and `HOW-TO-RUN.txt` (school PC with Node or Python, phone, low-end tips); `APK=path` adds the Android app. Only the signed APK itself (P9-02) is left.*
- [ ] **P9-04** Create a GitHub Release with the APK, the web zip, the ONNX model, and release notes. *Owner:* FE · *Effort:* S
- [x] **P9-05** Finalize the README (setup, features, screenshots, demo GIF, links) and update the docs with the actual results. *Owner:* DD · *Effort:* M · *README reframed for revision 2 with screenshots in `docs/img/`; a demo GIF of the 3D bench (`docs/images/demo-virtual-bench.gif`, captured from the production build) and the final CI results are in.*
- [x] **P9-06** Complete [CREDITS](../CREDITS.md): every dataset, library, model, font, icon, and 3D asset, plus the AI-use disclosure. *Owner:* DD · *Effort:* S
- [x] **P9-07** Promotional poster (1080×1920 px minimum, 9:16, **no AI-generated art**, no brand logos), named `TeamName_Poster.png`. *Owner:* DD · *Effort:* L · *Done by the team for Milestone 2.*
- [x] **P9-08** Project description and tech stack PDF for Milestone 1 (`TeamName_ProjectDescription.pdf`), drawn from the PRD and TECH-STACK. *Owner:* DD · *Effort:* S · *`npm run release:pdfs` prints [PROJECT-DESCRIPTION](PROJECT-DESCRIPTION.md) to `release/TeamName_ProjectDescription.pdf` (`TEAM_NAME=…`); uploading it is left to the team. Regenerated on Dec 9 (`release/`, not committed).*
- [ ] **P9-09** Repo link file (`TeamName_RepoLink.pdf`) and team logo (`TeamName_Logo`). *Owner:* DD · *Effort:* S · *The repo-link PDF is generated by `npm run release:pdfs`; the team logo (team-made) and the uploads are left.*
- [ ] **P9-10** Pilot or simulated pilot: pre-test, lesson, post-test, then compute *g* and *d* ([TESTING §6](TESTING-AND-EVALUATION.md#6-learning-impact-pilot-pre-test--post-test)). *Owner:* CP · *Effort:* M
- [ ] **P9-11** Pitch deck and [demo script](DEMO-SCRIPT.md) rehearsal, three or more full runs with timing (10–15 min + Q&A). *Owner:* DD + all · *Effort:* M
- [ ] **P9-12** Demo kit: materials, printed cards and mats, the demo phone plus a backup phone, a laptop, a phone stand, chargers, and a recorded backup video. *Owner:* CP/DD · *Effort:* S
- [ ] **P9-13** Q&A preparation: every member can explain any part of the code and the design decisions (rules require that the team defends its implementation). *Owner:* all · *Effort:* M

**Exit criteria**

- Every item in the [submission checklist](HACKATHON-SUBMISSION.md) is uploaded with the correct names before each deadline.
- The demo runs from the APK on the demo phone, and the backup video is ready.

---

## Appendix: task summary by role

| Role | Main tasks |
|------|-----------|
| FE | P0-01–05, P0-11/12/16, P1-*, P2-07/09–11, P3-02/03/07–10, P4-05–07/10/11, P5-*, P6-04–07/09–11, P7-05/07/08/10/13–17/21–26/28–30, P8-06–08, P9-02–04 |
| CV | P0-10/15, P2-01–09/12, P3-05/06, P7-03/09/22/27, P8-01–03 |
| BE | P0-06/13/14, P1-08, P4-01–04/08/09/12, P6-01–04/08, P7-04/06/11/23/30, P8-04/10, P9-01 |
| CP | P1-04/12, P2-01, P3-01/06/11, P4-04/13/14, P7-01/12/17/28, P8-03/09, P9-10/12 |
| DD | P0-07, P1-05/12, P2-12, P3-12, P5-01, P7-02, P8-08/09, P9-05–09/11 |
