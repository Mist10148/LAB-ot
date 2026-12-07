/**
 * Name-based UUIDs (version 5, SHA-1, RFC 9562 §5.5). The same name always gives the same
 * id, so a learner's work outside a lesson (a mini-game, the weekly kit, a bug hunt, a
 * quest choice) uploads under one holder session per local id, on every phone (P8-106).
 */

/** LAB-ot's own namespace for holder sessions (a fixed random UUID). */
export const LABOT_NAMESPACE = '6f1c2a9e-4b7d-4e35-9a0c-3d5e8f21b7a4'

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

export async function uuidv5(name: string, namespace = LABOT_NAMESPACE): Promise<string> {
  const ns = Uint8Array.from(
    namespace
      .replace(/-/g, '')
      .match(/../g)!
      .map((h) => parseInt(h, 16)),
  )
  const bytes = new Uint8Array([...ns, ...new TextEncoder().encode(name)])
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes)).slice(0, 16)
  digest[6] = (digest[6] & 0x0f) | 0x50 // version 5
  digest[8] = (digest[8] & 0x3f) | 0x80 // RFC 4122 variant
  const h = hex(digest)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
