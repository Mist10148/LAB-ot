# Plan: accurate, polished bench items in 2D and 3D (Step 1)

**Status:** built 5 December 2026 (real-device checks below are left to the team) · **Tasks:** P8-25 to P8-40, plus P2-12, P3-05 and P5-04 · **Style guide:** [BENCH-ART](../BENCH-ART.md)

> Related: [ARCHITECTURE §7](../ARCHITECTURE.md#7-ar-and-3d-strategy-fallback-chain) · [PHASE-TASKS](../PHASE-TASKS.md) · [bench modes plan](bench-modes-graphics-ar.md) · [TESTING](../TESTING-AND-EVALUATION.md)

## Why

The virtual bench is the most visual part of the demo, but its items were placeholders:
- open cylinders with "physical" glass that had no transmission
- two lights, no shadows and no environment
- no fill level, and a colour fade that never played (B-109)
- a 2D view whose colours, tilt and pour timing differed from 3D
- colour logic inline in the lesson player. That logic let acid turn a cup red with no indicator in it, and it treated the balloon as a liquid.

## Outcome

- **One rules engine** decides every mix; both benches only animate its result.
- **One item catalog** in real millimetres, **one liquid colour table** with sources and **one interaction module** (pour zones, levels, collisions, timing), all shared by 2D and 3D.
- **3D:** lathe-built items, real glass on High, studio lighting without HDRI files, contact shadows, a proper tray, and engine-driven effects.
- **2D:** layered SVG from the same profiles, with gradients, a meniscus, soft shadows and the same animations.
- **Checks:**
  - a developer gallery of every item in every state
  - a screenshot review loop
  - Playwright visual snapshots
  - frame-rate checks on Low

## Tasks

| ID | Task | Main files | Tests |
|----|------|-----------|-------|
| P8-25 | **Style guide** and one example drawing per item type | `docs/BENCH-ART.md`, `docs/images/bench/examples/` | — |
| P8-26 | **Item catalog** (real mm, outline profiles, capacity, spout, footprint) and **profile maths** (volume ↔ height, meniscus) | `features/bench/catalog.ts`, `profile.ts` | 50 mL in the cup ≈ 2 cm; round trips; capacities within 5% |
| P8-27 | **Liquid colour table** with sources, text names and a **colour-blind check** | `features/bench/liquids.ts`, `cvd.ts` | Table covers every engine state; CVD separation; tone-mapping ΔE |
| P8-28 | **Reaction engine** and the lesson `virtual` block (items, start and pour volumes, reactions with timing) | `features/rules/reactions.ts`, `lesson.schema.json`, two lessons | Indicator needed for colour; acid with no extract stays clear; balloon inflates; overflow refused |
| P8-29 | **Interaction module:** pour zones with snap, tilt threshold, levels and overflow, circle collisions on the tray, one `requestPour` path | `features/bench/interaction.ts` | Hit maths, overflow, collisions, 2D = 3D engine calls |
| P8-30 | **Player on the engine:** bench contents saved with the session; summary names and "Cup A is full" | `pages/PlayerPage.tsx`, `features/lesson/*` | Unit and e2e |
| P8-31 | **3D items** from lathe profiles with bevelled rims; glass per preset; draw order | `features/virtual/items3d.tsx`, `materials3d.ts` | Gallery snapshots |
| P8-32 | **3D liquid:** inset, meniscus, level from volume, level surface when tilted | `features/virtual/liquid3d.tsx` | Unit (geometry) |
| P8-33 | **Lighting:** Lightformer studio, key/fill/rim, neutral tone mapping, AR light estimation | `features/virtual/stage3d.tsx` | Gallery snapshots |
| P8-34 | **Grounding and tray:** contact shadows or a baked shadow, tray material and edge | `stage3d.tsx` | Gallery snapshots |
| P8-35 | **3D effects** from engine events: tapered stream, bubbles, fizz, precipitate, balloon stretch | `features/virtual/effects3d.tsx` | Gallery snapshots |
| P8-36 | **Picking polish** (outline, drop glow, easing), Inter label pills, real size in AR (tray-only scaling) | `scene3d.tsx`, `Label3D.tsx`, `VirtualBench.tsx` | e2e |
| P8-37 | **2D items** as layered SVG from the same profiles; shadows, tray, label pills | `features/virtual/items2d.tsx`, `Bench2D.tsx` | Unit, axe |
| P8-38 | **2D animations** from engine events, reduced motion respected | `Bench2D.tsx`, `effects2d.tsx` | Unit |
| P8-39 | **Developer gallery** (`/dev/bench-gallery`, dev builds only), the bench screenshot script and the **review loop** | `pages/dev/BenchGalleryPage.tsx`, `scripts/screenshots.mjs` | Screenshots in `docs/images/bench/` |
| P8-40 | **Visual regression and frame-rate checks** | `playwright.visual.config.ts`, `e2e-visual/` | `npm run test:visual` |

## Decisions

- **No physics engine.** Circle footprints from the catalog keep items apart and on the tray. Nothing needs rigid-body dynamics, and @react-three/rapier would add about 2 MB of WebAssembly. See BENCH-ART §9.
- **Neutral tone mapping, sRGB output.** Keeps mid-range liquid hues close to the table (BENCH-ART §3).
- **Visual snapshots and fps checks were local at first.** They run against the dev server (the gallery is dev-only), and WebGL pixels differ between operating systems and GPUs. Later `.github/workflows/visual.yml` ran them in CI in a pinned Playwright image with Linux baselines; the frame-rate gate stays local ([TESTING §2](../TESTING-AND-EVALUATION.md)).

## Bundle size

Measured on the production build (raw, not gzipped).

| Chunk | Before | After |
|---|---|---|
| 3D bench (lazy) | 1,098,692 B | 1,184,426 B (+85.7 kB) |
| Lesson player with the 2D bench | ≈ 48 kB | 81.9 kB raw (28.7 kB gzip) |
| Gallery | — | 0 (dev only) |

## Real-device checks (for the team)

- [ ] On a mid-range Android phone, the bench on Low holds about 30 fps while pouring; High holds about 60 fps on a recent phone.
- [ ] Glass, liquid and labels look the same as the gallery screenshots on the demo phone.
- [ ] In AR, the items look grounded on the desk and lit like the room (light estimation).
- [ ] Pinch in AR resizes the tray; the cups keep their real size.
