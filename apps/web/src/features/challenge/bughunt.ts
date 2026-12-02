/**
 * Bug hunt state (P7-12). The group taps scene items to find what is wrong, then
 * picks the fix. Wrong taps and wrong fixes never cost anything; after two misses
 * the next bug's clue appears (productive struggle first, then support).
 */
import type { Challenge } from '@/content/types'

export interface BugHuntState {
  /** Bug ids fixed so far, in order. */
  fixed: string[]
  /** Bug the group found and is now choosing a fix for. */
  active: string | null
  /** Last tapped item that turned out fine. */
  lastOk: string | null
  /** Option chosen that was not the fix (for gentle feedback). */
  wrongOption: string | null
  /** Taps on fine items + wrong fixes since the last bug was fixed. */
  misses: number
  /** Bug whose explanation is showing after it was fixed. */
  explained: string | null
}

export type BugHuntAction =
  { type: 'tap'; item: string } | { type: 'choose'; option: string } | { type: 'dismiss' }

export const initialBugHunt: BugHuntState = {
  fixed: [],
  active: null,
  lastOk: null,
  wrongOption: null,
  misses: 0,
  explained: null,
}

export const CLUE_AFTER = 2

export function bugHuntReducer(challenge: Challenge) {
  return (s: BugHuntState, a: BugHuntAction): BugHuntState => {
    switch (a.type) {
      case 'tap': {
        const bug = challenge.bugs.find((b) => b.item === a.item)
        if (bug && s.fixed.includes(bug.id))
          return { ...s, lastOk: null, active: null, explained: bug.id }
        if (bug) return { ...s, active: bug.id, lastOk: null, wrongOption: null, explained: null }
        return { ...s, active: null, lastOk: a.item, misses: s.misses + 1, explained: null }
      }
      case 'choose': {
        const bug = challenge.bugs.find((b) => b.id === s.active)
        if (!bug) return s
        if (a.option !== bug.answer) return { ...s, wrongOption: a.option, misses: s.misses + 1 }
        return {
          ...s,
          fixed: [...s.fixed, bug.id],
          active: null,
          wrongOption: null,
          misses: 0,
          explained: bug.id,
        }
      }
      case 'dismiss':
        return { ...s, active: null, wrongOption: null, explained: null, lastOk: null }
    }
  }
}

export function isSolved(challenge: Challenge, s: BugHuntState): boolean {
  return challenge.bugs.every((b) => s.fixed.includes(b.id))
}

/** The clue to show, if the group has missed enough times. */
export function currentClue(challenge: Challenge, s: BugHuntState) {
  if (s.misses < CLUE_AFTER) return undefined
  return challenge.bugs.find((b) => !s.fixed.includes(b.id))?.clue
}
