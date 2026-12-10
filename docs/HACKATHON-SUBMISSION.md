# Hackathon Submission Checklist

A summary of the **Code 99: CSS Hackathon 2027** requirements that apply to LAB-ot, with a checklist for every deliverable. The official guidelines document is the authority. If anything here differs from it, the guidelines win.

> Related: [PHASE-TASKS Phase 9](PHASE-TASKS.md#phase-9-release-and-submission) · [DEMO-SCRIPT](DEMO-SCRIPT.md) · [CREDITS](../CREDITS.md)

---

## 1. Event summary

| Item | Detail |
|------|--------|
| Event | Code 99: CSS Hackathon 2027 (Computer Science Society) |
| Format | Pre-event development period, then Demo Day with on-site building time, pitching, and judging |
| Our track | **EdTech (Educational Technology)**, with AI & Automation components |
| Team size | 3–5 members (minimum 2) |
| Pitch | 10–15 minutes pitch + demo, then 2 minutes Q&A |
| Hardware | Bring our own laptop; backup devices recommended |

## 2. Milestones

| Milestone | Deliverable | Status |
|-----------|-------------|--------|
| Milestone 1 | Project Description & Technology Stack document ([PROJECT-DESCRIPTION](PROJECT-DESCRIPTION.md), export to PDF) | ☐ |
| Milestone 2 | Promotional Poster | ☑ |
| Milestone 3 | Final code repository, documentation, and runnable build (due 2 days before Demo Day, 11:59 PM) | ☐ |
| Demo Day | Pitch and live demonstration | ☐ |

Exact dates follow the official timetable, which organizers may confirm or adjust.

## 3. Deliverables and file names

Upload everything to our team folder in the official Google Drive (the link is in the guidelines). Replace `TeamName` with our registered team name.

| ☐ | Deliverable | File name | Notes |
|---|-------------|-----------|-------|
| ☐ | Team logo | `TeamName_Logo` | Original artwork |
| ☐ | Repository link | `TeamName_RepoLink.pdf` (or `.txt`) | Link to this **public** GitHub repo. `TEAM_NAME=… npm run release:pdfs` writes it to `release/` |
| ☐ | Project description & tech stack | `TeamName_ProjectDescription.pdf` | Milestone 1. `TEAM_NAME=… npm run release:pdfs` prints [PROJECT-DESCRIPTION](PROJECT-DESCRIPTION.md) (drawn from [PRD](PRD.md) §2–4 and [TECH-STACK](TECH-STACK.md)) to `release/` |
| ☑ | Promotional poster | `TeamName_Poster.png` | Milestone 2. **≥ 1080×1920 px, 9:16** |
| ☐ | Final runnable build | `TeamName.zip` | Milestone 3. Contains the APK + web build (`dist/`) + a short `HOW-TO-RUN.txt` |
| ☐ | Full documentation | In the GitHub **README** | The README must be complete and link to `docs/` |

## 4. Repository requirements

- [ ] The repository is **public**.
- [x] The README includes the overview, features, setup/run instructions, tech stack, architecture summary, screenshots, team roles, credits, and license.
- [ ] A **final build or executable** is included: a GitHub Release with the APK and web zip, linked from the README.
- [x] Credits for all external assets (libraries, APIs, datasets, models, icons, fonts, 3D models, media) are in [CREDITS.md](../CREDITS.md).
- [x] **AI-use disclosure** for the main project is in [CREDITS.md](../CREDITS.md#ai-use-disclosure).
- [x] No secrets committed (`.env` is ignored; only `.env.example` is tracked).

## 5. Technical and content rules (summary)

- Any language or framework is allowed. **Low-code/no-code tools are discouraged** unless used minimally and justified. LAB-ot is hand-coded.
- The project must be safe and appropriate for a general audience: no NSFW content, excessive violence, or controversial political/religious themes.
- **AI-generated code** is allowed as an assistant, but the solution must be original, and the team must **explain and defend** it during pitching. Every member should be able to explain every module (see P9-13).
- External assets must be free to use or properly licensed, and they must be **credited**.
- Original assets are encouraged and count positively in judging.

## 6. Poster rules (separate contest)

- [ ] **No AI-generated images, art, or assets.** Violations disqualify the poster.
- [ ] Made digitally (hand-drawn submissions are not accepted).
- [ ] No brand names, logos, or commercial endorsements. Do not show product brands of vinegar, soap, etc.
- [ ] No controversial, offensive, obscene, or political content.
- [ ] Minimum 1080×1920 px, 9:16, high resolution.
- Judging: Relevance to Theme 30% · Originality 25% · Creativity 20% · Color Harmony 15% · Visual Impact 10%.

## 7. Project judging criteria

| Criterion | Weight | Where we address it |
|-----------|--------|---------------------|
| Originality & Innovation | 20% | [PRD §3.4, §8](PRD.md) — starts from what students have, safe improvisation, checks real work, documented substitutes and Virtual mode for missing materials |
| Functionality & User Experience | 20% | End-to-end flow; a bench that works by touch, by buttons and keys, or view-only, with an optional tray ([bench-ux-research](plans/bench-ux-research.md)); scanned cups and bottles go onto the sandbox bench; the Lab Book records lessons, tools and materials found; [PHASE-TASKS P8](PHASE-TASKS.md#phase-8-quality-accuracy-and-polish) usability testing |
| Technical Implementation | 20% | [ARCHITECTURE](ARCHITECTURE.md), [COMPUTER-VISION](COMPUTER-VISION.md), [AI-LAB-GUIDE](AI-LAB-GUIDE.md) |
| Design & Presentation | 20% | UI polish; [DEMO-SCRIPT](DEMO-SCRIPT.md) |
| Completeness & Polish | 10% | Runnable APK + web build; quality gate |
| Educational / Practical Impact | 10% | DepEd alignment; [pilot](TESTING-AND-EVALUATION.md#6-learning-impact-pilot-pre-test--post-test) |

## 8. Demo Day reminders

- All members present (unless excused in advance).
- Bring a laptop, the demo phone, a backup phone, chargers, a hotspot, materials, and printed cards.
- Judges' decisions are final.
- Follow event procedures. Misconduct can lead to disqualification.
