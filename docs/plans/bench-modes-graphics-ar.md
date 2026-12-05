# Plan: bench modes (2D/3D/AR), graphics settings and AR interaction

**Status:** built 5 December 2026 (all tasks done; real-phone QA below is left to the team) · **Branch:** `feat/bench-modes-graphics-ar` · **Tasks:** P8-12 to P8-24

> Related: [ARCHITECTURE §7](../ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain) · [PHASE-TASKS](../PHASE-TASKS.md) · [TESTING-AND-EVALUATION](../TESTING-AND-EVALUATION.md)

## Why

The virtual bench runs only as a three.js scene. three.js 0.187 needs **WebGL 2**, and the bench had no WebGL check and no error boundary. A phone without WebGL 2, or one whose GPU drops the context under memory pressure, got a blank box or the route error page. That hits exactly the low-cost Android phones and older school PCs LAB-ot is meant for. The scene also redrew at 60 fps even when nothing moved, used the same expensive glass material everywhere, and once a tray was placed in AR it could not be moved, turned or resized. Pouring worked only by tapping.

## Outcome

- **2D bench.** An interactive SVG bench with the same props as the 3D one. It is chosen automatically when WebGL 2 is missing, when the compatibility preset is on, or when 3D fails at run time. Anyone can also pick it by hand.
- **Graphics settings.** Presets Auto, Low (the compatibility mode), Medium and High, plus advanced toggles. Auto picks a tier from the device and steps down (never up) when the frame rate stays low.
- **Direct manipulation.** In the 3D view, the camera overlay and WebXR AR you can drag and tilt a bottle to pour, and pinch, twist and drag the tray. Two other modes are available: **Buttons only** (the current controls) and **View only** (for teacher demos). Tap-to-pour keeps working in every mode that can pour.

Pours still go only through `onPour(sourceId, cupId)`. Lesson content and the scoring/rules engine are unchanged.

## Tasks (in order, one commit each, or a few when a task is large)

| ID | Task | Files | Tests |
|----|------|-------|-------|
| P8-12 | **WebGL detection.** Adds `webgl` (WebGL 2 available, as three.js needs it) and `webglVersion` (0/1/2) to the capabilities. The probe uses a throwaway canvas (webgl2, then webgl, then experimental-webgl) and frees its context. A Settings Device badge shows the result. | `lib/capabilities.ts`, `pages/SettingsPage.tsx`, locales | `lib/capabilities.test.ts` |
| P8-13 | **Shared bench module.** Moves the types, the props, a `useBenchPour` hook (picked source, last cup, reset per step), the target labels and the colour summary into a shared module, and the source radiogroup, "Pour into" buttons and aria-live summary into `BenchControls`. Both benches use them, so they can't drift apart. The module has no three.js. | `features/virtual/bench-shared.ts`, `BenchControls.tsx`, `VirtualBench.tsx` | `bench-shared.test.ts` |
| P8-14 | **Bench2D.** A self-drawn SVG side view, styled like `StepIllustration` (`currentColor`, theme variables). It supports pointer-event drag with tilt, a drop-target highlight, pour on release, tap source then tap cup, a colour fade, the balloon, and labels above the cups. Draggables use `touch-action: none`. It honours reduced motion and imports no three.js. | `features/virtual/Bench2D.tsx` | `Bench2D.test.tsx`: drag, tap and keyboard each call `onPour` with the right ids; axe |
| P8-15 | **View choice.** A `benchView` setting (`auto`/`3d`/`2d`). `chooseBenchView()` returns 2D when WebGL 2 is missing or the effective graphics tier is Low. The bench gets a 2D/3D toggle, and the AR and camera-overlay buttons show only in 3D. | `lib/benchView.ts`, `features/virtual/Bench.tsx`, `pages/PlayerPage.tsx` | `benchView.test.ts` |
| P8-16 | **Runtime fallback.** `BenchBoundary` catches render errors, chunk failures after `lazyRetry`, canvas creation failures and `webglcontextlost`. It switches to 2D with the notice "3D isn't available on this device, showing 2D". | `components/ErrorBoundary.tsx`, `features/virtual/Bench.tsx`, `VirtualBench.tsx` | `ErrorBoundary.test.tsx`; e2e `bench2d.e2e.ts` (WebGL disabled by an init script: the lesson renders in 2D and can be completed) |
| P8-17 | **Settings v2.** Adds `graphics` (`preset`, `sharpness`, `antialias`, `realisticGlass`, `labels3d`, `animations`), `benchView` and `arInteraction`. The persist version becomes 2. `migrate` fills defaults for v1 saves and keeps the `hil` → `fil` migration. | `lib/settings.ts` | `settings.test.ts` (v0/v1 → v2) |
| P8-18 | **resolveGraphics.** A pure function `resolveGraphics(settings, caps, perf)` that returns the effective quality. Auto uses `deviceMemory`, `hardwareConcurrency`, WebGL and screen size, and the performance tier only ever lowers it. | `lib/graphics.ts` | `graphics.test.ts` (device profiles) |
| P8-19 | **Apply graphics.** Sets Canvas `dpr`, `gl.antialias` and `frameloop` (`demand` on Low), physical or standard glass, 12 or 32 segments, and shared geometries. 3D labels are off on Low, with DOM labels used instead (the drei `<Html>` labels were later replaced by `Label3D`, B-104). A `PerformanceMonitor` steps the tier down (session only, never up mid-lesson). Liquid and balloon animations call `invalidate()` and jump to the end state when animations or reduced motion are off. | `VirtualBench.tsx`, `lib/graphics.ts` | unit (perf store) |
| P8-20 | **Settings UI.** A Graphics section with a preset `Segmented`, a collapsible Advanced section (changing a toggle sets the preset to Custom), the bench view choice, and an "Auto chose: …" line. All text is in en and fil. | `pages/SettingsPage.tsx`, locales | `SettingsPage.test.tsx` (renders, saves) |
| P8-21 | **Gesture maths.** Pinch scale, twist angle, clamping to 0.5×–2×, a tap-versus-drag threshold, and a tilt-to-pour threshold. | `lib/gestures.ts` | `gestures.test.ts` |
| P8-22 | **Interaction mode.** An `arInteraction` setting (`direct`/`buttons`/`view`), selectable in Settings, on the bench and in the AR overlay. View only hides the pour controls and turns off the scene's handlers. | `lib/settings.ts`, `features/virtual/*`, `SettingsPage.tsx` | unit and e2e |
| P8-23 | **Direct manipulation.** Drag a bottle in 3D (OrbitControls off while dragging). It tilts near a cup and pours past the threshold or on release, with a stream and a target highlight. The tray takes pinch to scale, twist to turn and a one-finger drag to slide. In AR these run on overlay touch events, with `beforexrselect` blocked. In the camera overlay they map onto position, scale and rotation, and the arrow buttons stay. | `VirtualBench.tsx`, `features/virtual/useTrayGestures.ts` | unit (gesture hook) |
| P8-24 | **Move tray.** Adds "Move tray" (sets `placed = false`, so hit-testing follows the surface again) and "Reset size/rotation" to the AR overlay. | `VirtualBench.tsx` | e2e `ar.e2e.ts` with mocked `navigator.xr`: Move tray, each mode, View only hides the pour controls |

