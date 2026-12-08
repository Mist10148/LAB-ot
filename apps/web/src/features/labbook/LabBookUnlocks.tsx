/**
 * "New in your Lab Book: Beaker" (P8-190): watches the Lab Book while the app runs and
 * shows one note, with a link, naming the lessons finished and the tools found for the
 * first time, in a lesson, the sandbox or the Finder. Nothing on start-up or when the group
 * changes: only what is new while you play. Mounted once, in the app layout.
 */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/components/ui/toast'
import { getLesson, tr } from '@/content'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { useChallenge } from '@/features/challenge/useChallenge'
import { useSettings } from '@/lib/settings'
import { newlyFound, type LabBookView } from './unlock'

/** Names in one note; the rest is counted ("… +2"). */
const MAX_NAMES = 4

export function LabBookUnlocks() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const group = useSettings((s) => `${s.groupName}|${s.classCode}`)
  const { labBook, ready } = useChallenge()
  const seen = useRef<{ group: string; view: LabBookView } | null>(null)

  useEffect(() => {
    if (!ready) return
    const before = seen.current?.group === group ? seen.current.view : null
    seen.current = { group, view: labBook }
    const fresh = newlyFound(before, labBook)
    // One note per change, naming everything new (a finished lesson can bring several).
    const names = [
      ...fresh.lessons.map((id) => tr(getLesson(id)?.title, locale)),
      ...fresh.tools.map((id) => tr(CATALOG[id as ItemId]?.name, locale)),
    ]
    if (!names.length) return
    const shown = names.slice(0, MAX_NAMES).join(', ')
    const more = names.length - MAX_NAMES
    toast(t('labbook.newEntry', { name: more > 0 ? `${shown} +${more}` : shown }), {
      to: fresh.lessons.length ? '/labbook?tab=lessons' : '/labbook?tab=tools',
      label: t('labbook.open'),
    })
  }, [labBook, ready, group, locale, t])
  return null
}
