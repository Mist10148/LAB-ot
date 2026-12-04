// Writes the printable colour reference mats (P2-12) and the Paper Mode circuit grid (P7-02)
// to docs/print/.
// Usage: node scripts/export-print.mjs   (Node 22.18+ runs the TypeScript module directly)
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { referenceMatSvg } from '../apps/web/src/features/print/referenceMat.ts'
import { circuitGridSvg } from '../apps/web/src/features/paper/sheet.ts'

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
    cornerHint: 'Keep all four corner marks in the camera view',
    bands: (lesson.colorTable ?? []).map((band) => ({ band, name: band.name.en })),
  })
  writeFileSync(join(out, `${lesson.id}-reference-mat.svg`), svg + '\n')
  console.log('wrote docs/print/' + lesson.id + '-reference-mat.svg')
}

// English text; the app renders the same sheet in the selected language at /print.
const grid = circuitGridSvg({
  title: 'LAB-ot circuit grid',
  steps: [
    'Draw each part between two dots: cell, switch and bulb.',
    'Draw the wires along the dotted lines with a dark pen.',
    'Keep the four corner squares clean, flat and inside the photo.',
  ],
  footer: 'Print at 100% (actual size) on A4 paper. Each corner square is 24 mm wide.',
})
writeFileSync(join(out, 'circuit-grid.svg'), grid + '\n')
console.log('wrote docs/print/circuit-grid.svg')
