# Hands-on pouring and bench models (P8-195 to P8-204)

**Goal:** students carry a source bottle or jar, tip it themselves, and see a stream leave its mouth. A stream into a cup gives the lesson's `pourMl` through the engine; a miss leaves a puddle the engine describes and records nothing. Liquids look real: level under tilt, a slosh that settles. New models for the cup, bottle, extract jar and tray only.

**Non-goals:** no lesson, scoring or database change; no new dependency; no other models; no Hand work beyond keeping wrist tilt working.

## Decisions

- **The student sets the tilt** (`PourDrag.setTilt`). Nearness to a cup never tips a source; `leanTowards` only picks which way it leans.
- **Input**, the same in 2D and 3D (`TiltGesture`): the pointer carries until it has rested 300 ms, then a pull down tips it (0.9° per px). Also the wheel, ↑/↓ (10°), a second finger, and the wrist in Hand mode (1:1). Pour angle 70° for all of them (`POUR_TILT_DEG`).
- **Commit:** the stream must stay in one mouth for 350 ms (`COMMIT_MS`) before the engine is asked, once per gesture and vessel. A stream swept across a cup on its way to another does not pour into it. Letting go never pours.
- **Miss:** `trayPuddle` in `rules/reactions.ts` describes the puddle (the pour's mL times the time off target over 600 ms, never more than one pour). Nothing is recorded. At most six puddles; they clear on a step change.
- **No carry knocks** in Quirky or Realistic: the held source is lifted clear and has no body while held. Engine `tip`, saved tipped sessions, Stand it up and vessel-to-vessel contacts stay.
- **Levels in sync:** a hand pour (`via` = `tilt` or `drag`) has no scripted lift; levels follow from the event (`transferProgress`). Taps, buttons and keys keep the scripted pour.
- **Slosh:** a damped spring on the surface tilt from acceleration (2.5 Hz, ζ 0.35), bounded below the rim; off with reduced motion.
- **Models:** built by `scripts/build-bench-assets.py` headless, from `assets/blender/profiles.json`, which a test keeps equal to the catalog. Geometry only; the bench keeps its materials. Each vessel file is split into `_outer` (with the rim bead) and `_inner` so the ±0.5 mm check can test each; the app draws them merged as wall and skin, which keeps the far inside wall and the rim visible. Rejected: GLB PBR materials (they fight the transmission, fake-glass and camera-overlay looks).
- **Tray:** built at the red-cabbage size (726 × 244 mm) and stretched within ±15 %; other sizes and Low keep the procedural tray.

## Task IDs

The IDs follow the code comments, which differ from the first draft's slice table:

| ID | Work |
|---|---|
| P8-195 | Cup A refill fix (B-190) |
| P8-196 | Source liquid on the shared lean path (B-191) |
| P8-197 | `PourDrag` tilt and commit; carrying knocks nothing |
| P8-198 | Hands-on input, gauge, stream and tail in 2D and 3D |
| P8-199 | Puddles |
| P8-200 | Slosh |
| P8-201 | 2D parity and the rewritten parity tests |
| P8-202 | Hand mode wrist tilt |
| P8-203 | Cup, bottle, jar and tray models and their check |
| P8-204 | Performance, visual gate, docs |

## Still open

- Full e2e, the visual suite with the Low gate, and fps for Low, Auto and High (baselines 46.3, 35.3 and 17.0 with the CPU slowed 4×).
- The `-win32` snapshots are refreshed only after the team has looked at the new images; the `-linux` snapshots are stale.
- The 300 ms hold and 350 ms commit need tuning on a real phone; Hand mode wrist tilt with a real camera.
