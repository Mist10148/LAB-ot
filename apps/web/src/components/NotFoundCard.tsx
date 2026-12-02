import { Compass } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '@/components/ui/button'

/** Friendly "not found" block used by missing lessons, sessions and unknown routes. */
export function NotFoundCard({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
      <Compass className="size-14 text-brand-600" aria-hidden />
      <h1 className="text-2xl font-extrabold">{t('errors.notFoundTitle')}</h1>
      <p className="text-slate-600">{message ?? t('errors.notFoundBody')}</p>
      <ButtonLink to="/" size="lg">
        {t('errors.goHome')}
      </ButtonLink>
    </div>
  )
}
