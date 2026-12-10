import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Bench, type BenchHostProps } from '@/features/virtual/Bench'
import { useSharedRoom, type Placement } from './useSharedRoom'
import { newId } from '@/features/assessment/events'

/** Optional, visual-only collaboration at the selected lesson step. */
export function SharedLab({
  room,
  initialIntent,
  initialHelper = '',
  initialCode = '',
  showBench = true,
  ...props
}: BenchHostProps & {
  room: ReturnType<typeof useSharedRoom>
  initialIntent?: 'host' | 'join'
  initialHelper?: string
  initialCode?: string
  showBench?: boolean
}) {
  const { t } = useTranslation()
  const [intent, setIntent] = useState<'host' | 'join' | null>(initialIntent ?? null)
  const [address, setAddress] = useState(() => {
    try {
      return initialHelper || localStorage.getItem('sinag-shared-helper') || ''
    } catch {
      return initialHelper
    }
  })
  const [code, setCode] = useState(initialCode)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [tracking, setTracking] = useState(false)
  const moveSeq = useRef(0)
  const { identity, snapshot, status, action, leave } = room
  const { onCameraOverlayChange } = props
  const sharedActive = !!identity
  useEffect(() => {
    if (sharedActive) onCameraOverlayChange(showBench)
  }, [sharedActive, showBench, onCameraOverlayChange])

  const open = async (join: boolean) => {
    setError('')
    try {
      await room.start(address, join ? code : undefined, name)
      try {
        localStorage.setItem('sinag-shared-helper', address)
      } catch {
        /* storage is optional */
      }
    } catch {
      setError(t('sharedAr.failed'))
    }
  }
  const stop = () => {
    leave()
    setTracking(false)
    props.onCameraOverlayChange(false)
  }
  const move = (x: number, z: number, epoch: number) => {
    void action('move', {
      x: Math.max(-125, Math.min(125, x)),
      z: Math.max(-80, Math.min(80, z)),
      epoch,
      seq: ++moveSeq.current,
      action: newId(),
    })
  }
  const place = (update: Partial<Placement>) => {
    if (!snapshot) return
    void action('place', { placement: { ...snapshot.placement, ...update } })
  }
  const controls =
    snapshot &&
    identity &&
    snapshot.approved &&
    status === 'connected' &&
    tracking &&
    snapshot.controller === identity.id
  const buttonClass = 'min-h-12 min-w-12'
  const inviteUrl = identity?.host
    ? new URL(`/lessons/red-cabbage-ph`, window.location.origin)
    : null
  if (inviteUrl && identity) {
    inviteUrl.searchParams.set('shared', 'join')
    inviteUrl.searchParams.set('helper', identity.address)
    inviteUrl.searchParams.set('code', identity.code)
  }

  return (
    <div
      className="space-y-3"
      data-testid="shared-lab"
      data-shared-x={snapshot?.x}
      data-shared-z={snapshot?.z}
      data-shared-epoch={snapshot?.epoch}
    >
      <section
        className="space-y-3 rounded-2xl border border-border p-4"
        aria-label={t('sharedAr.title')}
      >
        <h3 className="font-bold">{t('sharedAr.title')}</h3>
        {!identity ? (
          <>
            <p className="text-sm">{t('sharedAr.intro')}</p>
            {!intent && (
              <div className="flex flex-wrap gap-2">
                <Button className={buttonClass} onClick={() => setIntent('host')}>
                  {t('sharedAr.host')}
                </Button>
                <Button className={buttonClass} onClick={() => setIntent('join')}>
                  {t('sharedAr.join')}
                </Button>
              </div>
            )}
            {intent && (
              <>
                <p className="text-sm">{t('sharedAr.addressHelp')}</p>
                <label className="block text-sm">
                  {t('sharedAr.address')}
                  <input
                    className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="192.168.1.2:43871"
                  />
                </label>
                {intent === 'join' && (
                  <label className="block text-sm">
                    {t('sharedAr.name')}
                    <input
                      className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
                      maxLength={24}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                )}
                {intent === 'join' && (
                  <label className="block text-sm">
                    {t('sharedAr.code')}
                    <input
                      className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
                      inputMode="numeric"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  {intent === 'host' && (
                    <Button
                      className={buttonClass}
                      disabled={!address || status === 'joining'}
                      onClick={() => void open(false)}
                    >
                      {t('sharedAr.host')}
                    </Button>
                  )}
                  {intent === 'join' && (
                    <Button
                      className={buttonClass}
                      disabled={!address || !/^\d{6}$/.test(code) || status === 'joining'}
                      onClick={() => void open(true)}
                    >
                      {t('sharedAr.join')}
                    </Button>
                  )}
                  <Button variant="outline" className={buttonClass} onClick={() => setIntent(null)}>
                    {t('sharedAr.back')}
                  </Button>
                </div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <>
            <p role="status">
              {status === 'lost'
                ? t('sharedAr.lost')
                : status === 'ended'
                  ? t('sharedAr.ended')
                  : status === 'joining'
                    ? t('sharedAr.joining')
                    : t('sharedAr.connected')}
            </p>
            <p>{t('sharedAr.room', { code: identity.code })}</p>
            {inviteUrl && (
              <div className="space-y-2">
                {(inviteUrl.hostname === 'localhost' ||
                  inviteUrl.hostname === '127.0.0.1' ||
                  new URL(identity.address).hostname.startsWith('127.')) && (
                  <p className="text-sm">{t('sharedAr.localInviteHint')}</p>
                )}
                <label className="block text-sm">
                  {t('sharedAr.invite')}
                  <input
                    readOnly
                    value={inviteUrl.toString()}
                    onFocus={(e) => e.currentTarget.select()}
                    className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
                  />
                </label>
                <Button
                  variant="outline"
                  className={buttonClass}
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(inviteUrl.toString())
                      .then(() => setCopied(true))
                      .catch(() => setCopied(false))
                  }}
                >
                  {t(copied ? 'sharedAr.copied' : 'sharedAr.copyInvite')}
                </Button>
              </div>
            )}
            <p role="status">
              {showBench
                ? tracking
                  ? t('sharedAr.aligned')
                  : t('sharedAr.align')
                : t('sharedAr.readyAtCup')}
            </p>
            {snapshot && !snapshot.approved && <p role="status">{t('sharedAr.waiting')}</p>}
            {snapshot?.approved && (
              <>
                <p>
                  {t('sharedAr.turn', {
                    name:
                      snapshot.members.find((m) => m.id === snapshot.controller)?.name ??
                      t('sharedAr.hostName'),
                  })}
                </p>
                <ul>
                  {snapshot.members.map((member) => (
                    <li key={member.id} className="flex flex-wrap items-center gap-2">
                      <span>
                        {member.name} {!member.approved && t('sharedAr.pending')}
                      </span>
                      {identity.host &&
                        member.id !== identity.id &&
                        (member.approved ? (
                          <Button
                            variant="outline"
                            className={buttonClass}
                            onClick={() => void action('turn', { target: member.id })}
                          >
                            {t('sharedAr.giveTurn')}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            className={buttonClass}
                            onClick={() => void action('admit', { target: member.id })}
                          >
                            {t('sharedAr.approve')}
                          </Button>
                        ))}
                    </li>
                  ))}
                </ul>
                {identity.host && (
                  <Button
                    variant="outline"
                    className={buttonClass}
                    onClick={() => void action('turn', { target: identity.id })}
                  >
                    {t('sharedAr.takeTurn')}
                  </Button>
                )}
                {identity.host && showBench && (
                  <fieldset
                    className="flex flex-wrap items-center gap-2"
                    disabled={!tracking || status !== 'connected'}
                    aria-label={t('sharedAr.placement')}
                  >
                    <span>{t('sharedAr.placement')}</span>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.left')}
                      onClick={() => place({ x: Math.max(-50, snapshot.placement.x - 5) })}
                    >
                      ←
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.right')}
                      onClick={() => place({ x: Math.min(50, snapshot.placement.x + 5) })}
                    >
                      →
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.up')}
                      onClick={() => place({ z: Math.max(-30, snapshot.placement.z - 5) })}
                    >
                      ↑
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.down')}
                      onClick={() => place({ z: Math.min(30, snapshot.placement.z + 5) })}
                    >
                      ↓
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.rotate')}
                      onClick={() =>
                        place({
                          yaw: snapshot.placement.yaw >= 3 ? -3 : snapshot.placement.yaw + 0.15,
                        })
                      }
                    >
                      ↻
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.smaller')}
                      onClick={() =>
                        place({ scale: Math.max(0.75, snapshot.placement.scale - 0.05) })
                      }
                    >
                      −
                    </Button>
                    <Button
                      variant="outline"
                      className={buttonClass}
                      aria-label={t('sharedAr.larger')}
                      onClick={() =>
                        place({ scale: Math.min(1.25, snapshot.placement.scale + 0.05) })
                      }
                    >
                      +
                    </Button>
                  </fieldset>
                )}
                {showBench && (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    role="group"
                    aria-label={t('sharedAr.moveCup')}
                  >
                    <span>{t('sharedAr.moveCup')}</span>
                    {(
                      [
                        ['left', -5, 0, '←'],
                        ['right', 5, 0, '→'],
                        ['up', 0, -5, '↑'],
                        ['down', 0, 5, '↓'],
                      ] as const
                    ).map(([key, dx, dz, glyph]) => (
                      <Button
                        key={key}
                        variant="outline"
                        className={buttonClass}
                        aria-label={t(`sharedAr.${key}`)}
                        disabled={!controls}
                        onClick={() => move(snapshot.x + dx, snapshot.z + dz, snapshot.epoch)}
                      >
                        {glyph}
                      </Button>
                    ))}
                  </div>
                )}
              </>
            )}
            <Button variant="outline" className={buttonClass} onClick={stop}>
              {t(identity.host ? 'sharedAr.continueSolo' : 'sharedAr.leave')}
            </Button>
          </>
        )}
      </section>
      {showBench &&
        (!identity ? (
          <Bench {...props} />
        ) : (
          snapshot?.approved && (
            <Bench
              {...props}
              event={null}
              onPour={() => undefined}
              onKnock={undefined}
              onStandUp={undefined}
              shared={{
                x: snapshot.x,
                z: snapshot.z,
                placement: snapshot.placement,
                epoch: snapshot.epoch,
                canMove: !!controls,
                onMove: move,
                onTracking: setTracking,
              }}
            />
          )
        ))}
    </div>
  )
}
