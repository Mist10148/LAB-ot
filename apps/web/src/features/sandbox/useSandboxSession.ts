import { useEffect, useRef } from 'react'
import { newId } from '@/features/assessment/events'
import { recordEvent, saveSession } from '@/lib/db'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'
import type { SandboxState } from './bench'
import { sandboxEvents, sandboxRecord } from './session'

/**
 * Saves the sandbox as the student plays (P8-74): nothing until the first action, then
 * the session after every change and an event for each new material or experiment, all
 * queued for sync like a lesson's. Returns nothing; failures are logged, never shown
 * mid-play (the sandbox still works without storage).
 */
export function useSandboxSession(state: SandboxState) {
  const groupName = useSettings((s) => s.groupName)
  const classCode = useSettings((s) => s.classCode)
  const classId = useAuth((s) => s.classId)
  const id = useRef<string | null>(null)
  const startedAt = useRef(0)
  const saved = useRef<Pick<SandboxState, 'explored' | 'found' | 'scanAdds'> | null>(null)
  const queue = useRef(Promise.resolve())

  useEffect(() => {
    if (!state.log.length && !state.explored.length) return
    if (!id.current) {
      id.current = newId()
      startedAt.current = Date.now()
    }
    const sessionId = id.current
    const events = sandboxEvents(sessionId, saved.current, state)
    saved.current = { explored: state.explored, found: state.found, scanAdds: state.scanAdds }
    const record = sandboxRecord(
      sessionId,
      state,
      { groupName, classCode, classId },
      startedAt.current,
    )
    // One write at a time, in order: the session row is always queued before its events.
    queue.current = queue.current.then(async () => {
      try {
        await saveSession(record)
        for (const e of events) await recordEvent(e)
      } catch (err) {
        console.error('LAB-ot: could not save the sandbox', err)
      }
    })
  }, [state, groupName, classCode, classId])
}
