# Plan: Hand mode, try-out, tuning, hands in the camera view, and the decision

**Status:** built behind the flag, off (10 December 2026); real phones and hands not checked · **Branch:** `main` · **Tasks:** P8-276 to P8-282, P8-295 to P8-300

> **Update, 10 December 2026 (P8-331):** `VITE_FEATURE_HAND_TRACKING` is on by default, so the demo build has Hand mode; it is still not checked on a real phone, so try it there before showing it. What follows records the plan as it was written.
> Related: [bench-ux-research](bench-ux-research.md) (P8-174 to P8-181, where Hand mode was built) · [bench-hands-on-pour](bench-hands-on-pour.md) · [camera-ar-layout](camera-ar-layout.md) · [PRIVACY-AND-SAFETY](../PRIVACY-AND-SAFETY.md) · [ARCHITECTURE](../ARCHITECTURE.md)

`VITE_FEATURE_HAND_TRACKING` **stays off by default** in every task here. The default build has no Hand code (`npm run check:flags`), and [DEMO.md](../DEMO.md) keeps "Hand mode stays off".

## Where Hand mode stands

- `features/bench/input/hand.ts`: the pure logic. Pinch ratio (thumb tip to index tip, over wrist to middle knuckle) with hysteresis (on < 0.25, off > 0.35, held 2 frames), a fist test, the wrist roll counted from the grab, One-Euro smoothing (1.0 / 0.02 / 1), and the idle → hover → grabbed → tilting machine (`HandMachine`), which drops what it carries after `LOST_FRAMES = 6` frames with no hand.
- `useHandTracker.ts`: the front camera at 640×480 and MediaPipe's hand landmarker (GPU, then CPU) on the main thread, with an fps watchdog (under 12 fps or over 80 ms for 3 s: CPU, then back to Touch & mouse with a note).
- `HandLayer.tsx`: the mirrored preview, the coaching line and the cursor. Intents become pointer events (`pointerBridge.ts`), so a hand pour scores and logs like a touch pour.
- `HandLayer` (front camera) is blocked with the camera overlay on (`'camera'`) and in a Shared AR room (`'room'`), in `Bench.tsx`. Over the camera overlay, `HandCamera` takes over on the mat (Task 6).
- **Tuned only on synthetic poses** (`hand.fixture.ts`). No real camera has ever been through it.

## Task 2: try it now (P8-276, P8-277)

No change to the default build. Everything is local to your machine.

### Run the flag build on the laptop

1. Start **web-hand** from `.claude/launch.json`. It sets `VITE_FEATURE_HAND_TRACKING=true` for its own build only, builds to `apps/web/dist-hand` (gitignored) and serves it on port 4176. By hand, in PowerShell:
   ```
   $env:VITE_FEATURE_HAND_TRACKING='true'; npm run build -w apps/web -- --outDir dist-hand; Remove-Item Env:VITE_FEATURE_HAND_TRACKING
   npm run preview -w apps/web -- --outDir dist-hand --port 4176 --strictPort
   ```
2. Putting the flag in `apps/web/.env.local` also works, but then every local `npm run build` has Hand mode and `npm run check:flags` fails, so take it out again afterwards. Never put it in `.env.example`.
3. Check the assets are served (both should say 200):
   ```
   curl -I http://localhost:4176/mediapipe/0.10.17/vision_wasm_internal.wasm
   curl -I http://localhost:4176/models/hand-landmarker-float16-v1.task
   ```
4. Open a Virtual lesson with a pour step (Natural pH Indicator: Red Cabbage, step "Vinegar into Cup B"), keep **3D over camera off**, open **Bench tools**, choose **Hand**.

### Open the same build on your phone

The camera needs a secure context (HTTPS or `localhost`). The project has no tunnel, and these two ways need no new dependency:

**A. USB cable (best: the phone really sees `localhost`)**
1. On the phone: Settings → About phone → tap Build number 7 times → Developer options → USB debugging on.
2. Connect the cable and allow the laptop.
3. On the laptop (Android platform tools):
   ```
   adb reverse tcp:4176 tcp:4176
   ```
4. On the phone's Chrome open `http://localhost:4176`.

**B. Same Wi-Fi, no cable (Chrome on Android)**
1. Serve on the LAN:
   ```
   npm run preview -w apps/web -- --outDir dist-hand --port 4176 --strictPort --host
   ```
2. Find the laptop's address (`ipconfig`, the IPv4 of the Wi-Fi adapter, e.g. `192.168.1.23`).
3. On the phone open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://192.168.1.23:4176`, set it to Enabled, relaunch Chrome.
4. Open `http://192.168.1.23:4176`. Undo the flag when you are done.

Windows may ask to let Node through the firewall for B; allow it on private networks only.

### What to try (each on the laptop and the phone)

