import { describe, expect, it } from 'vitest'
import {
  easeLevel,
  byHand,
  POUR_FLOW_MS,
  POUR_LIFT_MS,
  POUR_RETURN_MS,
  pourPoseWeight,
  transferProgress,
} from './pourTiming'

describe('accepted pour timing', () => {
  it('keeps both levels unchanged until the stream starts and completes them together', () => {
    expect(transferProgress(0)).toBe(0)
    expect(transferProgress(POUR_LIFT_MS)).toBe(0)
    expect(transferProgress(POUR_LIFT_MS + POUR_FLOW_MS / 2)).toBe(0.5)
    expect(transferProgress(POUR_LIFT_MS + POUR_FLOW_MS)).toBe(1)
  })
  it('lifts before flow and returns to its grounded pose after flow', () => {
    expect(pourPoseWeight(0)).toBe(0)
    expect(pourPoseWeight(POUR_LIFT_MS)).toBe(1)
    expect(pourPoseWeight(POUR_LIFT_MS + POUR_FLOW_MS)).toBe(1)
    expect(pourPoseWeight(POUR_LIFT_MS + POUR_FLOW_MS + POUR_RETURN_MS)).toBe(0)
  })
})

describe('a hands-on pour (P8-198)', () => {
  it('has no lift: the levels follow the stream from the event on', () => {
    expect(byHand({ via: 'tilt' })).toBe(true)
    expect(byHand({ via: 'button' })).toBe(false)
    expect(byHand(null)).toBe(false)
    expect(transferProgress(POUR_FLOW_MS / 2, { via: 'tilt' })).toBe(0.5)
    expect(transferProgress(POUR_FLOW_MS / 2, { via: 'tap' })).toBe(0)
  })
})

describe('a level easing to its volume (B-192)', () => {
  it('never drops back when the pour clock restarts before the new volume arrives', () => {
    const s = { ml: 0, from: 0, to: 0, k: 1 }
    easeLevel(s, 45, 0)
    easeLevel(s, 45, 0.5) // first tap half-way
    expect(s.ml).toBeCloseTo(22.5)
    // A second tap restarts the clock; its volume lands a frame later.
    expect(easeLevel(s, 45, 0)).toBeCloseTo(22.5)
    expect(easeLevel(s, 90, 0)).toBeCloseTo(22.5)
    expect(easeLevel(s, 90, 1)).toBe(90)
    // Arrived: a later restart for the same volume does not replay it (B-190).
    expect(easeLevel(s, 90, 0)).toBe(90)
  })
})
