/**
 * Theme for the benches (BENCH-ART §3): whether the dark theme is on, so 3D materials
 * and the 2D drawing follow it. UI colours themselves come from the CSS tokens.
 */
import { useSyncExternalStore } from 'react'

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => mo.disconnect()
}
const isDark = () => document.documentElement.classList.contains('dark')

/** True while the app shows the dark theme. */
export const useIsDark = () => useSyncExternalStore(subscribe, isDark, () => false)