1. Coaching shows "Show one hand to the camera", then "Pinch over a bottle…".
2. Pinch over the vinegar bottle: it lifts and follows the hand.
3. Roll the wrist (like pouring from a glass): the gauge reaches the 70° pour and Cup B fills.
4. Open the hand: the bottle goes back down.
5. Pick it up again and make a fist: nothing is poured, the bottle goes back.
6. Move the hand out of the picture while carrying: the bottle goes back and the note says why.
7. Dim the light; try the other hand.
8. Note the fps and GPU or CPU: the Hand panel shows them under the coaching line ("GPU · 24 fps"), and whether it switched to CPU or back to Touch.

### Try-out log

| Date | Device | Browser | Light | GPU / CPU | fps | Pinch | Pour | Open / fist | What failed |
|---|---|---|---|---|---|---|---|---|---|
| 9 Dec | Laptop (browser pane, Chromium, fake camera) | Chromium | n/a | *see P8-277 below* | | n/a (no hand) | n/a | n/a | The pane's camera is a test pattern: coaching and loading only |
| | Your laptop, real webcam | | | | | | | | |
| | Low-end Android phone | | | | | | | | |
| | Mid-range Android phone | | | | | | | | |
| | High-end phone | | | | | | | | |

### P8-277 laptop rows (filled 9 Dec)

