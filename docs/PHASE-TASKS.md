# Phase Tasks

This is the build plan for Sinag Lab, split into **phases**. Each phase has a goal, a task list, and **exit criteria** (Definition of Done). Phases are ordered by dependency and risk. They are **not tied to calendar dates**. The team schedules them against the hackathon milestones (see [HACKATHON-SUBMISSION](HACKATHON-SUBMISSION.md)).

> Related: [PRD §11 Scope](PRD.md#11-scope-mvp-stretch-and-roadmap) · [PRD §16 Release plan](PRD.md#16-release-plan) · [ARCHITECTURE](ARCHITECTURE.md)

---

## How to use this document

- **Task IDs:** `P<phase>-<nn>` (e.g. `P3-04`). Use them in branch names, commits, and pull requests (`feat(rules): color_in check [P3-04]`).
- **Owner roles:**

  | Role | Focus |
  |------|-------|
  | **FE** (Frontend) | React app, UI, PWA, AR/3D, camera |
  | **CV** (CV/ML) | Dataset, training, detector, color reading |
  | **BE** (AI/Backend) | Supabase, Edge Functions, AI Teacher, sync |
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
    P0 --> P4[P4 AI Teacher]
    P1 --> P3[P3 Lesson engine + red cabbage]
    P2 --> P3
    P3 --> P5[P5 Virtual Mode + fill the gap]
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

- [ ] **P0-01** Create the monorepo layout (`apps/web`, `supabase`, `ml`, `lessons`, `twa`, `docs`) as in [ARCHITECTURE §9](ARCHITECTURE.md#9-proposed-repository-layout). *Owner:* FE · *Effort:* S
- [ ] **P0-02** Scaffold Vite + React + TypeScript (strict), with ESLint, Prettier, and path aliases. *Owner:* FE · *Effort:* S · *Depends:* P0-01
- [ ] **P0-03** Add Tailwind CSS and shadcn/ui, and set the base theme tokens (colors, fonts, spacing). *Owner:* FE/DD · *Effort:* S · *Depends:* P0-02
- [ ] **P0-04** Set up GitHub Actions CI: install, type-check, lint, test, build. *Owner:* FE · *Effort:* S · *Depends:* P0-02
- [ ] **P0-05** Deploy to Vercel/Netlify with preview URLs per pull request (HTTPS for camera testing). *Owner:* FE · *Effort:* S · *Depends:* P0-02
- [ ] **P0-06** Create the Supabase project, install the CLI locally, set up a `migrations/` folder, and add `.env.local` from `.env.example`. *Owner:* BE · *Effort:* S
- [ ] **P0-07** Agree on branch, commit, and PR rules ([CONTRIBUTING](../CONTRIBUTING.md)), and set up the project board using these task IDs. *Owner:* DD · *Effort:* S

### Spikes (each produces a short note in `docs/spikes/`)

- [ ] **P0-10** **Detection speed spike:** run a stock YOLO11n ONNX model (320 px) with ONNX Runtime Web on every team phone. Record ms per inference for WebGPU and WASM. *Owner:* CV · *Effort:* M
- [ ] **P0-11** **WebXR spike:** check `immersive-ar` + hit-test support on each phone. Place a cube on a desk with @react-three/xr. *Owner:* FE · *Effort:* M
- [ ] **P0-12** **Marker spike:** detect a printed ArUco marker with js-aruco2 and draw a 3D cube on it. *Owner:* FE · *Effort:* M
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

- [ ] **P1-01** Configure vite-plugin-pwa: manifest (name, icons, theme), service worker, precache app shell. *Owner:* FE · *Effort:* M
- [ ] **P1-02** App routes: Home, Join class, Lesson list, Lesson player, AI Teacher panel, Teacher login, Dashboard. *Owner:* FE · *Effort:* M
- [ ] **P1-03** i18n with i18next: `en`, `fil`, `hil` locale files; language switcher; fallback to `en`. *Owner:* FE · *Effort:* S
- [ ] **P1-04** Translate the UI strings into Filipino and Hiligaynon; native-speaker review for HIL. *Owner:* CP · *Effort:* M · *Depends:* P1-03
- [ ] **P1-05** Design system: buttons ≥ 48 px, step card, status chips (icon + text), toast, bottom sheet. *Owner:* DD/FE · *Effort:* M
- [ ] **P1-06** Dexie database (lessons, sessions, events, outbox, settings) per [DATA-MODEL §6](DATA-MODEL.md#6-local-storage-device-dexie). *Owner:* FE · *Effort:* S
- [ ] **P1-07** Lesson loader: fetch the lesson JSON, validate it, cache it in Dexie and the service worker, and handle `version` updates. *Owner:* FE · *Effort:* M · *Depends:* P1-06
- [ ] **P1-08** JSON Schema for lessons (`lessons/schema/lesson.schema.json`) + CI validation with Ajv. *Owner:* BE · *Effort:* M
- [ ] **P1-09** Online/offline indicator and "needs internet" badges on AI and voice features. *Owner:* FE · *Effort:* S
- [ ] **P1-10** Camera module: rear camera via `getUserMedia`, permission prompts with friendly explanations, 720p, start/stop with the view. *Owner:* FE · *Effort:* M
- [ ] **P1-11** Capability detection service: camera, WebGPU, WebXR, speech, and TTS voices → `capabilities` store. *Owner:* FE · *Effort:* S
- [ ] **P1-12** First-launch privacy notice (child-friendly, 3 languages). *Owner:* DD/CP · *Effort:* S

**Exit criteria**

- The app installs from the browser, reopens offline, and shows the cached lesson list.
- Language can be switched among EN/FIL/HIL with no missing strings.
- The camera view opens on all test phones. Capabilities are detected and logged.

---

## Phase 2: Computer vision

**Goal:** a trained, small detector running in the browser, with stable AR labels for the red-cabbage materials.

- [ ] **P2-01** Finalize the v1 class list and lesson role mapping ([COMPUTER-VISION §1](COMPUTER-VISION.md#1-what-the-camera-must-recognize)). *Owner:* CV/CP · *Effort:* S
- [ ] **P2-02** Download and remap the public Roboflow datasets to our classes, and check licenses (record them in CREDITS). *Owner:* CV · *Effort:* M
- [ ] **P2-03** Collect our own photos of the improvised items, reference card, and marker mat following the protocol (lighting, backgrounds, two phones). *Owner:* CV + all · *Effort:* L
- [ ] **P2-04** Label our photos (auto-label, then correct). Create train/val/test splits, with the test set from a different day and location. *Owner:* CV · *Effort:* L · *Depends:* P2-03
- [ ] **P2-05** Train YOLO11n at 320 px on Colab, tune augmentation, and record metrics. *Owner:* CV · *Effort:* M · *Depends:* P2-02, P2-04
- [ ] **P2-06** Export to ONNX (NMS included), quantize FP16/INT8, check size ≤ 6 MB, and publish `labels.json`. *Owner:* CV · *Effort:* S · *Depends:* P2-05
- [ ] **P2-07** Detector Web Worker: load the session (`webgpu` → `wasm`), pre-process, infer, and post the boxes. *Owner:* CV/FE · *Effort:* M · *Depends:* P0-10
- [ ] **P2-08** Multi-frame confirmation and median counting ([COMPUTER-VISION §4.1–4.2](COMPUTER-VISION.md#41-multi-frame-confirmation)). *Owner:* CV · *Effort:* S · *Depends:* P2-07
- [ ] **P2-09** Auto-tune the stride from measured inference time, plus a tap-to-scan mode. *Owner:* FE · *Effort:* S · *Depends:* P2-07
- [ ] **P2-10** AR label overlay: localized label chips at the boxes, with "Cup → beaker" for substitutes. *Owner:* FE · *Effort:* M · *Depends:* P2-08
- [ ] **P2-11** Materials checklist UI that ticks off confirmed materials, plus a manual "I have this" button. *Owner:* FE · *Effort:* S · *Depends:* P2-08
- [ ] **P2-12** Print designs: the Sinag reference card (white/grey patches, ArUco, cup slots A–E) and the A4 marker mat. *Owner:* DD/CV · *Effort:* S

**Exit criteria**

- Test-set mAP@0.5 ≥ 0.80, or the gaps are documented with a plan.
- The detector runs in the app on the demo phone, and labels stay stable without flicker.
- Every red-cabbage material can be confirmed (detected or manually).

---

## Phase 3: Lesson engine and red-cabbage module

**Goal:** the complete red-cabbage experiment playable end to end in **Full Kit** and **Improvised** modes, with checks, color reading, predictions, and safety.

- [ ] **P3-01** Write `lessons/red-cabbage-ph/lesson.json` from [the module doc](modules/red-cabbage-ph.md), in all three languages. *Owner:* CP · *Effort:* L · *Depends:* P1-08
- [ ] **P3-02** Lesson state machine: stages → steps, current step, completion, and pause/resume (Zustand + Dexie). *Owner:* FE · *Effort:* M · *Depends:* P1-07
- [ ] **P3-03** Step card UI: instruction, image, materials, safety notes, read-aloud button. *Owner:* FE · *Effort:* M
- [ ] **P3-04** Rule engine with rule types `present`, `count`, `absent`, `color_in`, `color_changed`, `order`, `ack`, and `self_report`, plus unit tests. *Owner:* FE/BE · *Effort:* M
- [ ] **P3-05** Color reader: card localization (ArUco), white-patch correction, liquid region sampling, Lab + ΔE2000, uncertainty, and unit tests. *Owner:* CV · *Effort:* L · *Depends:* P0-15, P2-12
- [ ] **P3-06** Calibrate the color table with our extract and the known solutions under classroom light, then update the lesson's Lab values. *Owner:* CV/CP · *Effort:* M · *Depends:* P3-05
- [ ] **P3-07** "Check my step" flow: gather detections + color → rules → Correct / Not yet / Unsafe feedback with animations. *Owner:* FE · *Effort:* M · *Depends:* P3-04, P2-08
- [ ] **P3-08** Prediction UI (color choice and multiple choice), plus a prediction-vs-result comparison after the step. *Owner:* FE · *Effort:* M
- [ ] **P3-09** Safety acknowledgements, blocking unsafe alerts, and the teacher-only step confirmation. *Owner:* FE · *Effort:* S
- [ ] **P3-10** Observe stage ("Read colors" for all cups, with a results table) and Explain stage (ordering and multiple-select questions with auto-check). *Owner:* FE · *Effort:* M
- [ ] **P3-11** Offline hints panel keyed by failed rule (used before the AI is ready, and as the AI fallback). *Owner:* FE/CP · *Effort:* S
- [ ] **P3-12** Step illustrations for the module (original artwork). *Owner:* DD · *Effort:* M

**Exit criteria**

- A group can complete the red-cabbage lesson with real materials in Improvised mode on the demo phone, **fully offline**.
- The color reader gives the correct range for all 5 cups under normal classroom light.
- A planted bleach bottle triggers the blocking alert.