Docs are updated alongside the code: ARCHITECTURE §7 (new fallback order), the settings in ARCHITECTURE/DATA-MODEL, TESTING (new tests), and PHASE-TASKS (tasks ticked).

## Notes from building it

- **AR session tests.** Headless Chromium cannot run a real `immersive-ar` session, and a fake `XRSession` with layers, reference spaces and hit-test sources would test the mock more than the app. The AR overlay panel (Place here, Move tray, Reset, Exit, mode picker) is a plain component (`ArPanel`) with unit tests; the gesture maths (`GestureTracker`, pinch, twist, clamping, tap slop) are unit-tested; and e2e covers the mocked `navigator.xr` fallback to the camera overlay, the interaction modes, View only hiding the pour controls, and dragging a bottle to pour in 3D. The real-phone checklist below covers the rest.
- **AR touch handling.** Every touch on the AR overlay goes to one gesture layer, and `beforexrselect` stays blocked, so a touch never also becomes an XR select. The layer raycasts taps itself (pour, pick a bottle, place the tray) and drives the same bottle-drag logic as the mouse.
- **View only** keeps orbiting the camera in the plain 3D view (it moves the viewer, not the apparatus); nothing in the scene pours or moves.
- **Bottles** stand in a row at the front of the tray, tinted per source, with a ring under the chosen one.

## Fallback order (ARCHITECTURE §7)

1. WebXR `immersive-ar` with hit-test: Android Chrome on ARCore phones, when the WebXR flag is on.
2. Camera overlay: the 3D scene over the camera feed, with no tracking and manual or gesture placement.
3. Plain 3D view: needs WebGL 2.
4. Interactive 2D bench: no WebGL 2, the compatibility preset, the user's choice, or a 3D failure at run time.

Marker-anchored AR (P5-04) was built afterwards as its own row ([spikes/marker.md](../spikes/marker.md)).

## Rules

- New UI text goes in both en and fil (`locales.test.ts` enforces key parity).
- Touch targets are at least 44 px. Use the existing `Button`, `Segmented`, `Card` and `Badge` components.
- three.js stays lazy-loaded. Bench2D, BenchControls and the shared module never import three.
- Before each commit, run `npm run typecheck`, `npm run lint`, `npm test` and `npx prettier --check .`, plus the relevant Playwright tests.

## Manual QA on a real ARCore phone (to be done by the team)

- [ ] "Place on desk (AR)" opens AR; the tray follows the surface and one tap places it, without pouring.
- [ ] **Direct:** dragging a bottle over a cup tilts it, and releasing over the cup pours (the colour changes). Releasing away from a cup doesn't pour.
- [ ] **Direct:** pinching resizes the tray and stops at about 0.5× and 2×. A two-finger twist turns it. A one-finger drag on empty space slides it along the desk.
- [ ] None of the gestures above pours or places by accident.
- [ ] Tapping a source and then a cup still pours.
- [ ] **Buttons only:** the scene ignores touches; the source radio and the "Pour into…" buttons pour.
- [ ] **View only:** nothing responds and the pour controls are hidden.
- [ ] Tapping overlay buttons never places the tray or pours (`beforexrselect`).
- [ ] "Move tray" makes the tray follow the surface again, and the next tap places it. "Reset size/rotation" restores the default.
- [ ] Switching the mode inside the AR overlay takes effect at once.
- [ ] "Exit AR" returns to the 3D view, and the tray is back at the origin.
- [ ] Camera overlay: pinch, twist and drag move the scene, and the arrow buttons still work.
- [ ] On a low-end phone, Auto picks Low or Medium and the bench stays responsive. With Low, the bench suggests 2D.
- [ ] With WebGL disabled (chrome://flags), or after a GPU context loss, the bench switches to 2D with the notice.
- [ ] TalkBack: the source radiogroup, the "Pour into" buttons and the colour summary are announced in 2D and 3D.
