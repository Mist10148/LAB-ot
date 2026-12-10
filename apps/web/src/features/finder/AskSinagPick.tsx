import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { materialById, tr } from '@/content'
import { askPicks, TutorUnavailableError, type Pick } from '@/features/ai/client'
import { failureNoteKey } from '@/features/ai/AiTeacherPanel'
import { useOnline } from '@/lib/useOnline'
import { isSupabaseConfigured } from '@/lib/backend'
import { useSettings } from '@/lib/settings'
import type { Suggestion } from './score'

/** A pick that has not answered by then is given up (B-152). */
export const PICK_TIMEOUT_MS = 20_000

/**
 * Optional, online-only: ask Sinag (the AI) which of the Finder's own suggestions to try
 * first. The rule-based list stays the source of truth; the AI only orders it and adds
 * a reason, and can only name experiments the Finder already found.
 */
export function AskSinagPick({
  suggestions,
  inventoryIds,
  onPicks,
}: {
  suggestions: readonly Suggestion[]
  inventoryIds: readonly string[]
  onPicks: (picks: Pick[]) => void
}) {
  const { t } = useTranslation()
  const { locale, grade } = useSettings()
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const pending = useRef<AbortController | null>(null)
  // Leaving the Finder cancels a pick still on its way, so it never lands on a page that left.
  useEffect(
    () => () => {
      pending.current?.abort()
      pending.current = null
    },
    [],
  )
  if (!isSupabaseConfigured || suggestions.length < 2) return null

  async function ask() {
    setBusy(true)
    setNote(null)
    const ctrl = new AbortController()
    pending.current = ctrl
    const timer = window.setTimeout(() => ctrl.abort(), PICK_TIMEOUT_MS)
    try {
      const picks = await askPicks(
        {
          language: locale,
          grade: grade ?? null,
          inventory: inventoryIds.map((id) => tr(materialById.get(id)?.name, 'en')).slice(0, 40),
          candidates: suggestions.slice(0, 12).map((s) => ({
            id: s.entry.id,
            title: tr(s.entry.title, 'en'),
            tier: s.tier as 'ready' | 'almost' | 'virtual',
            missing: s.missing.map((m) => tr(materialById.get(m.materialId)?.name, 'en')),
            minutes: s.entry.durationMinutes,
            grades: s.entry.grades,
          })),
        },
        ctrl.signal,
      )
      if (ctrl.signal.aborted) throw new TutorUnavailableError('http', 'timeout')
      onPicks(picks)
      if (!picks.length) setNote(t('finder.pickNone'))
    } catch (e) {
      if (pending.current !== ctrl) return
      setNote(t(failureNoteKey(e instanceof TutorUnavailableError ? e.reason : 'http')))
    } finally {
      window.clearTimeout(timer)
      if (pending.current === ctrl) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={() => void ask()} disabled={busy || !online}>
        <Lightbulb className="size-4" aria-hidden />
        {busy ? t('finder.picking') : t('finder.pick')}
      </Button>
      <p className="text-xs text-ink-soft" aria-live="polite">
        {note ?? (online ? t('finder.pickHint') : t('finder.pickOffline'))}
      </p>
    </div>
  )
}
