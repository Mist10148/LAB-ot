/**
 * "Added to your Lab Book: Beaker, Dropper" on the lesson summary (P8-305), with a link,
 * when this session found something for the first time. Builds with the journal flag only.
 */
import { useTranslation } from 'react-i18next'
import { BookMarked } from 'lucide-react'
import { ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { tr } from '@/content'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { useChallenge } from '@/features/challenge/useChallenge'
import { useSettings } from '@/lib/settings'
import { materialById } from '@/content'
import type { SessionRecord } from '@/lib/db'

/** Ids first found while this session ran (from its start to its last change). */
export function foundDuring(
  session: Pick<SessionRecord, 'startedAt' | 'updatedAt' | 'completedAt'>,
  found: ReadonlyMap<string, number>,
  tools: readonly { id: string; found: boolean; at: number | null }[],
): { materials: string[]; tools: string[] } {
  const from = session.startedAt
  const to = Math.max(session.updatedAt, session.completedAt ?? 0) + 5_000
  const inside = (at: number | null | undefined) => at != null && at >= from && at <= to
  return {
    materials: [...found].filter(([, at]) => inside(at)).map(([id]) => id),
    tools: tools.filter((x) => x.found && inside(x.at)).map((x) => x.id),
  }
}

export function AddedToLabBook({ session }: { session: SessionRecord }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { almanac, labBook, ready } = useChallenge()
  if (!ready) return null
  const fresh = foundDuring(session, almanac, labBook.tools)
  const names = [
    ...fresh.materials.map((id) => tr(materialById.get(id)?.name, locale)),
    ...fresh.tools.map((id) => tr(CATALOG[id as ItemId]?.name, locale)),
  ].filter(Boolean)
  if (!names.length) return null
  return (
    <Card className="space-y-3" data-testid="added-to-labbook">
      <p className="flex items-start gap-2 font-semibold">
        <BookMarked className="mt-0.5 size-5 shrink-0 text-sun-600" aria-hidden />
        {t('journal.added', { names: names.join(', ') })}
      </p>
      <ButtonLink to="/labbook" variant="outline" size="sm">
        {t('journal.openBook')}
      </ButtonLink>
    </Card>
  )
}
