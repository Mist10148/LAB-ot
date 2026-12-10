import { useEffect, useSyncExternalStore } from 'react'
import { useSettings } from './settings'

const query = '(prefers-color-scheme: dark)'
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia?.(query)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
const systemDark = () => !!window.matchMedia?.(query).matches

/** The browser bar's colour: each design's paper, light and dark. */
const BROWSER_UI = {
  clay: { light: '#faf8f2', dark: '#1b1d27' },
  marker: { light: '#f7f6f1', dark: '#0f1630' },
} as const

/** Applies the theme preference as a `.dark` class on <html> and updates the browser UI colour. */
export function useApplyTheme(): boolean {
  const pref = useSettings((s) => s.theme)
  // Anything but Marker (an old or unknown save) is Clay Notebook.
  const design = useSettings((s) => (s.design === 'marker' ? 'marker' : 'clay'))
  const sys = useSyncExternalStore(subscribe, systemDark, () => false)
  const dark = pref === 'dark' || (pref === 'system' && sys)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', dark)
    // Marker Notebook is one attribute on <html>: index.css swaps the tokens under it.
    if (design === 'marker') root.dataset.design = 'marker'
    else delete root.dataset.design
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', BROWSER_UI[design][dark ? 'dark' : 'light'])
  }, [dark, design])
  return dark
}
