import { CRITERIA } from '@/features/assessment/scoring'
import type { SessionRecord } from '@/lib/db'

/**
 * One CSV cell. Group names are typed by students, so a value that a spreadsheet would
 * run as a formula (= + - @, tab, CR) gets a leading apostrophe (OWASP CSV injection).
 */
export function cell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV export of process scores (FR-77). One row per group session. */
export function sessionsToCsv(sessions: readonly SessionRecord[]): string {
  const header = [
    'group',
    'lesson',
    'mode',
    'status',
    ...CRITERIA.map((c) => c.id),
    'total',
    'level',
    'stars',
    'started',
    'completed',
  ]
  const rows = sessions.map((s) => [
    s.groupName,
    s.lessonId,
    s.mode,
    s.status,
    ...CRITERIA.map((c) => s.score?.criteria[c.id] ?? ''),
    s.score?.total ?? '',
    s.score?.level ?? '',
    s.score?.stars.join(' ') ?? '',
    new Date(s.startedAt).toISOString(),
    s.completedAt ? new Date(s.completedAt).toISOString() : '',
  ])
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\n')
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const blob = new Blob([text], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
