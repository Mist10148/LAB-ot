import { describe, expect, it } from 'vitest'
import en from '../../i18n/locales/en.json'
import fil from '../../i18n/locales/fil.json'
import checkSource from './setupCheck.ts?raw'
import { checkSetup } from './setupCheck'
import { PAPER_LESSON_IDS } from './lessons'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from './setupFixtures'
import {
  PAPER_SETUPS,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'

// The setup-check messages are looked up as `paper.check.<id>_<status>`, so a rule that
// is renamed or added without text would show a raw key to students.

const messages = (file: unknown) =>
  (file as { paper: { check: Record<string, string> } }).paper.check

const ruleIds = [...checkSource.matchAll(/\bid: '(\w+)'/g)].map((m) => m[1])

/** A spread of drawings, correct and not, so most (rule, status) pairs come up. */
function drawings(): PaperSetup[] {
  const empty: PaperSetup = { apparatus: [], relations: [], heatSource: false }
  const flame = { ...filterWithFunnel(), heatSource: true }
  const unsure = filterWithFunnel()
  unsure.apparatus[0].unsure = true
  const wrongStep = evaporateSetup()
  wrongStep.apparatus.push({
    id: 'X',
    type: 'cloth',
    label: 'Cloth',
    x: 10,
    y: 10,
    w: 20,
    h: 10,
    unsure: false,
  })
  const noPour = filterClothOnly()
  noPour.relations = noPour.relations.filter((r) => r.type !== 'flow')
  const noDish = evaporateSetup()
  noDish.apparatus = noDish.apparatus.filter((a) => a.type !== 'shallow_dish')
  noDish.relations = []
  return [
    empty,
    flame,
    unsure,
    wrongStep,
    noPour,
    noDish,
    filterWithFunnel(),
    filterClothOnly(),
    evaporateSetup(),
  ]
}

describe('setup check messages', () => {
  it('finds the rules in the checker', () => {
    expect(ruleIds.length).toBeGreaterThan(8)
  })

  it.each([
    ['English', en],
    ['Filipino', fil],
  ])('%s has text for every rule id', (_name, file) => {
    const keys = Object.keys(messages(file))
    for (const id of new Set(ruleIds)) {
      expect(
        keys.some((k) => k.startsWith(`${id}_`)),
        `no paper.check.${id}_* message`,
      ).toBe(true)
    }
  })

  it.each([
    ['English', en],
    ['Filipino', fil],
  ])('%s has text for every result the checker gives', (_name, file) => {
    const m = messages(file)
    const lesson = PAPER_LESSON_IDS[0]
    for (const stage of PAPER_SETUPS[lesson].stages) {
      for (const setup of drawings()) {
        for (const c of checkSetup(lesson, stage.step, setup).checks) {
          expect(m[`${c.id}_${c.status}`], `paper.check.${c.id}_${c.status}`).toBeTruthy()
        }
      }
    }
  })
})
