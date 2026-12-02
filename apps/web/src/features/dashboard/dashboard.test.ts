import { makeEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import { classAverages, groupStatus, mostFailedChecks } from './aggregate'
import { cell, sessionsToCsv } from './csv'
import { buildDemoSession } from './demo'

describe('groupStatus', () => {
  it('maps session state to a dashboard status', () => {
    expect(groupStatus({ status: 'completed', flag: null })).toBe('done')
    expect(groupStatus({ status: 'in_progress', flag: 'safety' })).toBe('safety')
    expect(groupStatus({ status: 'in_progress', flag: 'stuck' })).toBe('stuck')
    expect(groupStatus({ status: 'in_progress', flag: null })).toBe('on_track')
  })
})

describe('mostFailedChecks', () => {
  it('counts failed rules across attempts', () => {
    const e = (failed: string[], result = 'not_yet') =>
      makeEvent('s', 'check_attempt', { result, failedRules: failed })
    const top = mostFailedChecks([e(['a', 'b']), e(['a']), e([], 'correct'), e(['c'])])
    expect(top[0]).toEqual({ checkId: 'a', count: 2 })
    expect(top).toHaveLength(3)
  })
})

describe('demo data, averages and CSV', () => {
  const demo = [1, 2, 3].map(
    (i) => buildDemoSession({ name: `G${i}`, skill: 0.9, complete: true }, i).session,
  )

  it('demo sessions are scored with the real scoring module', () => {
    for (const s of demo) {
      expect(s.score).not.toBeNull()
      expect(s.score!.total).toBeGreaterThan(0)
    }
  })

  it('class averages are percentages', () => {
    for (const a of classAverages(demo)) {
      expect(a.pct).toBeGreaterThanOrEqual(0)
      expect(a.pct).toBeLessThanOrEqual(100)
    }
  })

  it('exports one CSV row per session with escaped cells', () => {
    const withComma = { ...demo[0], groupName: 'Grupo, "A"' } as SessionRecord
    const csv = sessionsToCsv([withComma, demo[1]])
    const lines = csv.split('\n')
    expect(lines[0]).toMatch(/^group,lesson,mode,status,safety/)
    expect(lines).toHaveLength(3)
    expect(lines[1].startsWith('"Grupo, ""A"""')).toBe(true)
  })
})

describe('csv cell (B-39)', () => {
  it('neutralises spreadsheet formulas typed as group names', () => {
    expect(cell('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`)
    expect(cell('+1')).toBe("'+1")
    expect(cell('@SUM(A1)')).toBe("'@SUM(A1)")
  })
  it('keeps numbers (including negatives) and quotes carriage returns', () => {
    expect(cell(-5)).toBe('-5')
    expect(cell('a\rb')).toBe('"a\rb"')
    expect(cell('Grupo 3')).toBe('Grupo 3')
  })
})
