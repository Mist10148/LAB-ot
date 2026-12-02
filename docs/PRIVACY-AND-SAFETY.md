# Privacy and Safety

Sinag Lab is used by minors, in classrooms, with a camera pointed at real materials. This document sets the rules for **data privacy**, **AI safety**, and **lab safety**, and shows how they align with Philippine law and DepEd policy.

> Related: [DATA-MODEL](DATA-MODEL.md) · [AI-TEACHER §9](AI-TEACHER.md#9-guardrails) · [TESTING-AND-EVALUATION §6](TESTING-AND-EVALUATION.md)

> **Note:** This is a project design document, not legal advice. Policy summaries come from official texts where available and from news coverage otherwise (marked "verify"). Check the official issuances before a real deployment.

---

## 1. Legal and policy alignment

| Law / policy | What it requires (summary) | How Sinag Lab complies |
|--------------|----------------------------|------------------------|
| **Data Privacy Act of 2012 (RA 10173)** [R18] | Lawful processing, proportionality, and security of personal data. Minors need parental consent where consent is the legal basis. | Data minimization (group names, no student names), no biometrics, RLS, HTTPS, parental consent for pilots |
| **NPC Advisory on child-oriented transparency (2024)** [R19] | Privacy notices that children can understand | A short, illustrated privacy notice in EN/FIL/HIL on first launch |
| **DepEd Order No. 003, s. 2026: AI in basic education** (verify) [R14][R15] | Privacy Impact Assessment before deploying AI; human oversight; ban on high-risk uses such as **facial recognition**; disclosure of AI use | No face recognition, and faces are excluded from AI input. The teacher stays in charge (human in the loop). AI use is labelled in the app. A PIA template is prepared for school deployment |
| **DepEd Order No. 006, s. 2026: learning environment / devices** (verify) [R16][R17] | Limits device use during class hours, with exceptions for teacher-directed academic use | Designed as a **teacher-directed** activity: the teacher assigns the lesson and controls when groups join |
| **RA 12027 and DO 20, s. 2025: language of instruction** [R20][R21] | Filipino and English as primary media; regional languages as auxiliary support | Filipino and English are fully supported. Hiligaynon is offered as **auxiliary** support for Western Visayas learners |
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
| Student questions to the AI Teacher (text) | Yes, in events | Lets the teacher see misconceptions |
| Camera video | **No** (processed on device, not stored) | — |
| Camera frames sent to AI | Only on **Ask/Check**, cropped and downscaled, not stored | The AI Teacher needs to see the setup |
| Faces / biometrics | **No** | Prohibited by policy and design |
| Location, contacts, device IDs | **No** | Not needed |

### 2.2 Keeping faces and personal data out of AI requests

1. **Crop to the work area.** The frame is cropped to the union of detected lab-object boxes (plus a margin) or to the reference card or marker-mat area, not the full camera view.
2. **Face check.** Before upload, a lightweight on-device face detector checks the crop (e.g. the browser `FaceDetector` API where available, or a tiny face model). Any face is **blurred**, and if the crop is mostly a face the frame is **not sent**.
3. **Downscale.** The longest side is at most 768 px, as JPEG at moderate quality.
4. **No identifiers.** The request contains a lesson ID, step ID, detections, and the question, but no names, class codes, or group names.
5. **No server storage.** The Edge Function forwards the image to the provider and keeps nothing. We record only usage counts (tokens, time).
6. **Provider settings.** We use API tiers and settings that do not train on submitted data where the provider offers this, and we document this in the deployment PIA. (Free tiers may have different data-use terms. Review them before any real classroom deployment.)

### 2.3 Student-facing transparency

On first launch, and whenever the AI Teacher is opened, students see:

> "Sinag uses the camera to see your experiment. Pictures stay on this phone. When you ask Sinag a question, a small picture of your table (not your face) is sent to an AI to help answer. Sinag is an AI, not a person. Always follow your teacher."

The notice is shown in EN, FIL, and HIL, with simple icons.

## 3. AI safety

| Risk | Control |
|------|---------|
| Unsafe instructions | Safety-first system prompt; lesson forbidden-actions list; client-side reply filter for unsafe keywords; rules engine decides safety, not the AI |
| Giving answers (academic honesty) | Hint ladder; answer keys excluded from AI context |
| Wrong observations (hallucination) | Rule engine results passed as facts; "if unsure, ask"; teacher has the final say |
| Inappropriate content | Provider safety filters on; scope restricted to the lesson; reply length cap |
| Over-reliance | AI is presented as a lab partner, not a teacher replacement; hints are logged and visible to the teacher |
| Disclosure | AI replies are clearly labelled "Sinag (AI)". Use of AI is disclosed in [CREDITS](../CREDITS.md) |

## 4. Lab safety rules (all lessons)

1. **Only household-safe materials** listed in the lesson. Never bleach, drain/toilet cleaners, muriatic acid, or anything labelled corrosive or poison.
2. **Never taste, drink, or smell closely.**
3. **Hot water and sharp tools are teacher-only.**
4. **No mains electricity**: batteries and fruit cells only.
5. **Wipe spills immediately. Wash hands after the lesson.**
6. **Goggles are recommended** where available (splash risk).
7. **Phones stay away from liquids.** Use a stand or have one member hold the phone, and keep it out of the splash zone.

The app enforces rules 1–4 with **safety acknowledgements**, **teacher-only steps**, and **blocking rules** (e.g. a bleach bottle is detected). See [LESSON-SPEC §9](LESSON-SPEC.md#9-safety).

## 5. Security

- HTTPS only. Content Security Policy headers. No third-party trackers or ads.
- AI keys live only in Edge Function secrets. Nothing secret ships in the client bundle (`VITE_` variables are public by design).
- RLS on every table, with policies tested ([TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md)).
- Rate limits on AI calls and on join attempts (to stop class-code guessing).
- Dependency scanning (`npm audit`, GitHub Dependabot).

## 6. Incident handling

- **Data concern:** the teacher can delete the class and all its data from the dashboard.
- **Unsafe AI output reported:** the AI reply is shown with a "Report" button. Reports store the step ID, question, and reply text (no image) for review, and the team updates prompts or filters.
- **Physical incident:** the app always shows "Stop and call your teacher" for safety flags. First-aid guidance is the school's responsibility.
