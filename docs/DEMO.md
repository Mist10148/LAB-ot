# Demo runbook: two-minute lesson demos

Each demo lesson has a short **demo path**: one prediction, the key action, one reflection. It is written in the lesson's `demo` block (`lessons/<id>/lesson.json`, see [LESSON-SPEC](LESSON-SPEC.md)). The full lesson stays the default, and its steps and grading are unchanged.

A demo run:
- skips the kit check;
- counts every material as present in Improvised and Full Kit;
- starts the Virtual bench pre-filled where the demo needs it;
- stays on the phone: it is never synced, never on the dashboard, never in Challenge;
- ends on a "Demo done" card with no score.

The [Demo Day Script](DEMO-SCRIPT.md) covers the full 13-minute timeline, roles and Q&A. This page covers the lesson demos inside it.

## Opening the demo list

1. **Settings → Teaching → Show demo list.** It is off by default.
2. **Open the demo list** (`/demo`). Each card shows the steps and the line to say.
3. Tap **Start in Virtual**, **Start in Improvised** or **Start in Full Kit**.
4. At the end, **Back to the demo list** starts the next one.

Every path in every mode is covered by `apps/web/e2e/demo.e2e.ts` (phone, tablet, desktop).

## Recommended pairs (about 5 minutes)

| Pair | Why | Risk |
|---|---|---|
| **1. Refraction (Improvised) + Red Cabbage with the mat (Virtual)** | Real table, then the AR bench on paper; no mess | Mat tracking in stage light. Fallback: Red Cabbage without the mat (plain 3D) |
| 2. Baking-soda balloon (Improvised) + Red Cabbage (Virtual) | Most dramatic real result | Foam and about 30 s wait. Bring a tray and a spare balloon |
| 3. Starch-iodine (Improvised) + Starch-iodine (Virtual) | Same test, real and virtual side by side | Iodine stains; an adult handles it |

## Cards

### Refraction of light in water · Improvised (also Full Kit)

- **Bring:** 2 clear cups or glasses (one spare), a pencil, a coin, a mug or bowl, a jug of water, a phone light, paper towels.
- **Set up:** coin in the empty mug; one cup half full of water. Find the spot where the coin rim just hides behind the mug edge.
- **Path (4 steps):** predict the coin → pencil in water (it looks broken) → pour water into the mug (the coin appears) → reflection.
- **Say:** "The coin never moved. The light coming from it bends at the water's surface, so now it reaches our eyes."
- **If it fails:** the coin does not appear when the viewer is too high; lower the viewer's eye. No coin or mug: the step says to skip to the next one.

### Natural pH indicator: Red Cabbage · Virtual, with the mat

- **Bring:** the printed AR mat (lesson overview → Virtual → **Print this lesson's AR mat**, 100% on A4), a phone stand, a small LED lamp.
- **Set up:** open the 3D view over the camera once beforehand so the models are cached. Mat flat, evenly lit, no glare.
- **Path (4 steps):** predict → vinegar into Cup B (pink-red) → baking-soda water into Cup D (blue-green) → reflection. The five cups start filled with purple extract.
- **Mat:** **3D → Show 3D over camera**, aim at the mat until the pill says "On the printed mat".
- **Say:** "One purple extract, and it tells acids from bases: pink means acid, blue or green means base."
- **If it fails:** tracking lost → step back so all four corners are in view; still failing → plain 3D; on a slow phone → **Bench tools → Buttons**.

### Separating mixtures · Virtual

- **Path (4 steps):** predict → pour the pre-mixed sand, salt and water through the cloth into Cup B → pour the filtrate into the dish and dry it in the sun → reflection.
- **Say:** "The cloth catches the sand, but the salt goes straight through: it is dissolved. Only drying the water gets it back."
- **If it fails:** use Buttons; the pours are labelled.

### Starch test with iodine · Virtual or Improvised

- **Bring (Improvised):** 4 clear cups labelled A–D, rice water, kamote water, plain water, sugar water, povidone-iodine with a dropper, a tray, paper towels. An adult holds the iodine.
- **Path (3 steps):** predict → 5 drops of iodine in each cup → reflection.
- **Say:** "Iodine turns blue-black only where there is starch. Rice water has it; plain and sugar water don't."
- **If it fails:** weak colour → the rice water was too thin; use the second cup made thicker beforehand.

### Baking soda and vinegar balloon · Improvised, Full Kit or Virtual

- **Bring:** a clean plastic bottle, vinegar, baking soda, 2 balloons (one spare, stretched), a spoon, a funnel or rolled paper, a tray.
- **Set up:** 2 teaspoons of baking soda already in the balloon; bottle on the tray with vinegar in it.
- **Path (4 steps):** predict → vinegar in the bottle → balloon on, lift it → reflection.
- **Say:** "Nobody blew into it. Vinegar and baking soda make a new substance, carbon dioxide gas, and the gas fills the balloon."
- **If it fails:** balloon slips → the spare; slow to fill → more vinegar. Point the bottle away from faces.

### Properties of magnets · Improvised or Full Kit

- **Bring:** a bar or round magnet (not a flat fridge magnet), paper clips, a new and an old coin, a steel and a plastic spoon, a pencil, foil, a cloth.
- **Path (3 steps):** predict → sort the objects → reflection.
- **Say:** "Not every metal is magnetic. The magnet pulls iron and steel, like the clip, but not aluminium foil."
- **If it fails:** an old coin is not attracted; that is the point: only testing tells you.

## The day before

- [ ] Open every demo you will show once, online, on the demo phone and the backup phone; then turn on airplane mode and run each again.
- [ ] Mat printed at 100% on A4; check it under the venue's light.
- [ ] Phones charged; screen timeout set long; brightness up.
- [ ] Settings → Show demo list on, on both phones.
- [ ] Materials packed with spares; tray and paper towels.
- [ ] Hand mode is in the build (on since P8-331) but not yet checked on a real phone: try it on the demo phone before showing it, or leave it out.
- [ ] The demo build has every feature on (P8-331): Hand mode, the full-screen camera, the Lab Book journal, the welcome page, the Teacher area, Paper Mode and the AI second opinion are on by default (`lib/flagDefaults.ts`). First run opens the welcome page and **Teacher** is the Teacher area. `npm run check:flags` confirms their code still loads only when used, not in the first load.
- [ ] The class server is ready for them: `db push` (migrations 20261215 and 20261216) and `functions deploy ai-teacher` for the Lab Book assistant and Class settings, and the secrets `AI_SECOND_OPINION=true` and `AI_PAPER_SETUP=true` for the second opinion and Paper Mode's naming.

## Not yet checked

- Every demo path on a real phone (the e2e tests use emulated phones and tablets).
- The mat under stage lighting.
