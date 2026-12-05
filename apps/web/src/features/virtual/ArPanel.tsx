/**
 * The AR overlay's status line and bottom panel (P8-24). Plain DOM with no three.js, so
 * it is unit-tested without an XR session. "Move tray" lets the tray follow the surface
 * again (the next tap places it), so students never need to leave AR to reposition it.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function ArPanel({
  placing,
  surface,
  direct,
  controls,
  onPlace,
  onMoveTray,
  onResetTray,
  onExit,
}: {
  /** Not placed yet: the tray follows the hit-test point. */
  placing: boolean
  surface: boolean
  direct: boolean
  controls: ReactNode
  onPlace: () => void
  onMoveTray: () => void
  onResetTray: () => void
  onExit: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <div
        role="status"
        className="absolute inset-x-3 top-4 rounded-xl bg-slate-950/85 p-3 text-center text-sm font-semibold text-white"
      >
        {placing
          ? t(surface ? 'player.arTapToPlace' : 'player.arFindSurface')
          : t(direct ? 'player.arPlacedDirect' : 'player.arPlaced')}
      </div>
      <div className="pointer-events-auto absolute inset-x-3 bottom-4 max-h-[55vh] space-y-2 overflow-y-auto rounded-xl bg-surface/95 p-3 text-ink shadow-lg">
        {placing ? (
          <Button block disabled={!surface} onClick={onPlace}>
            {t('player.arPlace')}
          </Button>
        ) : (
          <>
            {controls}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="min-h-11" onClick={onMoveTray}>
                {t('player.arMoveTray')}
              </Button>
              <Button variant="outline" size="sm" className="min-h-11" onClick={onResetTray}>
                {t('player.arResetTray')}
              </Button>
            </div>
          </>
        )}
        <Button block variant="outline" onClick={onExit}>
          {t('player.arExit')}
        </Button>
      </div>
    </>
  )
}
