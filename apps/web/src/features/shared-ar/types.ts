import type { Placement } from './useSharedRoom'

export interface SharedBench {
  x: number
  z: number
  placement: Placement
  epoch: number
  canMove: boolean
  onMove: (x: number, z: number, epoch: number) => void
  onTracking: (tracking: boolean) => void
}
