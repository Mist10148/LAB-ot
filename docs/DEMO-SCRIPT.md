# Demo Day Script

The pitch and live demo flow for Code 99 Demo Day: **10–15 minutes**, followed by **2 minutes of Q&A**. Each segment is mapped to the judging criteria.

> Related: [PRD §12.3](PRD.md#123-hackathon-metrics-judging-alignment) · [HACKATHON-SUBMISSION](HACKATHON-SUBMISSION.md) · [modules/red-cabbage-ph.md](modules/red-cabbage-ph.md)

---

For the two-minute lesson demos (demo list, cards per lesson and mode, recommended pairs) see the [demo runbook](DEMO.md).

## 1. Roles on stage

| Role | Does |
|------|------|
| **Narrator** | Speaks the story and the problem, and makes transitions |
| **Student actors (2)** | Do the experiment at the demo table, holding the phone on a stand |
| **Teacher actor** | Shows the dashboard on the laptop (projected) |
| **Tech backup** | Watches the devices, switches to the backup phone or backup video if needed |

The phone screen is mirrored to the projector (screen cast or USB mirroring). The laptop shows the dashboard.

## 2. Timeline (target 13 minutes)

| Time | Segment | What happens | Criteria hit |
|------|---------|--------------|--------------|
| 0:00–1:15 | **Hook and problem** | "In PISA 2025 our students scored 373 in science, still far below the OECD's 482; only about a third reached basic proficiency." Then the resource gap: many schools lack labs (PNU 2026 brief), 70% of buildings need major repair (EDCOM 2), and over half of science teachers have no training in the subject. One teacher, 45 students, 8 groups. | Impact |
| 1:15–2:00 | **Solution in one sentence** | "LAB-ot starts from what students already have. Scan your materials, and it suggests safe experiments, checks your real work, and helps you think." Show the three modes (Improvised, Full Kit, Virtual) on one slide. | Originality |
| 2:00–3:00 | **Live demo 1: Experiment Finder and safety check** | The students sweep the camera over the table: cups, a spoon, a bottle; they tick vinegar, calamansi and red cabbage. The Finder lists *Red cabbage pH* as **Ready now** and the balloon as **Almost** (with a substitute). A bleach bottle sits on the next table: they tick it in the safety check and the app warns that bleach + vinegar makes chlorine gas, on the black-and-yellow **Stop card** that only real danger gets. | Originality, Impact |
| 3:00–4:30 | **Live demo 2: Improvised Mode** | They start the lesson. The students place cups on the reference card. AR labels appear ("Cup → beaker"). The materials checklist ticks off. Baking soda is "missing". | Functionality, Technical |
| 4:30–5:30 | **Predict and safety** | Prediction for calamansi: the student picks pink-red. A safety card appears ("Never taste"). They acknowledge it. | Functionality, Impact |
| 5:30–6:30 | **Check my step** | Add calamansi, then tap Check → color reading "pink-red, acidic, about pH 2–3" → the prediction is compared with the result. (Stars come at the end: predicting before acting earns the Scientist Star, safe work the Safety Star.) | Technical |
| 6:30–7:30 | **Mistake and self-correction** | Cup C has too little extract → **Not yet**. The student fixes it → Correct. A self-correction is logged. | Originality (process assessment) |
| 7:30–8:30 | **Missing material** | Baking soda is missing: the materials list offers "We have it" and its documented substitutes, clearly labelled. Then switch the same session to Virtual mode: the virtual baking soda turns the cup blue-green. Open **Bench tools**: switch **Touch & mouse** to **Buttons** (or press 1–9 to pour) and back, and set the tray to **No tray**; the step and the progress stay. A note pops up: *New in your Lab Book: Beaker*. | Originality, Design |
| 8:30–9:45 | **AI Lab Guide** | The student asks by voice in Filipino: *"Bakit hindi nagbago ang kulay?"* The AI replies with a guiding question about the actual cup. Then a short Taglish chat exchange shown on screen. | Originality, Technical |
| 9:45–10:30 | **Offline moment** | Turn on airplane mode → the next check still works, and the AI panel shows saved hints. | Technical, Impact |
| 10:30–11:30 | **Teacher dashboard** | On the laptop the app shows its top bar, every page in one row and the yellow Scan button in the middle. Live grid with Group 3 finished. Process scores by criterion, common mistakes, competency mapping. *(With `VITE_FEATURE_TEACHER_AREA` on, not for the 12 December demo: the same dashboard is **Overview** in the Teacher area, with Classes, Assignments, Results and Class settings in the side nav.)* | Functionality, Impact |
| 11:30–12:15 | **Challenge Mode** | The Summary shows the stars and the points gained. Open **Missions**: the path unlocked a bug hunt. In "Lina's messy table" the group finds the wrong liquid in a cup and fixes it (+20, Fixer medal). Flash this week's **Limited Kit Challenge** (spot the hazard in the kit) and one **Never Mix** card. Show **Badges** and the class lantern filling. Open the **Lab Book**: the lesson, the tools used on the bench and the materials scanned are found; the rest show a hint on how to find them. Point out: no leaderboard, nothing is ever taken away. | Originality, Design |
| 12:15–13:00 | **Tech and impact close** | Architecture in one slide (on-device YOLO, color correction, rules first and AI second, provider-agnostic AI, offline sync). Pilot results (*g*), roadmap, and the closing line. | Technical, Impact, Presentation |

**Closing line:** *"No lab? No problem. With LAB-ot, every Filipino student can do real science with what they have: safely, guided, and in Filipino or English."*

## 3. Pre-demo setup checklist

- [ ] Demo phone charged; APK installed; app opened once online (models and lessons cached)
- [ ] Backup phone set up the same way
- [ ] Laptop: dashboard logged in, class created, group joined
- [ ] Phone stand, good light at the demo table (bring a small LED lamp)
- [ ] Materials: 5 labelled cups, extract (made that morning), calamansi, vinegar, water, soap solution; baking soda **left out** on purpose for the missing-material moment
- [ ] A **closed, empty** bleach bottle on a side table for the safety-check moment (never opened; never on the demo table)
- [ ] Printed reference mat (from `/print` or `docs/print/red-cabbage-ph-reference-mat.svg`, at 100% scale) and the kit guide (`/lessons/red-cabbage-ph/kit`)
- [ ] First-run card already accepted on the demo phone (or open on it on purpose: Baso, the English/Filipino choice and the privacy notice in one card)
- [ ] Challenge Mode ready: the demo group has finished the red-cabbage lesson once, so the bug hunt is unlocked
- [ ] Paper towels; small tray for spills
- [ ] Hand mode stays **off** in the demo build (`VITE_FEATURE_HAND_TRACKING` unset): it is not checked on a real phone yet, so do not show it
- [ ] Screen mirroring tested with the venue projector
- [ ] Mobile hotspot as a backup for venue Wi-Fi
- [ ] **Backup video** of the full demo on the laptop and on a USB drive

## 4. Fallback plan

| Problem | Switch to |
|---------|-----------|
| Detection fails in venue light | Use the LED lamp; then "I have this" manual confirmation; mention multi-frame confirmation |
| Color reading uncertain | Adjust the angle and light; then show a pre-recorded reading clip |
| AI provider slow or down | Toggle to the alternative provider (env already set on a second function), or show offline hints and say so honestly |
| Voice not recognized | Type the same question |
| Dragging on the bench is awkward on the projector phone | Bench tools → **Buttons**: every pour and stand-up is a labelled button |
| WebXR fails | Plain 3D view (the marker mat is planned, not built) |
| Phone crashes | Backup phone (already at the same step) |
| Everything fails | Play the backup video and narrate live |

## 5. Q&A preparation (likely questions)

| Question | Key points for the answer |
|----------|---------------------------|
| How accurate is the detection? | Give the test-set mAP and recall on unseen photos; multi-frame confirmation; manual fallback; plans for more data |
| What if the camera reads the color wrong? | White reference card, Lab/ΔE, ranges not exact pH, uncertainty prompt, color accuracy result |
| Is the AI giving students answers? | Hint ladder, answer keys excluded, Socratic compliance result |
| Privacy of children? | No faces sent, crop and blur, no names, aligned with DepEd's AI guidelines and the Data Privacy Act |
| Cost to schools? | Free PWA, runs on existing phones, kit under ₱150 per class, AI only on demand |
| Doesn't DepEd restrict phones in class? | It is a teacher-directed academic activity; one phone per group |
| Did you use AI to code? | Yes, as an assistant (disclosed in CREDITS). The design and implementation are ours, and we can explain every module |
| How do you know a suggested experiment is safe? | The Finder only suggests from a curated, safety-reviewed catalog, never from free-form AI; the hazard list cites health-agency guidance; S2 experiments need a teacher |
| Does the AI replace the teacher? | No. It handles routine questions during group work; the teacher stays in charge of the lesson and the final assessment |
| Can a student who can't drag use the bench? | Yes: Buttons mode and the keys 1–9 and U do every bench action; the 2D bench works on low-end phones and with reduced motion |
| Why does it look like this? | A field notebook: paper, ink and one blue for every main action, made for one shared low-end phone. Shadows only on what you can press, a raised yellow Scan button at every size, and a black-and-yellow Stop card kept only for real danger. Same features as before; the redesign changed only the look |
| Why is this demo shorter than the lesson? | The two-minute demo path is a slice of the real lesson (one prediction, the key step, one reflection), written in the lesson file. The full lesson, its checks and its grading are unchanged; demo runs stay on the phone and show no score ([DEMO](DEMO.md)) |
| Can the camera see the vinegar or the iodine? | No, and it doesn't pretend to. It sees the cup or bottle; then it asks "What's in it?" and logs the group's answer as theirs. Items no model knows yet (coin, pencil, paper clip, magnet) are ticked by hand, and every Improvised lesson can be finished without any scan (tested) |
| What does a teacher see without an account? | Only the sessions on that phone, labelled as such. With a class server, sign-in comes first; a signed-in teacher sees only their class, live |
| What's next? | More improvised lessons, Paper Mode, a detector trained on local items, community library, offline small language model, division pilots |
