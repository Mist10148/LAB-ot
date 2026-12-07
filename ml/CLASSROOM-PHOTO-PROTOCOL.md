# Protocol: collecting our own classroom scan set

This is the set that replaces the public datasets in [TESTING §2.2](../docs/TESTING-AND-EVALUATION.md). Its numbers are the only ones that say how well a scan works in a Philippine classroom. It is also the start of the v1 training set (P2-03 to P2-05), so collect it with care.

## Privacy first

- **No people.** No faces, hands holding items up to the camera, or bodies in the frame. Shoot the table, not the room. If a person ends up in a shot, delete the shot; do not blur and keep it.
- **No names or identifiers.** No name tags, notebooks with names, school IDs, LRNs, uniforms with names, or screens showing accounts. Cover or remove them before shooting.
- **No school identification.** No logos, signs, or the room's view out of a window.
- **Permission.** Ask the school head or teacher in charge before shooting in a school. Students do not appear, so no student consent is needed. Note who gave permission, not the students.
- **Where files live.** Keep the files on the team's private storage, never in git (`ml/datasets/` is ignored). Never upload them to a public site, an AI service or a labelling site that keeps rights to the images.
- **Frames from the app never leave the phone.** This set is made with the phone's own camera app, on purpose, outside LAB-ot.

## What to shoot

Two modes, kept apart:
- **Full Kit:** real lab equipment, such as beakers (100 and 250 mL), conical flasks, test tubes, droppers or pipettes, measuring cylinders, funnels, and a reagent bottle.
- **Improvised:** household substitutes, such as clear plastic cups, glass jars, PET bottles (water, soda), bowls, spoons, a dropper bottle, calamansi, and a red cabbage.

For each mode, aim for at least **60 still photos** and **12 short pans**.

| Vary | How |
|---|---|
| Devices | One low-end Android (2–3 GB RAM) and one mid-range Android. Note the model in the file name. |
| Light | Classroom fluorescent, window daylight, and dim (lights off, cloudy). A third of the set each. |
| Angle | Top-down, 45°, and eye level with the table. |
| Count | 1 to 6 items per photo, including **two or three of the same item** (counting is what we test). |
| Look-alikes | Cups next to beakers, bottles next to flasks, and the same item at two sizes. |
| Clutter | A plain table and a cluttered one (bags, papers with no names, a pencil case). |
| Reference | In about half of the shots, the printed A4 mat or the size card (from /print) beside the items. |
| Hazard | A few photos with a closed bleach bottle near the items, never opened and never mixed. |

- **Pans:** 10–20 s videos that move slowly across a table of 3–6 items and back, at about 30 cm a second.
- **File names:** `mode_device_light_angle_index.jpg`, for example `improvised_tecno-kj8_window_45_017.jpg`.

## Labelling

- Label in YOLO format with boxes.
  - Full Kit uses the ChemEq25 names already in the lab model (`Beaker`, `Conical_Flask`, …).
  - Improvised uses the COCO names (`cup`, `bottle`, `bowl`, `spoon`, …), so `ml/eval_dump.py` and `apps/web/scripts/eval-scan.ts` can score them with no changes.
- Box every item a person can recognise, even if it is small or partly hidden.
- For a pan, write `<video>.labels.json` with the true count of each label: `{"count": {"cup": 3, "bottle": 1}}`.
- A second person checks 20% of the labels. Note any disagreement and fix it.

## Running the evaluation

```bash
ml/.venv/Scripts/python -I ml/eval_dump.py classroom/full-kit/images --classes classroom/full-kit/data.yaml --out classroom-full-kit.jsonl
cd apps/web
node --experimental-strip-types scripts/eval-scan.ts full_kit ../../classroom-full-kit.jsonl --md
node --experimental-strip-types scripts/eval-scan.ts improvised ../../classroom-pans.jsonl --video --md
```

Record the results in TESTING §2.2 with the date, the devices and the number of photos. Keep the test photos out of any training set.
