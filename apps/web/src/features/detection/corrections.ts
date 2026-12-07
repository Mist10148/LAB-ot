/**
 * Learning from the group's corrections (P8-136, docs/plans/detection-accuracy.md §9):
 * each "that's not right", − / +, remove and answered question is counted per label on
 * this phone, so the team knows which items to photograph and retrain first. Labels only:
 * no image, box or frame. Never synced (the rows are not put in the outbox).
 */
import { cell } from '@/features/dashboard/csv'
import { db, type CorrectionRecord } from '@/lib/db'

export type Correction = Omit<CorrectionRecord, 'id' | 'at'>

/** Record one correction; a failure (private mode, full storage) is ignored. */
export async function recordCorrection(c: Correction, at = Date.now()): Promise<void> {
  try {
    await db.corrections.add({ ...c, at })
  } catch {
    // Counting corrections is a help, never a reason for the scan to fail.
  }
}

export interface CorrectionSummary {
  label: string
  total: number
  byKind: Partial<Record<CorrectionRecord['kind'], number>>
  /** For answered questions: what the group said it was instead, and how often. */
  answers: Record<string, number>
}

/** Corrections per label, most corrected first. */
export function summarize(rows: readonly CorrectionRecord[]): CorrectionSummary[] {
  const by = new Map<string, CorrectionSummary>()
  for (const r of rows) {
    let s = by.get(r.from)
    if (!s) by.set(r.from, (s = { label: r.from, total: 0, byKind: {}, answers: {} }))
    s.total++
    s.byKind[r.kind] = (s.byKind[r.kind] ?? 0) + 1
    if (r.to) s.answers[r.to] = (s.answers[r.to] ?? 0) + 1
  }
  return [...by.values()].sort((a, b) => b.total - a.total || (a.label < b.label ? -1 : 1))
}

const KINDS: CorrectionRecord['kind'][] = ['not_right', 'remove', 'minus', 'plus', 'ask', 'neither']

/** The per-label counts as CSV (formula-safe cells, like the teacher's export). */
export function correctionsCsv(rows: readonly CorrectionRecord[]): string {
  const header = ['label', 'total', ...KINDS, 'answered_as']
  const lines = summarize(rows).map((s) => [
    s.label,
    s.total,
    ...KINDS.map((k) => s.byKind[k] ?? 0),
    Object.entries(s.answers)
      .map(([l, n]) => `${l}:${n}`)
      .join(' '),
  ])
  return [header, ...lines].map((r) => r.map(cell).join(',')).join('\n')
}
