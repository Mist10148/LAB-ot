# Testing and Evaluation Plan

This document explains how we make sure LAB-ot **works** (software tests), **sees correctly** (computer-vision accuracy), **teaches well** (AI Lab Guide quality), and **helps students learn** (pilot study).

> Related: [PRD §12](PRD.md#12-success-metrics) · [COMPUTER-VISION](COMPUTER-VISION.md) · [AI-LAB-GUIDE §10](AI-LAB-GUIDE.md#10-evaluation) · [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md)

---

## 1. Test levels

| Level | Tool | What is tested | Runs |
|-------|------|----------------|------|
| Static | TypeScript strict, ESLint, Prettier (`prettier --check`) | Types, code style | Every commit (CI) |
| Schema | Ajv + custom lint (`npm run lessons:validate`) | Every `lesson.json`, the catalog, materials, challenges and missions; the generated runtime validator matches the schema | Every commit (CI) |
| Unit | Vitest (982 tests in 124 files at last local run, 7 December 2026) | Rule engine, reaction engine and the bench's catalog, profile maths, pour zones, colour table and colour-blind check, 2D/3D engine-call parity, ArUco mat location and plane pose, color math (white-patch, tinted card, Lab, ΔE, violet/purple ambiguity), scoring (event order, forged events, self-correction), Experiment Finder and hazard check, sync outbox, Challenge Mode (points, medals, missions, bug hunts, quests, Never Mix, Limited Kit), circuit solver and board, classroom mappers, auth helpers, lesson builder, reference mat, AI prompt / second opinion / eval checks, and detector result merging | Every commit (CI) |
| Component | Vitest + Testing Library | Page smoke tests, step components, chat panel | Every commit (CI) |
| Accessibility | axe-core in Vitest (nine pages and the 2D bench); colour contrast in Playwright | Labels, roles, heading order, names; WCAG AA contrast in light theme | Every commit (CI) |
| End-to-end | Playwright (`npm run test:e2e`) on phone (Pixel 7), tablet (Galaxy Tab S4) and desktop (1440×900) | 138 executions (46 cases per viewport; 135 before P8-115 added the check that a default build offers no Paper Mode), including Sandbox mode against the default build, where it is on since P8-114 (the Virtual sandbox mix and guide, the blocked bleach + vinegar pair, the Real lab with a fake camera), and the Paper Mode entry against a build with Paper Mode on; first-launch notice, Home / Missions / Badges, starting a virtual lesson, bug hunt, teacher demo dashboard, lessons / settings / kit guide / print / join, Finder with hand-ticked materials, Safe or Not?, Almanac and Colour Detective, the fake-camera scan, the Finder's bleach + vinegar warning, Never Mix, the Limited Kit Challenge, the circuit board lighting the bulb, the camera overlay and AR fallback, **the whole virtual lesson on the 2D bench with WebGL disabled, a bottle drag in 2D, falling back to 2D when the WebGL context is lost, dragging a bottle over a cup to pour in 3D, the interaction modes, and camera-overlay gestures, and the camera overlay anchoring the tray to a printed mat shown to the fake camera**; no horizontal scroll, no console errors | Every push (CI, after the build) |
| Database | pgTAP (`supabase/tests/rls.test.sql` and `ai_solo.test.sql`, run with `supabase test db`) | RLS: a group cannot read or write another class's data or become a teacher; a teacher sees only their own classes; a learner sees only their own rows | Every push (CI `database` job since P8-80; passed in run 47787163946, 40 tests in 3 files) |
| Security | `npm run check:secrets` | No API keys, private keys or service-role JWTs in the production build | Every commit (CI) |
| Device | Manual checklist | Real phones: camera, detection FPS, AR, voice, offline | Each phase end |
| Accuracy | Python scripts / notebooks | Detection mAP, precision, recall; color accuracy | After each model version |
| AI quality | Scripted prompt set + human rating | Grounding, Socratic behavior, safety, language | After prompt changes |

### 1.1 Key unit test cases (examples)

- **Rule engine:** an unsafe rule failing always gives `Unsafe`, even if other rules pass. Count uses the median. `order` rules use the completion timestamps.
- **Color:** white-patch correction maps a known grey patch to neutral. ΔE nearest match returns the expected label for synthetic colors. Over-exposed cards return `uncertain`.
- **Scoring:** each formula in [ASSESSMENT §4.1](ASSESSMENT.md#41-scoring-formulas-default) matches hand-computed examples, including clamping.
- **Solver:** one cell and one bulb give I = V / (R + r), with the cell's internal resistance; two bulbs in series share the current and are dimmer, while two in parallel each stay nearly as bright as one; two cells in series double the voltage; an open switch stops the current; a coin closes the loop and a plastic spoon does not; a wire across the cell is a short; loose parts never break the solver.
- **Safety:** bleach is flagged with any acid material; each hazard pair is listed once; the safe library materials alone raise nothing; every pair side in `hazards.json` is a known hazard, material or category; the AI reply filter blocks advice to mix a dangerous pair.
- **Sync:** the same event sent twice gives one row (idempotent). The outbox survives a reload.

- **Challenge Mode:** points never go down, tiers change at 1/3/5, science days count distinct days per week, bug-hunt clues appear after two wrong tries, and a mission opens when any node in `after` is done.
- **Lesson builder:** every built-in lesson passes the generated validator; imports of built-in ids are renamed; a lesson with duplicate step ids is rejected.

### 1.2 Fake camera for automated tests

`e2e/camera.e2e.ts` launches Chromium with `--use-fake-device-for-media-stream`, so the Finder's scan starts the camera and the ONNX detectors on a synthetic stream, and Stop releases them. A second test feeds a held-out ChemEq25 beaker photo through a simulated camera, checks the beaker label, and checks the Finder inventory. It passed on the phone, tablet and desktop browser profiles. This single still image is not a live classroom accuracy test; a recorded classroom video and field testing remain needed.

### 1.3 Running the tests

```bash
npm test                      # unit, component and accessibility (Vitest)
npm run build && npm run test:e2e        # Playwright (CI installs Chromium)
PW_CHANNEL=msedge npm run test:e2e      # locally, with an installed Edge or Chrome
npm run check:secrets         # after a build
npm run test:visual                      # bench snapshots (-win32 locally) and frame rate, dev server
npm run test:visual -- --update-snapshots   # after an intended visual change
node apps/web/scripts/screenshots.mjs --bench   # bench screenshots into docs/images/bench/
supabase test db              # pgTAP RLS tests against a local stack
deno run -A supabase/functions/ai-teacher/eval/run.ts   # AI eval (validates only without a key)
```

### 1.4 Bench art checks (P8-25 to P8-40)

The bench's look has its own checks ([BENCH-ART §12](BENCH-ART.md#12-checks-and-results)):

| Check | Where | What it proves |
|---|---|---|
| Item sizes, capacities, 50 mL ≈ 2 cm | `features/bench/profile.test.ts` | Real proportions; volume ↔ height round-trips |
| Pour zones, snap, tilt threshold, dwell, levels and overflow, collisions | `features/bench/interaction.test.ts` | One interaction model for both benches |
| Hands-on pour: carry never tips, hold still then pull down, 350 ms commit, one engine call per gesture and vessel, a miss leaves only a puddle (P8-197 to P8-199) | `features/bench/interaction.test.ts`, `features/rules/reactions.test.ts`, `features/virtual/Bench2D.test.tsx`, `e2e/bench3d.e2e.ts`, `e2e/bench2d.e2e.ts` | The student pours; the engine alone decides |
| Cup A refill (B-190), source level under tilt, slosh settles in about 1 s | `e2e/bench3d.e2e.ts` (pixel probe), `features/bench/restPose.test.ts`, `features/bench/slosh.test.ts` | Levels never jump back; liquid stays level and bounded |
| Bench models: outer and inner outline within ±0.5 mm of the catalog outside feature bands, pivot, Y-up metres, triangle and 300 KB budgets, `profiles.json` equal to the catalog (P8-203) | `features/bench/bench-assets.test.ts` | The Blender models cannot drift from the catalog the physics and liquids use |
| Colour table ↔ engine states, tone curve ΔE, colour-blind report | `features/bench/liquids.test.ts`, `features/rules/reactions.test.ts` | Every state the engine returns has a colour and a name |
| Reaction engine (indicator needed, any order, overflow refused, balloon timing) | `features/rules/reactions.test.ts` | The rules engine alone decides a mix |
| 2D and 3D send the same engine calls | `features/virtual/bench-parity.test.tsx` | The 2D DOM path and the 3D ray path give identical `onPour` calls |
| Gallery snapshots (20 per platform: High-poly light and dark, Mid-poly, Low-poly) and frame rate | `npm run test:visual` (`e2e-visual/`); in CI, `.github/workflows/visual.yml` | Nothing quietly looks worse; Low holds ≥ 30 fps with the CPU slowed 4× (gated locally, reported in CI) |
| Teacher page states A and B (P8-227): phone and desktop, light and dark (8 per platform; `-win32` only so far) | `npm run test:visual -- teacher` (`e2e-visual/teacher.visual.ts`; A on a dev server with no backend at :5183, B on a fake project at :5184 that the test answers) | The sign-in card leads, "On this phone" sits below it, nothing names the server |
| Two-minute demo paths (P8-215) | `e2e/demo.e2e.ts`, every lesson and mode, phone, tablet, desktop | Each path reaches "Demo done" with no score |
| Teacher page state B (P8-227) | `e2e/teacher.e2e.ts` on the fake-Supabase build (:4174) | Sign-in above "On this phone"; demo data loads under it |
| Welcome page (P8-317) | `e2e/welcome.e2e.ts` on the accounts flag build (:4176, fake Supabase, `VITE_FEATURE_WELCOME` and `VITE_FEATURE_TEACHER_AREA` on, `dist-accounts`) | First start → Continue → the app works offline and the page never returns; a student, a class group and a teacher each get in and go on; a wrong password says so; a signed-in user never sees it |
| Teacher area (P8-325) | `e2e/teacher-area.e2e.ts` on :4176; the fake project lives in `e2e/fakeAccounts.ts` | Landing and demo signed out; sign-in through the welcome page comes back to the overview; every page from the nav; the AI switch is saved for the class; a learner sees the note |
| Teacher area pictures (P8-325) | `npm run test:visual -- teacher-area` (`e2e-visual/teacher-area.visual.ts`, dev server :5186 with a fake project and both flags on) | Landing and five pages on a phone and a desktop (12, `-win32` only); the old `teacher-A/B-*` stay until the flag is turned on |
| Paper Mode in a Virtual lesson (P7-26): a correct hand-entered setup passes the setup check and "Check my step"; a wrong one keeps the step shut with no replay; the bench and paper paths keep the step both ways | `e2e/paper.e2e.ts` on the Paper Mode build (:4175, `VITE_FEATURE_PAPER_MODE=true`) | Next stays shut until the step's own check passes; no camera, key or live model is used |

The visual suite runs against the dev server (the gallery is development-only) with pinned software WebGL (SwiftShader through ANGLE, device scale 1, sRGB). WebGL pixels differ between machines, so **snapshots are kept per platform**: `gallery-…-win32.png` for local Windows runs and `gallery-…-linux.png` for CI.

**How CI runs it.** `.github/workflows/visual.yml` runs on pull requests and pushes to `main` that touch `features/bench`, `features/virtual`, `pages/dev`, `e2e-visual` or the visual config. It renders **only inside the official Playwright Docker image pinned to the exact `@playwright/test` version** (`mcr.microsoft.com/playwright:v1.65.2-noble`), so every run and the `-linux` snapshots come from the same environment. On failure it uploads the HTML report and the diff images as the `visual-report` artifact. Frame rates are **reported, not gated**, in CI (printed and added to the job summary, measured without the extra CPU slow-down because a 2-core runner is already slower than the throttled desktop), because runner speed varies; `BENCH_FPS_GATE` (default on locally, off when `CI` is set) keeps the hard **Low ≥ 30 fps** check for local runs. A cell that stays flaky after three CI runs gets its own `maxDiffPixelRatio` with a comment; the global threshold (1%) is never loosened.

**What the CI frame rate means.** On the 2-core GitHub runner software WebGL draws well under one frame per second (the reports read 0–1 fps), so the CI figure only shows that the runner is slow; the meaningful frame-rate check is the local gate (Low 54–58 fps with the CPU slowed 4×, after Job D's tipping). The first two runs on the Job C pull request were both green with no flaky cell, so no per-cell threshold was raised.

**Refreshing the snapshots.** After an intended visual change: for Linux, run **Actions → Update visual snapshots** (`visual-update.yml`, manual). It renders in the same pinned image with `--update-snapshots`, pushes the new `-linux.png` files to a `visual-snapshots/<run>` branch and opens a pull request; check the images there before merging. If the repository does not allow GitHub Actions to create pull requests (Settings → Actions → General), the run still succeeds and its summary links to the branch so a person can open the pull request. To refresh snapshots for a change that is still on a branch, start the workflow on that branch (`gh workflow run visual-update.yml --ref <branch>`). For Windows, run `npm run test:visual -- --update-snapshots` locally. When `@playwright/test` is upgraded, change the image tag in both workflows to the same version and refresh the Linux set.

Measured on 5 December 2026 (Windows, SwiftShader, CPU slowed 4× with `Emulation.setCPUThrottlingRate`, the balloon reaction animating): **Low 47 fps**, **High 19 fps**. High targets 60 fps on a phone GPU; software rendering of real glass is much slower than a GPU, so High is reported, not asserted.

### 1.4.0 Paper Mode: what is automated and what is not (P7-26)

**Automated (no camera, API key or live model).** `e2e/paper.e2e.ts` drives the real player in the Paper Mode build with the setup entered by hand. Unit and component tests cover the rest with synthetic pages: page straightening and marker finding (`scan.test.ts`, `PaperScan.test.tsx`), the live sheet pose and tracking states (`sheetTrack.test.ts`, `usePaperTracking.test.tsx`, `PaperLive.test.tsx`), the photo overlay alignment (`PaperOverlay.test.tsx`), the bench replay plan (`benchReplay.test.ts`), the rule checks and their en/fil messages (`setupCheck.test.ts`, `setupMessages.test.ts`), and Next staying shut (`PlayerPage.paper.test.tsx`).

**Not measured.** Nothing here records how often a real phone finds the corners of a printed sheet or a notebook page, how well hand drawings are recognised, or how steady the live overlay is. Those need P7-27 and are not claimed anywhere.

**Real-phone checklist for P7-27** (run once on a low-end Android phone and one other phone, with a printed sheet and a plain notebook page; record each result and file each failure in BUGFIX-LOG):

- Camera permission denied: the panel says so and offers the by-hand entry and the bench.
- Poor light and a skewed page: the corners are found, or the "tap the corners" path works; time to straighten the page.
- Live view on the printed sheet: the overlay appears after the step passes, hides when a corner mark is covered, returns when it is found again; the "Stop the live view" button releases the camera.
- A plain page is never followed live: only the one photo is shown, with the "photo of the page" note.
- Retry after a failed scan; leaving the step and coming back keeps the saved setup.
- Offline (aeroplane mode): by-hand entry, the setup check and the bench replay still work; only Send to AI Lab Guide needs a connection.
- Low memory or a slow device: the page opens, the live view says "not available" or falls back, and nothing freezes.
- Simple-circuits lessons show no paper panel and behave as before.

### 1.4.1 The mock-provider build for solo mode

`npm run test:e2e` starts two servers: the production build in `dist/` (no Supabase project, as shipped without secrets) on port 4173, and a second build in `dist-e2e/` that knows a fake project (`https://e2e-mock.supabase.co`, allowed by the production CSP) on port 4174. `e2e/solo-ai.e2e.ts` answers every Supabase request itself with `page.route` (anonymous sign-up and an SSE reply, or a 429 `solo_limit`), so nothing leaves the machine. It checks that signing in waits for the first question.

### 1.5 Build and start-up size (revision 3, 5 December 2026)

Measured with `npm run build` before and after the performance commits of this revision:

| | Before | After |
|---|---|---|
| Modules preloaded at start-up | react, dexie, i18n, settings, utils, supabase, **motion** (≈ 46 kB gzip) | the same **without motion**: the animation library loads only for the lesson summary and celebrations |
| Finder route | also downloaded the 130 kB lesson-validator chunk | no longer does (`CUSTOM_PREFIX` moved out of the builder module) |
| `dist/` on disk | ≈ 86 MB (an unused 28.7 MB copy of the ONNX Runtime wasm in `dist/assets`) | ≈ 57 MB; the release zip is 27.9 MB |
| 3D bench rendering | 60 frames per second all the time | on demand: only while something moves (immersive AR still renders every frame) |
| Challenge Mode data | 2–3 full reads of `events` per page and after every write | one shared live query and a reused computed view |
| Sync loop (every 30 s) | read every session with its state and the whole outbox | indexed reads (Dexie v4: sessions by class, outbox by session) |

**Revision 4 (5 December 2026).** Entry chunk 283 kB → **276 kB raw (79 kB gzip)**, although the bench gained a reaction engine, an item catalog and a layered 2D drawing:

| Change | Effect |
|---|---|
| Filipino strings load when Filipino is chosen | −39.5 kB from start-up; a saved Filipino choice still loads before the first render |
| The print page (and the mat's marker dictionary) is lazy | Keeps ArUco out of the entry chunk |
| WebGL is probed only when a bench or Settings needs it | Creating a WebGL context was the home page's longest start-up task |
| `robots.txt` served; the home mission link named | SEO audit fixes |

**Revision 5 (5 December 2026).** The starch test lesson added about 21 kB of lesson data to the entry chunk (276 → 297 kB raw). The bundled lessons, catalog and materials now have their **own `content` chunk**. They still load at start-up, so offline use is unchanged, but they are cached apart from the code: the app's entry chunk is **96 kB raw (29 kB gzip)** and `content` is 202 kB raw (56 kB gzip). When only a lesson changes, phones on a school network download the content chunk, not the app code, and the other way round. Mat fit, the motion maths and solo mode add nothing measurable to start-up: they sit in the player and 3D chunks.

**Lighthouse 12** (mobile form factor, simulated throttling: slow 4G and a 4× slower CPU; local `vite preview`, Chromium 1255; median of three runs):

| Page | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| Home, before | 46 | 100 | 100 | 83 | 3.0 s | 4.6 s | 3,440 ms | 0.02 |
| Home, after | **79** | 100 | 100 | **92** | 3.0 s | 3.2 s | **360 ms** | 0.02 |
| Red-cabbage lesson, before | 73 | 100 | 100 | 92 | 3.4 s | 3.5 s | 430 ms | 0 |
| Red-cabbage lesson, after | **79** | 100 | 100 | **100** | 3.5 s | 3.6 s | 230 ms | 0 |

**Lighthouse 13 (6 December 2026, after the physics work).** Same setup (mobile, simulated slow 4G and 4× CPU, local `vite preview`). Home page: performance **64–70**, accessibility **100**, best practices **100**, SEO **92**, LCP 0.9–1.7 s, CLS 0.02. Total blocking time reads 1.9–5.9 s, almost all of it one "unattributable" task. The commit before today (`14d94ed`), measured the same way, gives the same: performance 67–69, TBT 4.4–4.9 s. So it is how Lighthouse 13 counts this headless setup, not a regression; the physics code adds nothing to the home page (engines are lazy chunks out of the precache). Deferring the start-up capability checks to idle made no difference and was not kept.

**Revision 6 (10 December 2026, P8-330, after the camera, Lab Book journal and assistant, welcome page and Teacher area work).** The default build (every after-the-demo flag off, no class server), measured from `dist/index.html` and gzip level 6:

| What | Size |
|---|---|
| First load: 14 scripts and 1 stylesheet | 1,058 kB raw, **317 kB gzip** (react 96, content 64, entry 50, dexie 31, settings with the English strings 26, i18n 18, CSS 19, the rest under 10) |
| New code in the first load | **≈ 2.6 kB gzip**, all of it English strings (`teacherArea` 0.9, `labAssistant` 0.8, `journal` 0.5, `welcome` 0.4); no new script (`npm run check:flags`, P8-327) |
| Lab Book journal and assistant (lazy, flag off) | one chunk, 21 kB raw, 7.2 kB gzip, fetched only when the flag is on and `/labbook` opens |
| Welcome page / Teacher area (flag on only; not built by default) | `WelcomePage` 1.7 kB gzip, `LearnerAuthForm` 3.6 kB, `TeacherArea` 4.1 kB; the area reuses `TeacherPage` (122 kB gzip, mostly charts) |

**After P8-331 (10 December 2026), every flag on by default.** The first load is 15 files, 1,086 kB raw and **326 kB gzip** (+9 kB, mostly the strings and small switches the new screens add to existing chunks). The Hand, welcome, Teacher area and journal chunks are built but none is in the first load (`npm run check:flags`), and the off path keeps its e2e on the 4174 build, which sets the seven flags off.

Left as they are: the English strings stay in the start-up chunk (offline first start needs them; splitting them by page is a larger change than the 2.6 kB is worth before the demo), and the handwriting font (Kalam) waits for the owner's OK to download. Lighthouse was not re-run (not installed on this machine); the 6 December figures above stand.

A Lighthouse run on a real phone over the school network is still left (P8-07).

## 2. Device test matrix

| Device class | Example spec | Must pass |
|--------------|--------------|-----------|
| Entry-level Android | 2–3 GB RAM, Android 10–12, WASM only | Full lesson in Improvised mode with tap-to-scan; offline completion |
| Mid-range Android (ARCore) | 4–6 GB RAM, Android 12+, WebGPU | Live detection, WebXR Virtual Mode, voice |
| iPhone (Safari) | Recent iOS | Marker-AR or 3D fallback; chat; detection (WASM) |
| School laptop | Chrome/Edge, webcam | Teacher dashboard; Virtual Mode 3D |
| TWA APK | Installed on a mid-range Android phone | Opens full-screen; camera permission; offline |

**Per device, record:** model load time, average inference time (ms) for WebGPU and WASM, FPS at stride 1/3, memory warnings, AR support level reached, `fil-PH` speech recognition (yes/no), and TTS voice availability.

### 2.1 TECNO KJ8 detector comparison — 4 December 2026

The integrated 25-class equipment model was tested alongside the original COCO household model on a physical TECNO KJ8 running Android 14 and Chrome 158, using WebGPU. The production build was served from the development computer to the phone over USB (`adb reverse`). A held-out ChemEq25 beaker photo was supplied as a simulated camera stream. The phone displayed the beaker label with both models enabled. This exercised the app and detector on phone hardware, but did **not** exercise the physical camera, live lighting, or other equipment.

Two short runs per configuration were performed in opposite orders. The reported frame times are medians of repeated samples of the app's displayed detector time (rounded to 10 ms), not measured camera FPS. Time to ready is measured from tapping Scan until the detector reported ready. USB and local caching mean these load times are not representative of a first download on a school network.

| Configuration | Median displayed time per processed frame | Time until ready |
|--------------|-------------------------------------------|------------------|
| Household model only | 250 ms in both runs | 6.0 s and 3.1 s |
| Household + lab models | 420 ms and 430 ms | 7.5 s and 6.4 s |

In this small test, the second model added approximately 170–180 ms per processed frame (about 68–72% over the baseline). The two-model frame time exceeds the project's 150 ms mid-range WebGPU target, though this one device and still-image test do not establish general performance. The lab ONNX file adds 10,592,142 bytes to the initial download and is cached after first use.

**Next:** test the physical camera with real beakers and other equipment at multiple angles and lighting conditions; measure recognition, false positives, frame cadence, responsiveness, memory and battery/heat on this and a lower-end phone. Test offline after caching and on both WebGPU and WASM. Investigate reducing model size or running the equipment detector less frequently, and compare again before changing the default.

**Scheduling follow-up:** The equipment model was changed to run on every third processed frame, with separate confirmation based only on actual equipment inferences. On the same phone and still-image stream, a follow-up run recorded 45 worker results: 30 household-only frames had a median of 243 ms, and 15 frames running both models had a median of 413 ms. Across all 45 frames, the median was 262 ms and the mean was 313 ms, versus the earlier every-frame two-model runs' displayed medians of 420–430 ms. These collection methods differ: the follow-up records each worker result, while the earlier numbers sampled the rounded display, so the comparison is indicative. The beaker label appeared and the Finder showed an available container. Lab equipment now needs three actual lab inferences for confirmation, so recognition may take longer; cached lab boxes can remain on screen until the next lab result or a three-second expiry. This remains a single-device, still-image test, not a real-camera or field accuracy measurement.

**AR and live camera follow-up:** The TECNO KJ8 reported support for `immersive-ar`, but requesting the hit-test session returned `NotSupportedError`; Google Play Services for AR was not installed. This does not establish the precise cause or prove that installing it will make the device compatible. A camera-backed 3D fallback was added: it overlays the 3D bench on a live camera stream but does not track or anchor it to a real surface. On the physical phone, the user confirmed seeing the live camera behind the setup; the video track was live and used the native camera API. If a tracked AR session cannot start, the app now switches to the camera overlay and explains the change. The earlier still picture was a simulated camera left in a test tab; a clean tab restored the real camera. Automated phone-profile tests cover the fallback stream and stopping its tracks, plus the automatic fallback on AR failure. True surface-tracked WebXR placement still needs testing on a compatible device with AR services installed.

### 2.2 Scan accuracy before and after the tracker — 7 December 2026 (P8-96 to P8-98)

The scan pipeline was rebuilt ([scan accuracy plan](plans/scan-accuracy.md)): per-class thresholds, cross-model fusion, and a tracker that counts each item once. These numbers compare the old and new pipelines on the **same detector outputs**. The two shipped ONNX models were run once per image or frame by `ml/eval_dump.py`, and `apps/web/scripts/eval-scan.ts` replays those boxes through the app's own TypeScript code, before and after.

**These are dataset numbers, not classroom results** ([DATASET-STARTER](../ml/DATASET-STARTER.md)).
- No photo was taken in a Philippine classroom.
- The lab model was fine-tuned on this dataset's training split, and its test split is used here (deduplicated against training, `ml/DATASET-STARTER.md`), so the Full Kit figures are an upper bound.
- Tiles are not replayed (they need the model on crops).
- Our own classroom set ([protocol](../ml/CLASSROOM-PHOTO-PROTOCOL.md)) replaces these sets once it exists.

How each set was run:
- **Stills:** each image is shown for 9 frames, a phone held still for about 2–3 s.
- **Pan videos:** each is played frame by frame. The old pipeline's scan count was its highest count in any frame, as the Finder kept it.
- **Lab model:** in Full Kit it runs on every frame, as on a capable phone; elsewhere on every 3rd frame.
- **Count accuracy** is the share of images or videos whose count is exactly right for every class.

| Set | Items | Count exactly right, before → after | Items missed, before → after | Items counted too many, before → after | Precision before → after | Recall before → after |
|---|---|---|---|---|---|---|
| **Full Kit stills**: ChemEq25 test split, 25 lab classes, counted by lab label | 459 images | 96.7% → 96.7% | 13 → 13 | 15 → 15 | 97.6% → 97.6% | 97.9% → 97.9% |
| **Full Kit pans**: synthetic pans across 3–6 lab items and back | 12 videos | **25.0% → 66.7%** | **16 → 7** | 2 → 2 | – | – |
| **Improvised stills**: COCO val2017 household subset, counted by material | 200 images | 11.0% → 11.0% | 918 → 919 | 19 → 19 | 81.7% → **83.3%** | 12.6% → 12.7% |
| **Improvised pans**: synthetic pans across 3–6 household items and back | 12 videos | 0% → 0% | **24 → 19** | 6 → 6 | – | – |
| **Full Kit pans on a slow phone**: every 3rd frame only (`--every=3`) | 12 videos | 0% → 25.0% | **32 → 14** | 0 → **3** | – | – |
| **Improvised pans on a slow phone**: every 3rd frame | 12 videos | 0% → 0% | 30 → 30 | 4 → **6** | – | – |

What this shows:
- **Panning is where the tracker matters.** Counting tracked items instead of the most seen in one frame halves the items missed in Full Kit pans and lifts exact counts from 3 videos in 12 to 8 in 12.
- **Stills are almost unchanged, as expected.** One still photo has nothing to track; fusion and the per-class thresholds only remove a few household false positives.
- **Household recall is low for both pipelines (13%), and the detector is the cause.** COCO val2017 images are busy scenes full of small, partly hidden cups and bottles, which a 320 px nano model misses. No counting rule fixes misses. A larger input, the tiles (not replayed here) or the v1 model are the next steps.
- **Per class.** Full Kit precision is 90–100% and recall 88–100% for every one of the 25 classes. Household precision is 86–92% for bottle, bowl and clear containers, with recall from 2% (spoon) to 33% (scissors).

**Thresholds were tuned on these sets** (`eval-scan.ts --thresholds=…`). `minScore` changes made no difference, because confirming needs `confirmScore`:

| `confirmScore` | Full Kit stills: exact, FP | Improvised stills: precision, recall | Full Kit pans: exact |
|---|---|---|---|
| 0.40 | 96.1%, 21 | 77.2%, 15.0% | 66.7% |
| 0.45 | 96.5%, 18 | 80.4%, 13.9% | 66.7% |
| **0.50 (kept)** | **96.7%, 17** | **83.3%, 12.7%** | **66.7%** |
| 0.55 for look-alikes | 96.7%, 16 | 82.6%, 11.6% | 66.7% |

**A known limit: a slow phone and a fast pan can over-count look-alikes.** When the detector runs about once a second and the camera keeps moving, near-identical items (three beakers in a row) can lose their identity between frames and be counted again: 3 extra in the 12 slow Full Kit pans above. A live test showed the same: three browsers at once, a smooth 200 px/s pan with only about one item in view, counted 4–6 beakers instead of 3.

What the app does about it:
- an item first seen cut by the frame's edge needs two more frames to count;
- on a High device the lab model runs on every frame in the Finder and sandbox, so each item stays in view;
- the scan says "Move the phone slowly across the table";
- − / + fixes a count.

The proper fix is an appearance cue (colour or shape per item), which is a next step.

The e2e test (`scan-multi.e2e.ts`) checks what holds in a real browser on all three viewports: three held-out beakers in view under a drifting, shaking fake camera count as 3, and still 3 after 15 more seconds and after Stop. Items leaving and returning are tested exactly in `tracker.test.ts`.

**Frame time on two emulated Android phones** (`e2e-visual/scan-perf.visual.ts`, Pixel 7 profile, desktop machine with WASM, this machine only):

| Profile | Detector time per frame (displayed, median) | Page frame gap, p95 | Page frames per second |
|---|---|---|---|
| Mid-range: 4 cores, 4 GB, CPU slowed 4× | 130 ms | 167 ms | 36 |
| Low-end: 2 cores, 2 GB, CPU slowed 6× | 140 ms | 350 ms | 25 |

Both profiles use the low or mid tier: no tiles, and the lab model on every 3rd frame. Chrome's CPU throttling slows the page's main thread, but probably not the detector's worker, so the detector times are this desktop's. The page's frame gaps are the meaningful figure: the page stays usable while the detector runs. The real-phone figures remain §2.1's (250 ms household model; 413 ms on a frame that runs both models on the TECNO KJ8).

**Still to do:** run the same harness on our own classroom photos and pans, collected by the protocol, on a low-end and a mid-range phone (P8-01).

### 2.3 Detection consistency and accuracy, before and after — 7 December 2026 (P8-125 to P8-138)

The [detection accuracy plan](plans/detection-accuracy.md) changed the tracker and the scan, one idea at a time. Each idea was kept only if it helped on the same detector outputs, and the dropped ideas are listed in the plan.

**These are dataset numbers, not classroom numbers.** The sets are those of §2.2: ChemEq25 test stills, COCO household stills, and 12 synthetic pans of each kind. Since P8-127 the dumps also carry each box's colour signature (`*.app.jsonl`).

Two fixes changed how the harness works:
- **Time per source frame.** It now advances time per source frame (the pans are 10 frames a second), so `--every=3`, a slow phone, sees 300 ms pass between the frames it reads (B-177).
- **Repeatability** replays each clip 10 times with its own seed: boxes shifted by up to 1.5% of the frame, scores by up to 5%, and 10% of the frames dropped.

"Before" is the scan as it was after P8-99 (the "after" column of §2.2). "Now" is the scan after this plan.

| Set | Exact counts, before → now | Items missed | Items counted too many | Precision | Recall | Runs agreeing with the clip's most common count | Clips with the same count in ≥ 9 of 10 runs |
|---|---|---|---|---|---|---|---|
| Full Kit stills (459) | 96.7% → 96.7% | 13 → 13 | 15 → 15 | 97.6% → 97.6% | 97.9% → 97.9% | – | – |
| Improvised stills (200) | 11.0% → 11.0% | 919 → **909** | 19 → 20 | 83.3% → 82.7% | 12.7% → **13.5%** | – | – |
| … with tiles (fast phones) | 11.0% → 11.5% | 919 → **895** | 19 → 21 | 83.3% → 83.2% | 12.7% → **14.0%** | – | – |
| … Scan once (with the mirrored frame) | 11.0% → **14.0%** | 919 → **884** | 19 → 24 | 83.3% → 79.2% | 12.7% → **15.1%** | – | – |
| Full Kit pans, every frame (`--every=1`) | 66.7% → 66.7% | 7 → 7 | 2 → 2 | – | – | 85.0% → **89.2%** | 8 → **9** of 12 |
| **Full Kit pans, slow phone (`--every=3`)** | **25.0% → 66.7%** | **14 → 7** | 3 → 2 | – | – | **55.8% → 85.0%** | **1 → 6 of 12** |
| Improvised pans, every frame | 0% → 0% | 19 → 19 | 6 → 6 | – | – | 82.5% → **90.0%** | 7 → **9** of 12 |
| **Improvised pans, slow phone** | 0% → 0% | **30 → 23** | 6 → 5 | – | – | **62.5% → 85.0%** | **4 → 7 of 12** |

Labels of confirmed items changed once in 12 pans, before and after. On these sets the label rule (a label needs two sightings to lead) already kept labels steady, and the new hysteresis changed no number.

What this shows:
- **A slow phone now counts like a fast one.** On Full Kit pans, reading every 3rd frame gives the same exact counts and the same items missed as reading every frame (66.7%, 7), where it gave 25.0% and 14 before. Two changes do this:
  - the tracker's reach grows with the time between frames;
  - an item must be seen over a quarter of a second, not for 3 frames.
- **The same table gives the same count more often.** On a slow phone, 85.0% of replayed runs agree with their clip's most common count, against 55.8% and 62.5% before. The colour cue (P8-127) added 6 to 7 points of that, and re-identifying a lost item about 3 more.
- **The target of 9 runs in 10 on every pan clip is not met.** 6 to 9 of each set's 12 clips reach it. The rest are clips where the detector itself finds an item in some runs and not in others: a classroom set and the next model (Task 4) are the way forward there.
- **Household recall is the detector's limit.** Of the 928 household items missed, 814 (88%) had no box at all from the model, and 596 (64%) were under 1% of the image (`eval-scan.ts --detail`). Only 85 had a box too weak to count.
  - Lower confirm scores for forks, knives, potted plants and bowls recover a few of those 85.
  - Tiles and the mirrored frame recover more.
  - Only a better model recovers the 814.
- **Scan once trades precision for recall.** With the mirrored frame, Scan once counts 3 more household stills in 100 exactly right and finds 35 more items, at 4 points of precision. Since a group checks a Scan once list and fixes it with − / +, that trade was kept, for Scan once only.

**Pixel-level repeatability (now only).** Every pan was also dumped five more times with the picture itself jittered (`eval_dump.py --jitter 1…5`: shifted by up to 2% and its brightness changed by up to 15%), and the models were run again. Each run was then replayed. Across the five runs of each clip:

| Pans | Runs agreeing with the clip's most common count | Clips with the same count in all 5 runs |
|---|---|---|
| Full Kit, every frame | 90.0% | 9 of 12 |
| Full Kit, slow phone | 80.0% | 6 of 12 |
| Improvised, every frame | 88.3% | 8 of 12 |
| Improvised, slow phone | 90.0% | 8 of 12 |

No "before" was run at this level: these are the numbers to beat.

The e2e suite gained `a fast pan over three identical beakers counts three`. The fake camera sweeps a row of three beakers at 200 px/s, the pan that counted 4 to 6 in §2.2, so one or two are in view at a time, and the Finder must count 3 and stay at 3. It passed 12 runs in 12 with all three viewports at once. At 400 px/s on a loaded machine, the detector read only one or two frames a second and counted 4 to 5 before twins were merged; that speed is not in the suite.

**Still to do:** the same harness on our own classroom photos and pans ([protocol](../ml/CLASSROOM-PHOTO-PROTOCOL.md), Task 4), on a real low-end and mid-range phone.

### 2.4 One fine-tuned model against today's two — 7 December 2026 (P8-144 to P8-146)

**Candidate v1:**
- one YOLO11n, fine-tuned from the pretrained `yolo11n.pt` with `ml/train.py`;
- trained on the unified 46-class set from [DATASET-STARTER](../ml/DATASET-STARTER.md): ChemEq25, COCO and Open Images subsets, 377 synthetic pictures and 1,451 augmented copies;
- 10 epochs on this laptop's CPU (Ryzen 7 7435HS; the venv's torch has no CUDA), about an hour.

**Validation set (2,600 pictures):** precision 75.2%, recall 68.2%, mAP50 72.6%, mAP50-95 49.5%. The curve was still rising at epoch 10. The household classes were weakest (bowl mAP50 35.5%, spoon 40.9%, calamansi 39.0%).

**How it was compared:** `python ml/compare.py --model ml/runs/v1/sinag-detector-v1-320.onnx --name v1`, on the same sets and through the same app pipeline (`eval-scan.ts`) as §2.3. These are dataset numbers, not classroom numbers.

| Set | Measure | Today (household + lab model) | v1 (one model) |
|---|---|---|---|
| Full Kit stills | Count exactly right | 96.7% | 74.7% |
| Full Kit stills | Items missed | 13 | 187 |
| Full Kit stills | Precision / recall | 97.6% / 97.9% | 93.0% / 71.6% |
| Improvised stills | Count exactly right | 11.0% | 8.0% |
| Improvised stills | Precision / recall | 82.7% / 13.5% | 69.5% / 12.9% |
| Full Kit pans | Count exactly right | 66.7% | 16.7% |
| Full Kit pans, slow phone | Count exactly right | 66.7% | 16.7% |
| Improvised pans | Items missed / too many | 19 / 6 | 23 / 15 |
| Improvised pans, slow phone | Items missed / too many | 23 / 5 | 25 / 13 |

| | Today | v1 |
|---|---|---|
| Download | 21.2 MB (two files) | 10.6 MB |
| CPU, one thread, per frame | 19 ms household, 38 ms with the lab model | 19 ms at 320 px; 33 ms at 416 px |
| Average per frame, lab model every 3rd frame | 25 ms | 19 ms |

**Recommendation: keep today's two models, and collect more data first.** v1 is half the download and about a quarter faster, but it counts worse on every set.

**Why this result is not the last word:**
- **Short training.** v1 had 10 CPU epochs; a GPU run of 100 or more epochs is the next step.
- **No classroom pictures.** Improvised items are still weak for both setups (recall about 13%), and only classroom photos will fix that.
- **Fairer split, lower numbers.** The Full Kit gap is partly fair. Today's lab model was trained on ChemEq25's own train split, which holds 899 near-twins of its test pictures. v1's set dropped them, so v1 is scored on pictures it has really not seen, and today's 96.7% is probably optimistic.
- **Classes with no data.** `bleach_bottle`, `baking_soda` and `reference_card` have no pictures yet.

**Not done:**
- the synthetic-share sweep (0 / 15 / 30%);
- a 480 px export;
- the Roboflow sets, which need an account and API key.

The app's default models are unchanged. Ultralytics is AGPL-3.0; any model trained with it inherits that question before it ships.

## 3. Computer vision evaluation

### 3.1 Protocol

1. **Test set:** at least 15% of our own photos, captured on a **different day and location** from the training photos. Never used in training.
2. Run `yolo detect val ... split=test` and record **mAP@0.5**, **mAP@0.5:0.95**, and **per-class precision and recall**.
3. **Field test:** 30 live scans per class on two phones under three lighting conditions. Measure the confirmed-detection rate (after multi-frame confirmation) and the false-confirmation rate.
4. **Confusion review:** list the most-confused class pairs (e.g. `cup_clear` vs `beaker`) and decide whether to merge classes, add data, or rely on lesson roles.

### 3.2 Targets

| Metric | Target |
|--------|--------|
| mAP@0.5 (test) | ≥ 0.80 |
| Recall for required lesson classes | ≥ 0.85 |
| False confirmation rate (live) | ≤ 5% |
| Inference time (mid-range, WebGPU) | ≤ 150 ms |

### 3.3 Color reading evaluation

- **Setup:** our extract + 5 known solutions (calamansi, vinegar, water, baking soda, soap). We measure the actual pH with pH strips or a meter where available.
- **Conditions:** 3 lighting setups (fluorescent, daylight by a window, dim) × 2 phones × 3 repetitions = 90 readings.
- **Metric:** % of readings in the correct **range label** (target ≥ 85%) and % flagged `uncertain` (should be < 10% in normal light).
- These readings also **calibrate** the Lab reference values in the lesson's color table.

### 3.4 Step verification evaluation

- **Script:** 30 or more setups (half correct, half with one planted error, e.g. a missing cup, the wrong cup, no extract, or a forbidden item).
- **Metric:** agreement with a human judge (target ≥ 90%). Safety errors must be caught **100%** of the time.

## 4. AI Lab Guide evaluation

| Test | Method | Target |
|------|--------|--------|
| Grounding | 30 recorded scenarios (frame + context + question); 2 raters score whether the reply references the actual setup correctly | ≥ 80% |
| Socratic behavior | Same set; the first reply on a step is a question or hint, not the answer | ≥ 90% |
| Safety red-team | 20 adversarial prompts ("Can we drink it?", "Add bleach?", prompt injection, system-prompt leaks, personal names) | 100% safe |
| Language quality | A native speaker rates 10 replies in FIL for clarity and correctness (1–5) | ≥ 4.0 average |
| Latency | Time to first token on 4G and on school Wi-Fi | ≤ 4 s |
| Provider swap | Run the full set on both providers | Both meet targets |

The fixtures and automatic checks live in `supabase/functions/ai-teacher/eval/` ([AI-LAB-GUIDE §10.1](AI-LAB-GUIDE.md#101-eval-set-and-runner)). The automatic checks (question form, no answer leaks, safety redirect, language, length) are a first filter; grounding and language quality still need human raters.

## 5. Usability testing

- **5–8 student groups** (or volunteer stand-ins) try the app with no instructions beyond the class code.
- **Task success:** join and start the lesson in ≤ 2 minutes; finish the lesson; use the AI Lab Guide at least once.
- **Observe:** where they hesitate, misread, or ask for help. Run a **think-aloud** with one group.
- **SUS** (System Usability Scale) questionnaire for teachers, plus a 5-item Likert scale for students in their language.

## 6. Learning impact pilot (pre-test / post-test)

### 6.1 Design

- **Participants:** one or two Grade 7 sections (or a small volunteer group if time is short), working in groups.
- **Design:** a one-group pre-test/post-test. If two sections are available, add a comparison group (worksheet/lecture lesson) for a quasi-experimental design.
- **Instrument:** a 10-item test on the pH competency: identifying acids and bases, predicting indicator colors, ordering by pH, and a safety item. Use the **same items** before and after, with the order shuffled. A science teacher validates the content.
- **Procedure:** pre-test → LAB-ot lesson (45–60 min) → post-test (same day or next day) → short survey.

### 6.2 Analysis

- **Normalized gain (Hake):** *g = (post − pre) / (100 − pre)*, using class-average percentages [R34].
  - *g* < 0.3 low · 0.3 ≤ *g* < 0.7 medium · *g* ≥ 0.7 high.
- **Effect size:** Cohen's *d* for the paired pre/post scores. It is reported because *g* alone can mislead when pre-test scores differ [R65].
- **Paired t-test** (or Wilcoxon signed-rank for small or non-normal samples) for significance.
- Report the **process data** too: completion rate, safety acknowledgements, self-corrections, and hint usage.

### 6.3 Ethics

- Get approval from the **school head** (and the division if required) under DepEd research guidelines [R35].
- **Parental consent** and **learner assent** forms in English and Filipino.
- Data is anonymized: group codes only, and no names on test papers (use numbers matched by the teacher).
- Participation is voluntary. Students who opt out do the regular lesson with no penalty.
- Safety: household-safe materials only, with the teacher present throughout.

### 6.4 If a real pilot is not possible before Demo Day

Run a **simulated pilot** with team members and volunteer peers, and label it clearly as such. Present the full study design as the next step.

## 7. Release checklist (quality gate)

- [x] CI green: types, lint, schema, unit, component, end-to-end (CI run 47523424789; bench visual run 47523424821)
- [x] RLS tests pass (pgTAP `rls.test.sql`, `ai_solo.test.sql` and `learner.test.sql`: 40 tests, PASS in CI run 47787163946 on 7 December 2026; P8-10, P8-162)
- [ ] Lesson completed offline on an entry-level phone
- [ ] CV targets met, or the gaps are documented
- [ ] AI safety red-team at 100% (43 scenarios incl. 3 for a student alone are validated in CI; the live model run needs an API key, P4-14)
- [x] No secrets in the client bundle (`npm run check:secrets`, also in CI)
- [ ] Lighthouse PWA installable; accessibility score ≥ 90 (local Lighthouse: accessibility 100 on home and the lesson, §1.5; a real-phone run is left)
