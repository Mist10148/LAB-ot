import { useCallback, useEffect, useRef, useState } from 'react'

export interface Placement {
  x: number
  z: number
  yaw: number
  scale: number
}
export interface RoomSnapshot {
  approved: boolean
  host: string
  controller: string
  epoch: number
  version: number
  x: number
  z: number
  placement: Placement
  members: { id: string; name: string; approved: boolean }[]
}
interface Identity {
  address: string
  code: string
  id: string
  secret: string
  host: boolean
}

/** Require a literal private IPv4 address so an entered URL cannot target arbitrary websites. */
export function helperAddress(input: string): string {
  const url = new URL(input.includes('://') ? input : `http://${input}`)
  const pieces = url.hostname.split('.').map(Number)
  const local =
    pieces.length === 4 &&
    pieces.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (pieces[0] === 10 ||
      (pieces[0] === 172 && pieces[1] >= 16 && pieces[1] <= 31) ||
      (pieces[0] === 192 && pieces[1] === 168) ||
      (pieces[0] === 169 && pieces[1] === 254) ||
      pieces[0] === 127)
  if (
    url.protocol !== 'http:' ||
    !local ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('address')
  return url.origin
}

async function post<T>(
  address: string,
  path: string,
  data: unknown,
  keepalive = false,
): Promise<T> {
  const response = await fetch(`${address}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(data),
    keepalive,
    signal: keepalive ? undefined : AbortSignal.timeout(5000),
  })
  if (!response.ok)
    throw new Error(
      response.status === 404 || response.status === 403 ? 'unavailable' : 'connection',
    )
  return response.json() as Promise<T>
}

export function useSharedRoom() {
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null)
  const [status, setStatus] = useState<'idle' | 'joining' | 'connected' | 'lost' | 'ended'>('idle')
  const identityRef = useRef<Identity | null>(null)
  const active = useRef(true)
  const call = useCallback(
    async <T>(i: Identity, path: string, extra: object = {}, keepalive = false) =>
      post<T>(i.address, path, { code: i.code, id: i.id, secret: i.secret, ...extra }, keepalive),
    [],
  )

  const start = useCallback(async (address: string, code?: string, name?: string) => {
    setStatus('joining')
    try {
      const base = helperAddress(address)
      const result = await post<{ code: string; id: string; secret: string }>(
        base,
        code ? 'join' : 'create',
        code ? { code: code.trim(), name } : {},
      )
      const next = { ...result, address: base, host: !code }
      if (!active.current) {
        void post(base, 'leave', result, true).catch(() => undefined)
        return
      }
      identityRef.current = next
      setIdentity(next)
      setStatus('connected')
    } catch (error) {
      setStatus('ended')
      throw error
    }
  }, [])

  const leave = useCallback(() => {
    const i = identityRef.current
    identityRef.current = null
    setIdentity(null)
    setSnapshot(null)
    setStatus('idle')
    if (i) void call(i, 'leave', {}, true).catch(() => undefined)
  }, [call])

  useEffect(() => {
    active.current = true
    const closeOnPageHide = () => {
      const i = identityRef.current
      if (i) void call(i, 'leave', {}, true).catch(() => undefined)
    }
    window.addEventListener('pagehide', closeOnPageHide)
    return () => {
      active.current = false
      window.removeEventListener('pagehide', closeOnPageHide)
      const i = identityRef.current
      identityRef.current = null
      if (i) void call(i, 'leave', {}, true).catch(() => undefined)
    }
  }, [call])

  useEffect(() => {
    if (!identity) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const next = await call<RoomSnapshot>(identity, 'poll')
        if (!cancelled && identityRef.current === identity) {
          setSnapshot((current) => (!current || next.version > current.version ? next : current))
          setStatus('connected')
        }
      } catch (error) {
        if (!cancelled && identityRef.current === identity)
          setStatus(error instanceof Error && error.message === 'unavailable' ? 'ended' : 'lost')
      }
      if (!cancelled) timer = setTimeout(poll, 700)
    }
    void poll()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [identity, call])

  const action = useCallback(
    async (path: string, extra: object) => {
      const i = identityRef.current
      if (!i) return
      try {
        const next = await call<RoomSnapshot>(i, path, extra)
        if (active.current && identityRef.current === i)
          setSnapshot((current) => (!current || next.version > current.version ? next : current))
      } catch {
        if (active.current) setStatus('lost')
      }
    },
    [call],
  )

  return { identity, snapshot, status, start, leave, action }
}
