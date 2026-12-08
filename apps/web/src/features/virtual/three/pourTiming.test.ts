import { describe, expect, it } from 'vitest'
import {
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