The browser pane on the laptop has no real camera (Chromium's fake device shows a test pattern), so it can only check that the flag build loads the runtime from LAB-ot, coaches and stops. That is what `hand.e2e.ts` checks too. The pinch, pour, open and fist rows need a real hand: they are left for you, with the readout ("GPU · 24 fps") added to the Hand panel for the log.

## Task 3: tune from real hands (P8-278 to P8-282)

### Recorder (P8-278)

Flag builds only, and only with `?handrec=1` in the address (for example `http://localhost:4176/play/…?handrec=1`). Under the Hand panel a dashed box appears:

1. pick what you'll try (`pinch-carry-release`, `slow-pour`, `fast-pour`, `fist`, `hand-leaves`, `low-light`, `left-hand`);
2. type the device and light (no names);
3. **Record**, do it once, **Stop**, then **Download trace**.

The file is `{ v: 1, scenario, hand, source: "recorded", w, h, note, frames: [{ t, lm: [[x, y, z] × 21] | null }] }`: only the points MediaPipe returns and a time per frame, kept in memory until you download it. The recorder never touches the video picture. Send me the files you are happy to share; I commit only the ones you approve, to `apps/web/src/features/bench/input/traces/`, and the replay test picks them up.

### Replay and measures (P8-279, P8-280)

`trace.ts` `replay()` runs a trace through `HandMachine` with one bottle on the left of the picture and the cups on the right, and measures:

- carries started, and carries that ended early (**drops**: a flicker of the pinch let it go);
- **false cancels**: a fist or a lost hand the scenario did not ask for (a hard pinch curls the other fingers, and the old fist test read that as a fist);
- the highest tilt, and whether the **first** carry reached the 70° pour;
- **jitter**: the cursor's frame-to-frame change in velocity (px, at 640×480);
- **lag**: how far the cursor trails the raw pinch point on average (px).

`hand.replay.test.ts` checks every trace does what its scenario says with the tuned values. `HAND_REPORT=1 npx vitest run src/features/bench/input/hand.replay` prints the table below, and `HAND_SWEEP=1` prints the One-Euro sweep.

### Before and after (P8-281): SYNTHETIC traces only

These traces are made in code (`trace.fixture.ts`) with the faults the brief expects: jitter, single lost frames, a pinch that opens for 2–3 frames in dim light, fingers that curl during a hard pinch, a mirrored left hand and a hand that leaves the picture. **They are not recordings.** The table will be rebuilt from your recordings before anything is decided.

| Scenario | Before (P8-178 values) | After (P8-281 values) |
|---|---|---|
| pinch-carry-release | pass · jitter 0.89 px · lag 18.2 px | pass · jitter 0.79 px · lag 19.5 px |
| slow-pour | pass · tilt 101° · jitter 0.68 · lag 17.9 | pass · tilt 101° · jitter 0.63 · lag 19.5 |
| fast-pour | **FAIL**: a hard pinch read as a fist, cancelled at 27° | pass · tilt 99° |
| fist | pass | pass |
| hand-leaves | pass | pass |
| low-light | **FAIL**: a 2-frame flicker dropped the bottle, picked up again, never poured | pass · tilt 104° |
| left-hand | pass · tilt 104° | pass · tilt 104° |

What changed (`HAND_TUNING` in `hand.ts`; the old values stay as `LEGACY_TUNING`, Francis's and mist's P8-178 work kept as the baseline):

| Value | Before | After | Why |
|---|---|---|---|
| Pinch on / off | 0.25 / 0.35 | 0.28 / 0.42 | A wider gap between on and off, so a ratio wandering around 0.35 does not toggle |
| Frames to let go | 2 | 5 (about 0.17 s) | A pinch that opens for 2–3 frames no longer drops the bottle; opening the hand still lets go quickly |
| Frames before "hand lost" | 6 | 10 (about 0.33 s) | A single missed detection no longer puts the bottle back |
| Fist test | 3 curled fingers | 3 curled fingers **and** the thumb off the index tip | A hard pinch curls the other fingers too |
| One-Euro min cutoff / beta | 1.0 / 0.02 | 0.8 / 0.1 | Swept 25 pairs: 12% less wobble for 7% more lag; on real hands this may move |

**The mirrored left hand does not roll the wrong way**: the tilt is the size of the roll from the grab (`Math.abs`), so either direction pours. The flip side is that rolling away from the cup also pours; real traces will say whether that confuses anyone.

### Cursor and coaching (P8-282)

- A ring round the hand cursor fills as the fingers close; full means a pinch.
- On the 2D bench the item under the cursor glows (`data-hand-hover`). The 3D bench has no DOM per bottle, so its hover label comes with Task 5 (labels) and Task 6.
- When a carried bottle is put down, the coaching line says why: "Hand left the camera…", "Hand opened…", "Fist: the bottle went back without pouring."
- The readout under the coaching line shows GPU or CPU and the fps.

## Task 6: reach into the camera view (P8-295 to P8-299), behind the Hand flag

Built on 9 Dec; **checked on synthetic data and unit tests only**. No real hand has been in front of the back camera, and the laptop has no back camera.

| ID | What | Where |
|---|---|---|
| P8-295 | One camera: `useHandTracker` takes the overlay's back-camera `<video>` (`external`), opens no stream, does not mirror, and never stops the overlay's stream. The mat's marker worker marks each frame it captures (every 120 ms) and the hand model skips that frame (`frameShare.ts`). The readout shows the hand fps; the dev build adds the palm depth | `useHandTracker.ts`, `frameShare.ts`, `useMatTracking.ts` |
| P8-296 | Pinch to scene: a landmark goes to the screen through the overlay's cover crop (`frameToClient`), and the 3D scene's own raycaster, already posed on the mat by `AnchorToMat`, picks what is under it, as it does for a finger. `rayToTray`, `pickItem`, `palmDepthMm` (palm 5 to 17 ≈ 80 mm, 63° field of view) and `depthOrder` (front, behind, level within 60 mm) are pure and tested. **Depth is shown, not used to block a grab**: the 80 mm palm and the 63° lens are typical values, not measured, so blocking on them could refuse good grabs until real traces calibrate them | `handScene.ts` |
| P8-297 | Grab, carry and tip go through `PointerBridge`, the touch path, so scoring, logging and Shared AR rules are unchanged. A hover moves the pointer over the scene, which shows the item's label where labels are on (Task 5) | `HandCamera.tsx` |
| P8-298 | The cursor and ring are drawn over everything. The occlusion mask: a 2D canvas over the WebGL picture copies the video's pixels inside the hull of the 21 points, 12% wider, so a real finger covers a bottle. Only at 20 fps or more; canvas only, nothing kept | `HandCamera.tsx`, `handScene.ts` (`hull`, `widen`) |
| P8-299 | The hand works over the camera only when the overlay, the mat and Hand are all on; before the mat is found it says "Hand mode works over the camera once the mat is found". A slow or failed model, or no hand for 5 s after one was seen, goes back to Touch & mouse with a note. Not in WebXR (an immersive session gives the page no camera frames; Chrome's raw camera access is Android-only and behind a feature, so it is noted, not built) and not in a Shared AR room | `VirtualBench.tsx`, `Bench.tsx` |

What only a phone can tell: the fps of the marker and the hand together on a mid-range phone, whether the cover mapping puts the cursor on the fingertip, whether the mask lines up, and whether a pinch over a real mat picks the right bottle.

## Task 7: the case for turning it on (P8-300)

Hand mode is never the only way to do anything: Touch & mouse, Buttons and the keyboard do every step, and Hand falls back to Touch & mouse on any failure.

### Checklist before the flag goes on

| Check | How | State |
|---|---|---|
| Low, mid and high-end phones: fps of the model (and with the mat, of both) | The readout under the coaching line, 2 minutes each | **not done** (needs phones) |
| Pours that work on the first try | Record traces with `?handrec=1` (P8-278), replay them (`hand.replay.test.ts`) | **synthetic only** (7 of 7 pass after tuning) |
| Battery and heat over 10 minutes | Settings → Battery before and after; touch the back | **not done** |
| The first download (about 17 to 22 MB) on mobile data | DevTools network on a phone, cold cache | **not done**; the size is from the asset list |
| The cursor on the fingertip and the mask on the hand over the camera | Look, on a phone, on the printed mat | **not done** |
| Hand is never the only way | The bench's buttons and keys 1–9/U pour into every cup and stand cups up (`BenchControls.tsx`); `modes.e2e.ts` switches modes mid-step and `bench3d.e2e.ts` "Buttons and View only" checks them | **verified in e2e** (9 Dec) |

### Recommendation

**Keep `VITE_FEATURE_HAND_TRACKING` off for the demo.** What is verified is the logic (unit tests, synthetic traces, the one-camera scheduler, the screen and depth sums). Nothing has met a real hand. After the demo, the next step is an opt-in under Settings → Interaction, in a build with the flag on, once the phone rows above are filled in.

