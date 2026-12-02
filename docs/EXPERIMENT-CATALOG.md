# Experiment Catalog

This is the list of experiments the [Experiment Finder](EXPERIMENT-FINDER.md) can suggest. Every experiment uses **safe, cheap, household materials** and supports a Grade 4–10 science competency.

The machine-readable version lives in [`lessons/catalog.json`](../lessons/catalog.json). The material IDs are defined in [`lessons/materials.json`](../lessons/materials.json).

## Safety levels

| Level | Meaning |
|-------|---------|
| **S1** | The group can do it on its own once the teacher has started the activity |
| **S2** | Needs adult or teacher supervision (hot water, sharp tools, a wire that heats up) |
| **S3** | **Never included** (bleach, strong acids or bases, open flames handled by students, mains electricity) |

## Status

- **Lesson**: a full guided lesson exists, with steps, checks, predictions, assessment, and AI Teacher support.
- **Catalog**: the Finder can suggest it and shows the materials and safety notes. The full lesson is on the roadmap.

## Catalog

Competency wording is quoted from the MATATAG Science Curriculum Guide (2023) [R11]. **Verify it against the official DepEd copy.**

| # | ID | Experiment | Required materials | Optional | Safety | Grade | Competency (MATATAG) | Status |
|---|----|------------|--------------------|----------|--------|-------|----------------------|--------|
| 1 | `red-cabbage-ph` | Natural pH indicator (red cabbage) | clear containers, red cabbage extract, vinegar or calamansi, baking soda, water | soap, spoon | S2 (hot water, teacher) | 7, 10 | G7 Q1: identify solutions found at home and in school that react with an indicator as acids, bases, and salts | **Lesson** |
| 2 | `baking-soda-balloon` | Gas from baking soda + vinegar inflates a balloon | bottle, baking soda, vinegar, balloon, spoon | funnel | S1 | 6, 10 | G10 Q3: describe the indicators for a chemical reaction such as color change, formation of a precipitate, release of gas | **Lesson** |
| 3 | `solubility-rate` | What makes sugar or salt dissolve faster? | clear containers, sugar or salt, water, spoon | warm water, timer | S1 (S2 if hot) | 7 | G7 Q1: demonstrate how different factors affect the solubility of a solute in a given solvent | Catalog |
| 4 | `separating-mixtures` | Separate sand, salt, and water | clear containers, sand, salt, water, cloth | bottle (funnel) | S1 | 6 | G6 Q1: demonstrate techniques in separating mixtures such as decantation, evaporation, filtering | Catalog |
| 5 | `mixture-types` | Uniform vs non-uniform mixtures | clear containers, water, salt, sand, cooking oil, spoon | — | S1 | 6 | G6 Q1: describe everyday examples of uniform and non-uniform mixtures | Catalog |
| 6 | `reaction-rate-temperature` | Does temperature change reaction speed? | clear containers, effervescent tablet or baking soda, water | warm water, timer | S1 | 10 | G10 Q3: explain the factors affecting the rates of chemical reactions | Catalog |
| 7 | `states-of-matter` | Melting, evaporation, condensation | clear containers, ice, water | bowl | S1 | 5–7 | G5 Q1: describe how changes in temperature cause matter to change in state | Catalog |
| 8 | `measuring-volume` | Measuring liquid volume | measuring cup, water, clear containers | bottle | S1 | 5 | G5 Q1: use measuring cylinders or beakers to measure volume in mL and L | Catalog |
| 9 | `simple-circuit` | Build a simple circuit | battery, wire, bulb or LED | switch, tape | S1 | 5 | G5 Q3: assemble and draw a simple circuit using batteries, wires, switch, and bulb | Catalog (Paper Mode deferred) |
| 10 | `conductors-insulators` | Which materials conduct electricity? | battery, wire, bulb or LED, spoon, coins, pencil | paper clips | S1 | 5 | G5 Q3: design and construct a simple circuit to identify what materials conduct electricity | Catalog |
| 11 | `electromagnet` | Make an electromagnet | iron nail, wire, battery, paper clips | tape | S2 (wire heats up) | 5 | G5 Q3: make a simple electromagnet and observe its properties | Catalog |
| 12 | `magnet-properties` | What do magnets attract? | magnet, paper clips, coins, spoon | — | S1 | 4–6 | G4 Q3: identify the properties of magnets | Catalog |
| 13 | `refraction-water` | The "bent" pencil in water | clear containers, water, pencil | coins, flashlight | S1 | 8 | G8 Q4: describe the refraction of light (water as the transparent medium) | Catalog |
| 14 | `mirror-reflection` | Reflection with flat and curved mirrors | mirror, flashlight | spoon (curved mirror) | S1 | 8 | G8 Q4: describe and illustrate reflection using plane and curved mirrors | Catalog |
| 15 | `transpiration-bag` | Do plants give off water? | potted plant, plastic bag, string | — | S1 | 8 | G8 Q1: describe how plant organs work together as the transport system | Catalog |
| 16 | `heat-conduction` | Which spoon gets warm first? | clear containers, warm water, metal spoon, plastic spoon | — | S2 (hot water) | 7 | G7 Q3: identify examples of conduction, convection, and radiation | Catalog |

## Never included (S3)

- Anything with **bleach**, ammonia, drain or toilet cleaners, or muriatic acid. Bleach mixed with vinegar or ammonia releases toxic gas [R28].
- **Open flames** handled by students.
- **Mains electricity** (wall outlets).

## Why these experiments

- They use materials found in most homes, sari-sari stores, and markets.
- Low-cost and improvised apparatus has been shown to work in Philippine classrooms. UP NISMED has published guides on improvised secondary-science equipment [R67], and local studies found improvised apparatus comparable in accuracy to commercial models [R68].
- DepEd learning resources already include natural-indicator activities [R69].

## Adding an experiment

1. Add any new materials to `lessons/materials.json` (with detector classes, substitutes, and the virtual flag).
2. Add an entry to `lessons/catalog.json` (required and optional materials, safety, grades, competency).
3. Optional: write a full lesson in `lessons/<id>/lesson.json` (see [LESSON-SPEC](LESSON-SPEC.md)) and set `"hasLesson": true`.
4. Run `npm run lessons:validate`.
