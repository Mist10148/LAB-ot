import { isRouteErrorResponse, useRouteError } from 'react-router'
import { RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Baso } from '@/components/mascot/Baso'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button, ButtonLink } from '@/components/ui/button'

/** Shown instead of React Router's default crash screen. Progress is safe in IndexedDB. */
export function RouteError() {
  const error = useRouteError()
  const { t } = useTranslation()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundCard />
  if (import.meta.env.DEV) console.error(error)
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center"
    >
      <Baso pose="notyet" className="w-28" />
      <h1 className="text-2xl font-extrabold">{t('errors.crashTitle')}</h1>
      <p className="text-ink-muted">{t('errors.crashBody')}</p>
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}>
          <RefreshCw className="size-5" /> {t('errors.reload')}
        </Button>
        <ButtonLink to="/" variant="outline">
          {t('errors.goHome')}
        </ButtonLink>
      </div>
    </div>
  )
}
