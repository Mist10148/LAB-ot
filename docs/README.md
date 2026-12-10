# LAB-ot Documentation

This folder holds the full documentation for **LAB-ot**, an AI-powered science lab assistant for Philippine schools.

If you are new to the project, read the documents in the order below.

## Reading order

| # | Document | What it answers | Who should read it |
|---|----------|-----------------|--------------------|
| 0 | [FEATURES.md](FEATURES.md) | What can LAB-ot do today, and what still needs a server or a real phone? | Everyone, judges |
| 1 | [PRD.md](PRD.md) | What are we building, for whom, and why? What counts as "done"? | Everyone |
| 2 | [ARCHITECTURE.md](ARCHITECTURE.md) | How do the parts fit together? How does data flow? | Developers |
| 3 | [TECH-STACK.md](TECH-STACK.md) | Which tools and libraries do we use, and why? | Developers |
| 4 | [PHASE-TASKS.md](PHASE-TASKS.md) | What do we build first? Who owns each task? | Everyone |
| 4a | [EXPERIMENT-FINDER.md](EXPERIMENT-FINDER.md) | How the app suggests experiments from available materials | Everyone |
| 4b | [EXPERIMENT-CATALOG.md](EXPERIMENT-CATALOG.md) | The 27 low-cost experiments the Finder can suggest | Content writers, teachers |
| 5 | [LESSON-SPEC.md](LESSON-SPEC.md) | How is a lesson (experiment) described in data? | Developers, content writers |
| 6 | [modules/red-cabbage-ph.md](modules/red-cabbage-ph.md) | The first full experiment module | Content writers, developers, teachers |
| 7 | [modules/simple-circuits.md](modules/simple-circuits.md) | The simple-circuits module (built, with a DC solver and circuit board); all eight built lessons are listed in [EXPERIMENT-CATALOG](EXPERIMENT-CATALOG.md) | Content writers, developers |
| 7a | [BENCH-ART.md](BENCH-ART.md) | How every bench item looks and behaves in 2D and 3D: real sizes, colours, light, labels | Developers, designers |
| 8 | [COMPUTER-VISION.md](COMPUTER-VISION.md) | How the camera recognizes materials and reads colors | CV/ML developers |
| 9 | [AI-LAB-GUIDE.md](AI-LAB-GUIDE.md) | How the AI Lab Guide works, what it sees, and its guardrails | AI/backend developers, content writers |
| 10 | [ASSESSMENT.md](ASSESSMENT.md) | How student process is recorded and scored | Developers, teachers |
| 11 | [DATA-MODEL.md](DATA-MODEL.md) | Database tables, access rules, offline sync | Backend developers |
| 12 | [PRIVACY-AND-SAFETY.md](PRIVACY-AND-SAFETY.md) | Data privacy, child safety, lab safety, AI safety | Everyone |
| 13 | [TESTING-AND-EVALUATION.md](TESTING-AND-EVALUATION.md) | How we test the app, measure accuracy and learning impact | Developers, researchers |
| 14 | [DEMO-SCRIPT.md](DEMO-SCRIPT.md) | The Demo Day pitch flow | Presenters |
| 15 | [HACKATHON-SUBMISSION.md](HACKATHON-SUBMISSION.md) | Deliverables checklist and deadlines | Team lead, documenter |
| 15a | [PROJECT-DESCRIPTION.md](PROJECT-DESCRIPTION.md) | Milestone 1: project description and tech stack, ready to export as PDF | Judges, team lead |
| 16 | [GLOSSARY.md](GLOSSARY.md) | Terms and abbreviations | Everyone |
| 17 | [REFERENCES.md](REFERENCES.md) | Sources for facts, statistics, and technical decisions | Everyone |

Files kept at the repository root:

- [../README.md](../README.md): project overview and quick start
- [../CONTRIBUTING.md](../CONTRIBUTING.md): how to contribute (branches, commits, reviews)
- [../CREDITS.md](../CREDITS.md): third-party assets, datasets, libraries, and AI-use disclosure
- [../LICENSE](../LICENSE): MIT License

## Conventions used in these docs

- **IDs.** Functional requirements are `FR-xx`, non-functional requirements are `NFR-xx`, and tasks are `P<phase>-<number>` (e.g. `P3-04`). Other documents link back to these IDs.
- **Priorities.** We use MoSCoW: **Must**, **Should**, **Could**, **Won't (this time)**.
- **Citations.** Bracketed numbers such as `[R3]` point to entries in [REFERENCES.md](REFERENCES.md).
- **"(verify)"** marks a fact that comes from a secondary source and should be checked against the official document before it is quoted publicly.
- **Roles, not names.** Owners are given as roles: *Frontend*, *CV/ML*, *AI/Backend*, *Content/Pedagogy*, *Design/Docs*.
- **Languages.** "EN" is English and "FIL" is Filipino. The app supports these two.
