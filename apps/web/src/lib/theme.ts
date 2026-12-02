import { useEffect, useSyncExternalStore } from 'react'
import { useSettings } from './settings'

const query = '(prefers-color-scheme: dark)'
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia?.(query)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
const systemDark = () => !!window.matchMedia?.(query).matches

/** Applies the theme preference as a `.dark` class on <html> and updates the browser UI colour. */
export function useApplyTheme(): boolean {
  const pref = useSettings((s) => s.theme)
  const sys = useSyncExternalStore(subscribe, systemDark, () => false)
  const dark = pref === 'dark' || (pref === 'system' && sys)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#0a1312' : '#0c6a60')
  }, [dark])
  return dark
}
