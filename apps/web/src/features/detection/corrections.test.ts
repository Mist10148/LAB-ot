import 'fake-indexeddb/auto'
import { db } from '@/lib/db'
import { correctionsCsv, recordCorrection, summarize } from './corrections'

describe('corrections on the device (P8-136)', () => {
  beforeEach(async () => {
    await db.corrections.clear()
  })

  it('counts corrections per label, most corrected first', async () => {
    await recordCorrection({ source: 'finder', kind: 'minus', from: 'container_clear' })
    await recordCorrection({ source: 'lesson', kind: 'ask', from: 'cup', to: 'lab_beaker' })
    await recordCorrection({ source: 'lesson', kind: 'neither', from: 'cup' })
    const s = summarize(await db.corrections.toArray())
    expect(s[0]).toMatchObject({ label: 'cup', total: 2, answers: { lab_beaker: 1 } })
    expect(s[0].byKind).toEqual({ ask: 1, neither: 1 })
    expect(s[1]).toMatchObject({ label: 'container_clear', total: 1 })
  })

  it('keeps labels only and is never queued for sync', async () => {
    await recordCorrection({ source: 'sandbox', kind: 'remove', from: 'bottle' })
    const [row] = await db.corrections.toArray()
    expect(Object.keys(row).sort()).toEqual(['at', 'from', 'id', 'kind', 'source'])
    expect(await db.outbox.count()).toBe(0)
  })

  it('exports formula-safe CSV', () => {
    const csv = correctionsCsv([
      { at: 1, source: 'finder', kind: 'plus', from: '=cmd' },
      { at: 2, source: 'finder', kind: 'plus', from: '=cmd' },
    ])
    const [head, line] = csv.split('\n')
    expect(head).toBe('label,total,not_right,remove,minus,plus,ask,neither,answered_as')
    expect(line).toBe("'=cmd,2,0,0,0,2,0,0,")
  })
})
