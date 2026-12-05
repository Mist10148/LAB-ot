/**
 * Reduced motion from the device setting (`prefers-reduced-motion`). Components that
 * animate in JavaScript or SVG use this; CSS animations are shortened in index.css.
 */
import { useSyncExternalStore } from 'react'

const query = '(prefers-reduced-motion: reduce)'
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia?.(query)
  mq?.addEventListener?.('change', cb)
  return () => mq?.removeEventListener?.('change', cb)
}
const reduced = () => !!window.matchMedia?.(query).matches

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, reduced, () => false)
}
