/**
 * "Save your progress?" (docs/plans/student-accounts.md §4, P8-110): after a learner's
 * first finished lesson, a gentle, dismissible offer of an optional account. It never
 * blocks anything; "Not now" puts it off for 7 days; it is never shown without a backend,
 * to a teacher, or to a learner who already has an account.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { CloudUpload } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ACCOUNT_SNOOZE_MS, shouldOfferAccount, useSettings } from '@/lib/settings'
import { isSupabaseConfigured } from '@/lib/backend'
import { AccountNotice } from './AccountNotice'
import { flags } from '@/lib/flags'

// With the welcome page on, its one sign-in form, coming back to the lessons (P8-314).
const WELCOME_SIGNUP = '/welcome?role=student&mode=up&next=/lessons'
const WELCOME_SIGNIN = '/welcome?role=student&mode=in&next=/lessons'

export function SaveProgressCard() {
  const { t } = useTranslation()
  const { role, anonymous } = useAuth()
  const snoozedUntil = useSettings((s) => s.accountPromptSnoozedUntil)
  const update = useSettings((s) => s.update)
  const completed = useLiveQuery(
    () => db.sessions.filter((s) => s.status === 'completed' && !s.demo).count(),
    [],
    0,
  )
  const offer = shouldOfferAccount({
    configured: isSupabaseConfigured,
    role,
    anonymous,
    completedLessons: completed,
    snoozedUntil,
    now: Date.now(),
  })
  if (!offer) return null
  return (
    <Card className="space-y-3" data-testid="save-progress">
      <h2 className="flex items-center gap-2 font-bold">
        <CloudUpload className="size-5 text-accent-ink" aria-hidden />
        {t('account.offerTitle')}
      </h2>
      <AccountNotice />
      <div className="flex flex-wrap gap-2">
        <ButtonLink
          to={flags.welcome ? WELCOME_SIGNUP : '/settings?account=signup#account'}
          size="sm"
        >
          {t('account.create')}
        </ButtonLink>
        <ButtonLink
          to={flags.welcome ? WELCOME_SIGNIN : '/settings?account=signin#account'}
          size="sm"
          variant="outline"
        >
          {t('account.signIn')}
        </ButtonLink>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => update({ accountPromptSnoozedUntil: Date.now() + ACCOUNT_SNOOZE_MS })}
        >
          {t('account.notNow')}
        </Button>
      </div>
    </Card>
  )
}
