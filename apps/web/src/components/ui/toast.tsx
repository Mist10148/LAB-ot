/**
 * Short notes that come and go (P8-179, P8-190): "Hand mode is too slow on this phone…",
 * "New in your Lab Book: Beaker". One polite live region, so screen readers read each
 * note once; each stays 6 seconds (or until closed) and can carry one link. It rises
 * 12 px as it appears (F2DS Motion); reduced motion turns that into a fade. Only its link
 * and close button catch taps: the rest lets them through, so a note never blocks the bench.
 */
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { create } from 'zustand'

export interface Toast {
  id: number
  text: string
  link?: { to: string; label: string }
}

interface ToastState {
  toasts: Toast[]
  show: (text: string, link?: Toast['link']) => number
  dismiss: (id: number) => void
}

let nextId = 1
/** How long a note stays, ms. */
export const TOAST_MS = 6000

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  show: (text, link) => {
    const id = nextId++
    // At most three on screen: the oldest goes first.
    set((s) => ({ toasts: [...s.toasts, { id, text, link }].slice(-3) }))
    return id
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

/** Show a note from anywhere (not only from components). */
export const toast = (text: string, link?: Toast['link']) => useToasts.getState().show(text, link)

function ToastItem({ item }: { item: Toast }) {
  const { t } = useTranslation()
  const dismiss = useToasts((s) => s.dismiss)
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [item.id, dismiss])
  return (
    <li className="animate-rise pointer-events-none flex items-center gap-2 rounded-[14px] border-2 border-[#1b1b2f] bg-[#1b1b2f] px-4 py-2 text-sm font-semibold text-white shadow-sun dark:border-[#8d97cf]">
      <span className="flex-1">{item.text}</span>
      {item.link && (
        <Link
          to={item.link.to}
          onClick={() => dismiss(item.id)}
          className="pointer-events-auto inline-flex min-h-11 items-center font-bold text-sun-300 underline underline-offset-2"
        >
          {item.link.label}
        </Link>
      )}
      <button
        type="button"
        onClick={() => dismiss(item.id)}
        aria-label={t('common.close')}
        className="pointer-events-auto grid min-h-11 min-w-11 place-items-center rounded-[10px] hover:bg-white/10"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  )
}

/** Mounted once, in the app layout, above the phone and tablet nav (the laptop nav is at the top). */
export function Toaster() {
  const toasts = useToasts((s) => s.toasts)
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="toaster"
      className="no-print pointer-events-none fixed inset-x-3 bottom-28 z-40 mx-auto max-w-md md:bottom-32 desk:bottom-6"
    >
      {toasts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {toasts.map((item) => (
            <ToastItem key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  )
}
