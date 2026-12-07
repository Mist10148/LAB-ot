/**
 * Hazards are never missed (P8-135, docs/plans/detection-accuracy.md §8): a weak bleach
 * box, seen once, already reaches the scan's counts and fails the lesson's "no bleach"
 * check. Today's two bundled models have no bleach class; this keeps the rule ready for a
 * model that has one, and the `bottle` look-alike prompt stays meanwhile.
 */
import { materialsFile } from '@/content'
import type { Check } from '@/content/types'
import { evaluateCheck, type CheckContext } from '@/features/rules/engine'
import type { Detection } from './decode'
import { fuse } from './fusion'
import { trackerOptions } from './scanContext'
import { Thresholds } from './thresholds'
import { Tracker } from './tracker'

const HAZARDS = new Set(materialsFile.forbidden.map((f) => f.detectClass))
const thresholds = new Thresholds(undefined, undefined, HAZARDS)

const weakBleach: Detection = {
  x1: 100,
  y1: 80,
  x2: 180,
  y2: 300,
  score: 0.22,
  classId: -1,
  label: 'bleach_bottle',
}

const tracker = () =>
  new Tracker(
    trackerOptions(
      { mode: 'improvised', expected: ['vinegar'] },
      materialsFile.materials,
      (l) => thresholds.rule(l),
      HAZARDS,
    ),
  )

describe('hazards are never missed (P8-135)', () => {
  it('bleach keeps the lowest threshold', () => {
    expect(HAZARDS.has('bleach_bottle')).toBe(true)
    expect(thresholds.rule('bleach_bottle').minScore).toBeLessThanOrEqual(thresholds.floor())
    expect(thresholds.filter([weakBleach])).toHaveLength(1)
    // A cup that weak is dropped.
    expect(thresholds.filter([{ ...weakBleach, label: 'cup' }])).toHaveLength(0)
  })

  it('a weak bleach box seen once is counted before it is confirmed', () => {
    const t = tracker()
    t.update(fuse(thresholds.filter([weakBleach])), 100)
    expect(t.all()[0].confirmed).toBe(false)
    expect(t.live(100).get('bleach_bottle')).toBe(1)
    expect(t.hazards()).toHaveLength(1)
  })

  it('and it fails the lesson’s “no bleach” safety check', () => {
    const t = tracker()
    t.update(fuse(thresholds.filter([weakBleach])), 100)
    const ctx: CheckContext = {
      materials: {},
      colors: {},
      selfReports: new Set(),
      completedSteps: new Set(),
      acknowledged: new Set(),
      detectedClasses: new Set(t.live(100).keys()),
    }
    const noBleach: Check = {
      id: 'no-bleach',
      type: 'absent',
      detectClass: 'bleach_bottle',
      fail: { en: 'Remove the bleach' },
    }
    expect(evaluateCheck(noBleach, ctx)).toBe('fail')
  })

  it('a weak cup seen once is still not counted (only hazards skip confirming)', () => {
    const t = tracker()
    t.update(fuse([{ ...weakBleach, label: 'cup', score: 0.45 }]), 100)
    expect(t.live(100).get('cup')).toBeUndefined()
  })
})
