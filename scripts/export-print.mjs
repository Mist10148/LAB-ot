// Writes the printable colour reference mats (P2-12) and the Paper Mode lab setup sheet (P7-02)
// to docs/print/.
// Usage: node scripts/export-print.mjs   (Node 22.18+ runs the TypeScript module directly)
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { referenceMatSvg } from '../apps/web/src/features/print/referenceMat.ts'
import { setupSheetSvg } from '../apps/web/src/features/paper/sheet.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'docs/print')
mkdirSync(out, { recursive: true })
for (const id of readdirSync(join(root, 'lessons'))) {
  const file = join(root, 'lessons', id, 'lesson.json')
  if (!existsSync(file)) continue
  const lesson = JSON.parse(readFileSync(file, 'utf8'))
  if (!lesson.colorGuide) continue
  const svg = referenceMatSvg(lesson.colorGuide, {
    title: lesson.title.en,
    lessonId: lesson.id,
    cupHint: 'Put each cup on its letter',
    cornerHint: 'Keep the four black corner squares in the camera view',
    bands: (lesson.colorTable ?? []).map((band) => ({ band, name: band.name.en })),
  })
  writeFileSync(join(out, `${lesson.id}-reference-mat.svg`), svg + '\n')
  console.log('wrote docs/print/' + lesson.id + '-reference-mat.svg')
}

// English text from the locale file; the app renders the same sheet in the selected language at /print.
const paper = JSON.parse(
  readFileSync(join(root, 'apps/web/src/i18n/locales/en.json'), 'utf8'),
).paper
const sheet = setupSheetSvg({
  title: paper.sheetTitle,
  steps: [paper.draw1, paper.draw2, paper.draw3],
  footer: paper.sheetFooter,
})
writeFileSync(join(out, 'lab-setup.svg'), sheet + '\n')
console.log('wrote docs/print/lab-setup.svg')
