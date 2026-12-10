/**
 * The camera stage's Sound button: a mute for this camera session only. It silences bench
 * sounds and read-aloud while the stage is open and never touches the saved Sounds or Voice
 * settings. The stage turns it off again when it closes.
 */
import { useSyncExternalStore } from 'react'

let muted = false
const listeners = new Set<() => void>()

export function isStageMuted(): boolean {
  return muted
}

export function setStageMuted(value: boolean): void {
  if (muted === value) return
  muted = value
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useStageMuted(): boolean {
  return useSyncExternalStore(subscribe, isStageMuted, isStageMuted)
}
