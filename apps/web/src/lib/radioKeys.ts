import type { KeyboardEvent } from 'react'

/**
 * WAI-ARIA radio group keys (B-118, P8-160): arrows move and wrap, Home and End jump.
 * Returns the index to choose for `key` from `i` of `n`, or -1 when the key is not one.
 */
export function radioKeyTarget(key: string, i: number, n: number): number {
  if (n <= 0) return -1
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  const step =
    key === 'ArrowRight' || key === 'ArrowDown'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowUp'
        ? -1
        : 0
  return step ? (i + step + n) % n : -1
}

/** Handles a radio's keydown: chooses the target and moves focus to it in the group. */
export function onRadioKey<T>(
  e: KeyboardEvent<HTMLElement>,
  i: number,
  items: readonly T[],
  choose: (item: T) => void,
) {
  const to = radioKeyTarget(e.key, i, items.length)
  if (to === -1) return
  e.preventDefault()
  choose(items[to])
  const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')
  radios?.[to]?.focus()
}
