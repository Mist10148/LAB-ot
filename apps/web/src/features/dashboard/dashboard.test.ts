import { makeEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import { getLesson } from '@/content'
import {
  classAverages,
  competencyCoverage,
  groupStatus,
  mostAskedQuestions,
  mostFailedChecks,
  timeline,
  timelineLabelKey,
} from './aggregate'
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

describe('mostAskedQuestions (P7-14)', () => {
  const ask = (q: string, source = 'ai') =>
    makeEvent('s', 'hint_used', { level: 0, source, question: q })
  it('groups small wording differences and ignores offline hints', () => {
    const out = mostAskedQuestions([
      ask('Why did cup A turn pink?'),
      ask('why did cup A turn pink po'),
      ask('Is soap a base?'),
      ask('Why did cup A turn pink?', 'offline'),
    ])
    expect(out[0]).toMatchObject({ question: 'Why did cup A turn pink?', count: 2 })
    expect(out).toHaveLength(2)
  })
})

describe('competencyCoverage (P7-15)', () => {
  it('counts started, completed and meeting groups per competency', () => {
    const demo = Array.from(
      { length: 4 },
      (_, i) => buildDemoSession({ name: `G${i}`, skill: 0.9, complete: i < 3 }, i + 1).session,
    )
    const rows = competencyCoverage(demo, (id) => getLesson(id))
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]).toMatchObject({ lessonId: 'red-cabbage-ph', started: 4, completed: 3 })
    expect(rows[0].meeting).toBeLessThanOrEqual(3)
  })
})

describe('timeline (P6-11)', () => {
  it('keeps process events in time order and drops noise', () => {
    const a = { ...makeEvent('s', 'step_completed', {}), clientTs: 2 }
    const b = { ...makeEvent('s', 'session_started', {}), clientTs: 1 }
    const c = { ...makeEvent('s', 'minigame_played', {}), clientTs: 3 }
    expect(timeline([a, b, c]).map((e) => e.type)).toEqual(['session_started', 'step_completed'])
  })

  it('labels a substitute as a substitute, and old virtual fills as virtual (P5-13)', () => {
    const sub = makeEvent('s', 'gap_filled', { materialId: 'cups', how: 'substitute' })
    const old = makeEvent('s', 'gap_filled', { materialId: 'cups', how: 'virtual' })
    expect(timelineLabelKey(sub)).toBe('teacher.ev_gap_filled_substitute')
    expect(timelineLabelKey(old)).toBe('teacher.ev_gap_filled')
    expect(timelineLabelKey(makeEvent('s', 'hint_used', {}))).toBe('teacher.ev_hint_used')
  })
})

describe('sandbox summary for the teacher (P8-76)', () => {
  it('says what a group explored and found, by name, from its synced events', async () => {
    const { sandboxSummary } = await import('./aggregate')
    const { buildDemoSandbox } = await import('./demo')
    const { session, events } = buildDemoSandbox(1)
    const names: Record<string, string> = {
      vinegar: 'vinegar',
      baking_soda: 'baking soda',
      red_cabbage: 'red cabbage',
      'red-cabbage-ph': 'acid–base test',
    }
    const other = { ...events[0], sessionId: 'someone-else', payload: { materialId: 'sand' } }
    expect(
      sandboxSummary(session.id, [...events, events[0], other], {
        material: (id) => names[id] ?? id,
        experiment: (id) => names[id] ?? id,
      }),
    ).toEqual({ explored: ['vinegar', 'baking soda', 'red cabbage'], found: ['acid–base test'] })
    expect(session).toMatchObject({ lessonId: 'sandbox', status: 'in_progress', demo: true })
  })
})
