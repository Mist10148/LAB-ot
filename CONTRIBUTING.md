# Contributing to Sinag Lab

Thanks for helping build Sinag Lab! This guide explains how we work together: branches, commits, pull requests, code style, and the documentation rules.

---

## 1. Before you start

1. Read the [PRD](docs/PRD.md) and the [ARCHITECTURE](docs/ARCHITECTURE.md).
2. Pick a task from [PHASE-TASKS](docs/PHASE-TASKS.md) and assign it to yourself on the project board.
3. If something is unclear, ask in the team chat **before** coding.

## 2. Local setup

The app code is added in Phase 0 (see the [README](README.md#getting-started)). In short:

```bash
git clone https://github.com/Mist10148/sinag-lab.git
cd sinag-lab
cp .env.example apps/web/.env.local   # fill in public values only
npm install
npm run dev
```

> **Never commit `.env` files or API keys.** Server-side keys go into Supabase secrets (`supabase secrets set ...`).

## 3. Branches

- `main` is always deployable. Never push broken code to it.
- Create a branch per task:
  - `feat/P3-04-color-in-rule`
  - `fix/P2-08-flicker`
  - `docs/P9-05-readme-screenshots`
  - `chore/P0-04-ci`
- Keep branches short-lived (ideally one day or less) and rebase on `main` often.

## 4. Commits

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <short summary> [task ID]
```

| Type | Use for |
|------|---------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `refactor` | Code change without behavior change |
| `test` | Adding or fixing tests |
| `chore` | Tooling, config, dependencies |
| `perf` | Performance improvement |
| `style` | Formatting only |

Examples:

```
feat(rules): add color_in rule type [P3-04]
fix(detector): ignore single-frame detections [P2-08]
docs(prd): add offline requirements
```

Guidelines:

- Make **small, focused commits**: one logical change each.
- Write the summary in the imperative mood ("add", not "added"), in 72 characters or fewer.
- Explain *why* in the body when it isn't obvious.

## 5. Pull requests

1. Open a PR against `main` with the task ID in the title.
2. Fill in the checklist:
   - [ ] Linked task ID(s)
   - [ ] Tests added or updated, and `npm test` passes
   - [ ] `npm run lint` and `npm run typecheck` pass
   - [ ] UI strings added to **both** locale files (`en`, `fil`)
   - [ ] Tested on a real phone if it touches camera, AR, voice, or performance
   - [ ] Docs updated if behavior, schema, or architecture changed
   - [ ] New third-party assets added to [CREDITS.md](CREDITS.md)
   - [ ] Screenshots or a short clip for UI changes
3. At least **one review** is required before merging. Use **squash merge**.
4. Delete the branch after merging.

## 6. Code style

- **TypeScript strict** mode. Avoid `any`; prefer explicit types at module boundaries.
- **Prettier** formats the code and **ESLint** catches mistakes. Run `npm run lint:fix`.
- **File structure:** use feature folders under `src/features/` (see [ARCHITECTURE §11](docs/ARCHITECTURE.md#11-repository-layout)).
- **Components:** function components with hooks. Keep logic in hooks or pure functions so it can be tested.
- **No hardcoded strings** in UI components. Use `t('key')`.
- **Accessibility:** buttons need labels, color is never the only signal, and touch targets are at least 48 px.
- **Performance:** heavy work (inference, image processing) runs in Web Workers. Lazy-load 3D/AR code.

## 7. Lesson content

- Lesson files live in `lessons/<lesson-id>/lesson.json` and must pass schema validation (`npm run lessons:validate`).
- Author every user-facing string in English (`en`) and Filipino (`fil`). The schema requires English; missing Filipino lesson text falls back to English. Mark machine-drafted translations with `"_review": true` until a native speaker checks them.
- Safety notes are mandatory for any step that involves liquids, heat, sharp objects, or electricity.

## 8. Machine learning assets

- Do **not** commit raw datasets or training runs (they are ignored in `.gitignore`).
- Commit the **exported ONNX model** to `apps/web/public/models/` only when it is ≤ 6 MB, with a version number in the file name. Larger files go in GitHub Releases. (Exception: the v0 COCO bootstrap model, 10.6 MB FP32, is committed so the app works out of the box until the quantized custom model replaces it; see COMPUTER-VISION.)
- Record every dataset and its license in [CREDITS.md](CREDITS.md).

## 9. Documentation rules

- Docs live in [`docs/`](docs/README.md). Update them in the same PR as the change.
- Use requirement and task IDs (`FR-xx`, `NFR-xx`, `P#-##`) so changes are traceable.
- Cite facts in [REFERENCES.md](docs/REFERENCES.md) as `[R#]`.
- Keep the language simple. Short sentences, tables, and checklists are preferred.

## 10. Code of conduct

Be respectful, give kind and specific feedback, and credit others' work. We're building this for students, so let's model the collaboration we hope they learn.
