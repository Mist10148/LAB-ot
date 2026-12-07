# Classroom photo set: tools

The photos are taken by people, following [CLASSROOM-PHOTO-PROTOCOL.md](../CLASSROOM-PHOTO-PROTOCOL.md). These tools make the rest quick. Once this set exists, it is the **main score** for every detector change ([detection data plan](../../docs/plans/detection-data.md)).

## Privacy first

- **No faces, no people, no names.** Before anything else, delete every photo that shows a person, a face, a hand with a ring or a watch, a name tag or a screen with names.
- The photos never go into Git: `ml/datasets/` is ignored. Share them only on the school's own drive.
- Nothing here sends a photo anywhere: pre-labelling runs on this computer.

## Folder layout

```
ml/datasets/classroom/
  raw/<day>/<phone>/<mode>_<light>_<angle>_<n>.jpg   # e.g. raw/2026-12-09/tecno-kj8/improvised_dim_top_014.jpg
  labels/<same path>.txt                             # YOLO boxes, our class ids (ml/classes.yaml)
  split/{train,val,test}/{images,labels}/            # written by split.py
```

- `<day>`: the date taken.
- `<phone>`: a short model name.
- `<mode>`: `fullkit` or `improvised`.
- `<light>`: `bright` or `dim`.
- `<angle>`: `top`, `side` or `low`.

## Steps

1. **Pre-label:** `python ml/classroom/prelabel.py`. Both current detectors label every photo in our class names, so people only fix boxes. Each label file gets a `# prelabelled` first line until a person saves it.
2. **Fix the boxes** in any YOLO tool, such as [Label Studio](https://labelstud.io) or [CVAT](https://www.cvat.ai), both free and self-hostable, with `ml/classes.yaml` as the class list. Then delete the `# prelabelled` line.
3. **Check:** `python ml/classroom/check_labels.py`. It finds:
   - boxes outside the image;
   - unknown classes;
   - tiny or empty boxes;
   - photos still pre-labelled or with no label file.
4. **Second look:** a second person checks 20% of the photos (the checker prints a random 20%).
5. **Split:** `python ml/classroom/split.py`. Whole days and phones go to train, validation or test, never one photo here and its twin there; it also checks near-duplicates.
6. **Score:** `python ml/eval_dump.py ml/datasets/classroom/split/test/images --classes ml/datasets/classroom/data.yaml --out ml/datasets/scan-eval/classroom.jsonl`, then `apps/web/scripts/eval-scan.ts` as for the other sets.

## Labelling guide

- **One box per item, tight around what you can see of it.** Include the rim and the handle. Leave out the shadow and any reflection on the table.
- **Half hidden** (behind another item): box the part you can see, when at least a third of the item shows; otherwise no box.
- **Cut by the photo's edge:** box the part inside the photo.
- **Look-alikes:**
  - `cup` is any drinking cup, clear or not, including a 9 oz plastic cup;
  - `lab_beaker` is a real glass beaker with a spout and marks;
  - `jar` is a jam or coffee jar with a screw mouth;
  - `bottle` is any narrow-necked bottle, except a bleach bottle, which is always `bleach_bottle`;
  - `lab_conical_flask` is a real Erlenmeyer.
- **New classes:**
  - `calamansi`: each fruit, whole or cut;
  - `baking_soda`: the box or pack;
  - `reference_card`: the printed LAB-ot card;
  - `bleach_bottle`: any bleach container, even with no label showing.
- **Not labelled:** people (there should be none), hands, the table and the printed mat.
