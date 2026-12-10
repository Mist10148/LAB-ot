# Privacy and Safety

LAB-ot is used by minors, in classrooms, with a camera pointed at real materials. This document sets the rules for **data privacy**, **AI safety**, and **lab safety**, and shows how they align with Philippine law and DepEd policy.

> Related: [DATA-MODEL](DATA-MODEL.md) · [AI-LAB-GUIDE §9](AI-LAB-GUIDE.md#9-guardrails) · [TESTING-AND-EVALUATION §6](TESTING-AND-EVALUATION.md)

> **Note:** This is a project design document, not legal advice. Policy summaries come from official texts where available and from news coverage otherwise (marked "verify"). Check the official issuances before a real deployment.

---

## 1. Legal and policy alignment

| Law / policy | What it requires (summary) | How LAB-ot complies |
|--------------|----------------------------|------------------------|
| **Data Privacy Act of 2012 (RA 10173)** [R18] | Lawful processing, proportionality, and security of personal data. Minors need parental consent where consent is the legal basis. | Data minimization (group names, no student names), no biometrics, RLS, HTTPS, parental consent for pilots |
| **NPC Advisory on child-oriented transparency (2024)** [R19] | Privacy notices that children can understand; a child is anyone under 18, and the advisory sets no lower age of digital consent | A short, illustrated privacy notice in EN/FIL on first launch. The optional learner account (§2.7) says in plain English and Filipino what it saves and why, and asks **anyone under 18** to get a parent's, guardian's or teacher's help to create one |
| **DepEd Order No. 003, s. 2026: AI in basic education** (verify) [R14][R15] | Privacy Impact Assessment before deploying AI; human oversight; ban on high-risk uses such as **facial recognition**; disclosure of AI use | No face recognition, and faces are excluded from AI input. The teacher stays in charge (human in the loop). AI use is labelled in the app. A PIA template is prepared for school deployment |
| **DepEd Order No. 006, s. 2026: learning environment / devices** (verify) [R16][R17] | Limits device use during class hours, with exceptions for teacher-directed academic use | Designed as a **teacher-directed** activity: the teacher assigns the lesson and controls when groups join. Outside class (solo mode, §2.5) a student can use it alone at home; S2 lessons then ask for an adult first |
| **RA 12027 and DO 20, s. 2025: language of instruction** [R20][R21] | Filipino and English as primary media; regional languages as auxiliary support | Filipino and English are fully supported. Regional languages may be added later as **auxiliary** support |
| **DepEd Child Protection Policy (DO 40, s. 2012)** and research guidelines (DO 16, s. 2017) [R35] | Protect learners; approvals and consent for research | Pilot follows school/division approval, parental consent, learner assent, and anonymized data |

## 2. Privacy by design

### 2.1 What we collect

| Data | Collected? | Why |
|------|-----------|-----|
| Teacher email and display name | Yes | Account and class ownership |
| Class name, grade level | Yes | Organizing lessons |
| Group name (chosen by students) | Yes | Identifies a group; must **not** contain full names (UI warns) |
| Student names, birthdays, LRN | **No** | Not needed |
| Process events (checks, hints, predictions) | Yes | Assessment |
| Student questions to the AI Lab Guide (text) | Yes, in events | Lets the teacher see misconceptions |
| Camera video | **No** (processed on device, not stored) | — |
| Scan tracks, counts and sizes (P8-90 to P8-94) | **No** (in memory during a scan; only the materials list and the group's own corrections are kept on the phone) | Counting each item once and measuring it with the printed mat or size card; nothing looks for or stores faces |
| Colour signature and frame quality (P8-127, P8-130) | **No** (28 numbers per box and four per frame, in memory during a scan) | Telling items apart while the camera moves, and hints such as "Hold still"; read from the model's own small input, never an image kept |
| Scan corrections (P8-136) | **On this phone only** (labels, kind and time; never synced, no image) | Shows which items the camera gets wrong most; Settings → Scan corrections can export a CSV or delete them |
| Camera frames sent to AI | Only on **Ask/Check**, cropped and downscaled, not stored | The AI Lab Guide needs to see the setup |
| Paper Mode sheet image sent to AI | Only when students tap **Send for AI analysis**: one straightened page (printed sheet or plain paper), downscaled, not stored | Names the drawn apparatus so students can correct and check their setup (feature flag, on by default since P8-331) |
| Lab Book (P8-187 to P8-192) | **Nothing new** (worked out on the phone from the sessions and events already kept; the same group filter and sync rules) | Shows what the group has found |
| Lab Book summary sent to the lab assistant (P8-307 to P8-311, journal flag, on since P8-331) | Only when a student taps a suggested question or **Ask**, after the sheet has shown the exact text: the found pages' names, facts and colour readings, lessons done, never-mix pairs, and up to 5 reflections cut to 200 characters. Group name, class code, emails, phone numbers and full names are taken out; at most 3000 characters; not stored by the function (usage counters only, `kind = 'labbook'`). Kept answers stay **on this phone only** (`sinag-labbook-notes`) | Lets a student ask about their own journal; the same provider, sign-in and limits as the AI Lab Guide |
| Hand landmarks in Hand mode (P8-178 to P8-181) | **No** (21 points for one hand per camera frame, in memory in the tab only; never stored, never sent, not used to tell people apart; the front-camera picture is shown back as a small preview and never kept) | Working the bench with a pinch and a wrist turn. Feature flag, on by default since P8-331; the model and runtime are served by LAB-ot itself, not a third party |
| Hand mode over the camera overlay (P8-295 to P8-299) | **No** (the same 21 points, read from the overlay's back-camera video that is already on screen, with no second camera stream; the occlusion mask copies the video's pixels inside the hand's outline onto a canvas, redrawn every frame in memory only, never stored or sent) | Reaching into the camera picture to work the bench on the printed mat. Feature flag `VITE_FEATURE_HAND_TRACKING`, on by default since P8-331 |
| Hand traces from the recorder (P8-278, testing only) | **Only if the person downloads one** (the 21 points and a time per frame for a few seconds, plus a typed device note; no picture, no name; kept in memory until **Download trace**, then a file on that device; shared with the team only by hand and committed only after approval) | Tuning Hand mode on real hands. Exists only in flag builds and only with `?handrec=1` in the address |
| Welcome page choice (P8-312, welcome flag, on since P8-331) | **On this phone only** (`welcome: done` or `skipped` in settings; nothing about the person) | Shows the welcome page once and never again |
| Password reset email (P8-315, welcome flag, on since P8-331) | Only when someone taps **Forgot password** and types the address: Supabase sends one reset link to it; the app keeps nothing | Getting back into an account; the same email the account already holds |
| Class settings (P8-323) | Yes, on the class row: AI on or off and the default hint level, set by the class's teacher only (RLS) | Lets a teacher turn the AI off for the class; nothing about students |
| Faces / biometrics | **No** | Prohibited by policy and design |
| Location, contacts, device IDs | **No** | Not needed |
| Solo AI usage (no class) | Yes, server-side: who called (`solo`), model, token estimates, and a **salted hash** of the network address, never the address or any content; deleted after 30 days | Daily limits per device and per network (§2.5) |
| Challenge Mode progress (points, medals, science days, colour journal) | **On the device only**, unless the learner makes an optional account (next rows) | Computed from local events and sessions |
| Learner account email (optional, P8-104) | Yes, in Supabase Auth only | Only to get the account back; never shown to teachers, never in any table a teacher can read |
| Learner display name (optional) | Yes, `learners.display_name`, 30 characters at most | A nickname; the app warns against full names, as for group names. Teachers cannot read it |
| A learner's own lesson sessions and events, games, kit, bug hunts and quest choices (P8-105, P8-106) | Yes, only with a learner account | To restore the learner's progress on another phone. Includes the `hint_used` question text, as a class group's events already do. No paused lesson state, no camera frames, no Finder inventory |
| Custom lessons from the lesson builder | **On the device only** | Shared only when the teacher exports the JSON file |

### 2.2 Keeping faces and personal data out of AI requests

1. **Crop to the work area.** The frame is cropped to the colour-guide area when the step uses it (for the second opinion, just one cup and the white reference), otherwise to the union of detected lab-object boxes plus a margin. If neither exists, **no image is sent**, never the full camera view.
2. **Face check.** Where the browser offers the `FaceDetector` API, any face in the crop is blurred and covered before upload. Browsers without it rely on the crop (the guide area sits on the table, below faces). A small on-device face model for all browsers is a planned improvement.
3. **Downscale.** The longest side is at most 768 px, as JPEG at moderate quality.
4. **No identifiers.** The request contains a lesson ID, step ID, detections, and the question, but no names, class codes, or group names.
5. **No server storage.** The Edge Function forwards the image to the provider and keeps nothing. We record only usage counts (tokens, time).
6. **Paper Mode drawings (P7-04; a Virtual option since P5-14).** Finding the printed sheet's markers or a plain page's edges, the corners the students tap, and straightening the page all happen on the device, on one still photo (P7-22). Nothing leaves the device unless the students tap **Send for AI analysis** after a notice that says exactly what is sent. Then one request carries the straightened page only (cropped to the page and mapped to A4, longest side at most 768 px, JPEG, with any face the browser can find covered), the lesson ID, the ID of the lesson step the group is on (P7-23) and the language. The server refuses any other field, so no names, group or class codes, or session IDs are in the request body. The sign-in token in the request header is used only to check access and apply the rate limit. The live camera stream is never sent. The Edge Function forwards the image to the provider and stores neither the image nor the reply; `ai_usage` keeps only the usual usage counter row. If the request cannot be made or the reply fails validation, nothing is filled in and the students continue by hand or on the on-screen bench. The live view on a printed sheet (P7-07) reads the camera on the device only: frames (at most 640 px) go to an on-device worker to find the sheet's four marks and are never stored or sent, and the camera is released when the view is stopped, when a new photo is taken and when the students leave. The marks drawn on the photo (P7-31) and on the live view stay on the device; only Send for AI sends the straightened page.
7. **Provider settings.** We use API tiers and settings that do not train on submitted data where the provider offers this, and we document this in the deployment PIA. (Free tiers may have different data-use terms. Review them before any real classroom deployment.)

### 2.3 Student-facing transparency

On first launch, and whenever the AI Lab Guide is opened, students see:

> "LAB-ot uses the camera to see your experiment. Pictures stay on this phone. When you ask LAB-ot a question, a small picture of your table (not your face) is sent to an AI to help answer. LAB-ot is an AI, not a person. Always follow your teacher."

The notice is shown in English and Filipino, with simple icons.

In Paper Mode, step 4 shows its own notice before anything is sent:

> "If you tap Send, only the straightened page from step 3 is sent to the AI service for analysis, once. No names, group codes or class details are sent with it, and LAB-ot does not save the image."

Before that step, the scan view says that finding the corners and straightening the page happen on the device and that nothing is sent unless the students choose AI analysis.

### 2.4 Challenge Mode and children's design

The game layer follows children's design guidance [R79] and the rules in [ASSESSMENT §7.1](ASSESSMENT.md#71-design-rules):

- **No leaderboards** and no comparison between groups; the class shares one goal, shown as a total. A student with no class lights a **personal** lantern each week ("Light 10 stars this week"), with no class or teacher wording.
- **No loss mechanics:** points are never taken away, there are no lives, and missing a week does not break anything.
- **No purchases, currency or random rewards.**
- **No personal data:** groups use a team name; progress stays on the device.
- **No time pressure:** nothing rewards speed.

### 2.5 Using LAB-ot without a teacher (solo mode)

- **AI Lab Guide.** A device with no class can ask the live guide under stricter limits: 4 calls a minute and 40 a day per device, 200 a day per network address, never the stronger model ([AI-LAB-GUIDE §9.1](AI-LAB-GUIDE.md#91-solo-mode-a-student-with-no-class)). Same system prompt, validation, hint ladder and image cap as a class. The device signs in anonymously only when the student first taps Ask. A school deployment can turn solo AI off (`AI_SOLO_MODE=off`).
- **Data.** Usage rows hold token estimates and a salted SHA-256 of the network address (`AI_IP_SALT`), never the address, the question, the image or the reply; they are purged after 30 days with the other usage rows. Solo progress (stars, medals, quests) stays on the phone unless the learner makes an optional account (§2.7); joining a class later keeps it on the phone, and only lessons started in that class are sent to it, so nothing is counted twice in the class lantern.
- **Lab safety.** S2 lessons (needing an adult, e.g. hot water) ask once per lesson "Is an adult with you?". Yes shows the lesson with the adult steps marked "An adult does this step"; No suggests fully safe (S1) lessons instead. S3 experiments never exist in LAB-ot. In a class, the Teacher supervision setting applies as before.
- **Voice.** A device Voice switch turns push-to-talk and reading aloud on or off; in a class, the teacher's assignment decides push-to-talk.

### 2.6 Sandbox mode (free play)

Sandbox mode ([plan](plans/sandbox-mode.md)) is on by default since P8-114 (`VITE_FEATURE_SANDBOX=false` turns it off).
- **Dangerous pairs.** Before two liquids meet, the same check as the Finder's safety card (`checkCombos` over `lessons/hazards.json`) runs. In the Virtual sandbox a dangerous pair (for example bleach and vinegar) is **blocked** with a stop card that says what it would make, why, and the source (R85–R87). Household chemicals can be put only into an empty cup, so they can be looked at and labelled, never mixed. In the Real lab the app cannot stop real hands: planning or reporting such a pour gives the **stop warning** and the pour is not recorded.
- **No invented results.** Only the rules engine decides what a mix makes, from the reactions the lessons already define; an unknown mix shows "Nothing visible happens". The sandbox never suggests mixing household chemicals, and its next steps come only from lesson data.
- **Safety levels.** Materials that an S2 lesson handles in a step with a teacher-only note (the cabbage extract made with hot water, the diluted iodine) need an adult. A student alone is asked once "Is an adult with you?"; No keeps those materials greyed out. In a class, the teacher-supervision setting decides. S3 does not exist. No heating is offered: no lesson's virtual data defines it.
- **Honest real lab.** The camera only names the items it recognises. The app says what the lesson data expects ("From the lesson data, this usually turns pink-red") and asks the group what they saw; it never claims to have seen a colour change.
- **Images.** Camera frames stay on the device; the sandbox's AI requests carry no image. The AI receives only the matched experiment and a short log of material names and engine results.
- **Data.** A sandbox is a local session (`lessonId: 'sandbox'`) that syncs like a lesson's, with `sandbox_explored` and `sandbox_found` events, so the teacher sees what was explored and found. Nothing is scored right or wrong.

### 2.7 Optional learner accounts (P8-100 to P8-112)

- **Optional, never a gate.** A learner (a student or a curious adult) may make an account to keep their own progress and get it back on another phone.
  - It is offered once after a first finished lesson and in Settings → Account; "Not now" hides the offer for 7 days.
  - No lesson, the Finder, games or the sandbox ever wait for one.
  - With no backend configured, nothing about accounts is shown.
- **What it holds.** An email (to recover the account only), an optional nickname, and the learner's own sessions and events. There are no real names, birthdays, LRN, school or photos.
- **Who sees it.**
  - Only the learner. RLS keys every row on its owner.
  - A teacher reads only sessions of their own classes, so a learner's solo work is never visible to a teacher. The learners table and the email are not visible to teachers either.
  - If the learner joins a class with a code, the lessons started in that class go to the class as before, under the group name.
- **Shared phones.** Each queued row records the learner who made it. A learner's sync sends only its own rows, so a second student's work is never uploaded under the first one's account.
- **Children.** Under 18 counts as a child (NPC Advisory 2024-03). The sign-up card asks an adult to help. A school using LAB-ot with learner accounts includes them in its Privacy Impact Assessment.
- **Leaving.** **Delete my account** deletes the user on the server, which deletes its sessions, events, learner row and any class records made under this account (the dialog says so). The learner may also clear their lessons from the phone. Signing out keeps everything on the phone.

## 3. AI safety

| Risk | Control |
|------|---------|
| Unsafe instructions | Safety-first system prompt; lesson forbidden-actions list; client-side reply filter for unsafe keywords; rules engine decides safety, not the AI |
| Giving answers (academic honesty) | Hint ladder; answer keys excluded from AI context |
| Wrong observations (hallucination) | Rule engine results passed as facts; "if unsure, ask"; teacher has the final say |
| Inappropriate content | Provider safety filters on; scope restricted to the lesson; reply length cap |
| Over-reliance | AI is presented as a lab partner, not a teacher replacement; hints are logged and visible to the teacher |
| Disclosure | AI replies are clearly labelled "LAB-ot (AI)". Use of AI is disclosed in [CREDITS](../CREDITS.md) |
| Prompt injection | Student text is sent as data, not instructions; the system prompt is built from cleaned lesson fields; red-team prompts test it ([AI-LAB-GUIDE §9](AI-LAB-GUIDE.md#9-guardrails)) |
| Second opinion overriding rules | The second opinion is advice only: never offered for unsafe results, never changes a rule result or score ([AI-LAB-GUIDE §11](AI-LAB-GUIDE.md#11-second-opinion-on-colour-checks)) |
| Paper Mode recognition guessing or suggesting unsafe steps | Strict JSON with only the lesson's apparatus types, validated on the server and in the app; uncertain items must be reviewed; the setup check is deterministic and never uses AI; no heat source is an apparatus type, a drawn one fails the check, and the lesson's sun-only note is always shown for evaporating |

## 4. Lab safety rules (all lessons)

1. **Only household-safe materials** listed in the lesson. Never bleach, drain/toilet cleaners, muriatic acid, or anything labelled corrosive or poison.
2. **Never taste, drink, or smell closely.**
3. **Hot water and sharp tools are teacher-only.**
4. **No mains electricity**: batteries and fruit cells only.
5. **Wipe spills immediately. Wash hands after the lesson.**
6. **Goggles are recommended** where available (splash risk).
7. **Phones stay away from liquids.** Use a stand or have one member hold the phone, and keep it out of the splash zone.

The app enforces rules 1–4 with **safety acknowledgements**, **teacher-only steps**, **adult supervision before a step that uses sharp items, chemicals or hot water**, and **blocking rules** (e.g. the group must confirm no bleach is present; a detected bleach bottle blocks the step once the custom model has that class). See [LESSON-SPEC §9](LESSON-SPEC.md#9-safety).

**Adult supervision by material.** Materials that are sharp or pointed (or a substitute that must be cut, such as a bottle cut into a funnel), chemicals or medicines (povidone-iodine, soap, effervescent tablets) and hot water carry a `supervision` kind in `lessons/materials.json`. In Full Kit and Improvised, a step that uses one of them, counting the documented substitute the group accepted, shows "An adult watches this step" with the reason, and "Check my step" and Next stay off until an adult (or the teacher, in a class) confirms. Steps that already need the teacher's own confirmation are not asked twice, and Virtual mode never asks. Documented substitutes avoid sharp tools: the stirring substitute is a metal fork or butter knife, measuring and dropping spoons are replaced only by a plastic spoon, and the circuits switch uses a paper clip across foil strips instead of thumbtacks.

### 4.1 Dangerous combinations (Safety-First Improvisation)

Improvised experiments happen where cleaning products are often close by, so the app knows which household products must never be mixed. The data lives in [`lessons/hazards.json`](../lessons/hazards.json), is checked by `npm run lessons:validate`, and every pair cites a health-agency source:

| Never mix | Makes | Source |
|-----------|-------|--------|
| Bleach + vinegar, calamansi or any acid | Chlorine gas | [R85] |
| Bleach + toilet bowl cleaner (muriatic acid) | Chlorine gas | [R85] |
| Bleach + ammonia glass or floor cleaner | Chloramine gas | [R85] |
| Bleach + rubbing alcohol | Chloroform and other toxic chemicals | [R87] |
| Hydrogen peroxide + vinegar | Peracetic acid | [R87] |
| Drain cleaner (lye) + any acid, or + muriatic acid | Violent heat and spattering | [R86] |
| Drain cleaner + bleach | Heat and toxic fumes | [R85] |

Where it is used:

- **Experiment Finder safety check.** The group marks the products nearby; the app lists every dangerous pair with what it makes and why, and reminds them that these products are never part of an experiment.
- **Camera.** A bleach bottle (or a bottle that might be one) must be confirmed absent before steps that use acids.
- **AI Lab Guide filter.** A reply that tells students to mix both sides of a dangerous pair in one sentence is replaced with a safe message (negations such as "never mix…" are allowed).
- **Improvised preparation (P5-12).** Substitutes for missing lesson materials come only from curated data: the lesson's own catalog list when it has one, otherwise the material's general list in `lessons/materials.json`, and only those rated good for the role (quality 0.7 or more). A substitute is never a household hazard or another material of the same lesson, never comes from AI, and counts only after the group accepts it, labelled as a substitute. Where `hazards.json` records a safe-pair note for the substitute with a lesson material, the note is shown. The general substitute lists were written for the Finder and have not been reviewed lesson by lesson (see PHASE-TASKS P5-12).
- **Challenge Mode.** The *Never Mix* game and the weekly kit's "spot the hazard" question teach the same pairs, alongside safe pairs from the experiments so students learn the difference.

The list also names what is **never in the library**: open flames or stoves handled by students, wall sockets or mains electricity, strong acids, bases and cleaning chemicals, and tasting or directly smelling any mixture. If someone is exposed, follow the school's first-aid procedure and call the local poison control or emergency hotline.

## 5. Security

- HTTPS only. Content Security Policy and Permissions-Policy headers (`vercel.json`, `netlify.toml`). No third-party trackers or ads. The font is self-hosted.
- AI keys live only in Edge Function secrets. Nothing secret ships in the client bundle (`VITE_` variables are public by design).
- RLS on every table, with pgTAP tests for cross-class isolation ([TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md)). Security-definer functions pin `search_path`.
- Only signed-in, non-anonymous users can create a teacher profile. A group's score is accepted only together with completion and is frozen after that (trigger on insert and update); the server recomputes it from the events (`score-session`), and class star goals count only server- or teacher-confirmed scores.
- Rate limits on AI calls (a slot is reserved before the provider is called) and on join attempts (10 per 10 minutes, to stop class-code guessing).
- CI scans the production build for API keys and service-role tokens (`npm run check:secrets`).
- Dependency scanning (`npm audit`, GitHub Dependabot).

## 6. Incident handling

- **Data concern:** deleting a class removes its groups, sessions and events. There is no delete button in the app yet, so the team deletes the class from the Supabase dashboard on the teacher's request ([DATA-MODEL §8](DATA-MODEL.md#8-exports)).
- **Unsafe AI output reported:** the AI reply is shown with a "Report" button. A report is logged as an `ai_reported` event (step ID and reply text, no image) that the teacher can see, and the team updates prompts or filters.
- **Physical incident:** the app always shows "Stop and call your teacher" for safety flags. First-aid guidance is the school's responsibility.
