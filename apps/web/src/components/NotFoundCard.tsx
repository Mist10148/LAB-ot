import { useTranslation } from 'react-i18next'
import { Baso } from '@/components/mascot/Baso'
import { ButtonLink } from '@/components/ui/button'

/** Friendly "not found" block used by missing lessons, sessions and unknown routes. */
export function NotFoundCard({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
      <Baso pose="searching" className="w-28" />
      <h1 className="text-2xl font-extrabold">{t('errors.notFoundTitle')}</h1>
      <p className="text-ink-muted">{message ?? t('errors.notFoundBody')}</p>
      <ButtonLink to="/" size="lg">
        {t('errors.goHome')}
      </ButtonLink>
    </div>
  )
}
