// Minimal SSE reader shared by provider adapters.

function dataOf(part: string): string {
  return part
    .split(/\r?\n/)
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trimStart())
    .join('\n')
}

/** Yield the `data:` payloads of an SSE response body, including a final event with no trailing blank line. */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split(/\r?\n\r?\n/)
      buffer = parts.pop() ?? ''
      for (const part of parts) {
        const data = dataOf(part)
        if (data) yield data
      }
    }
    buffer += decoder.decode()
    const tail = dataOf(buffer)
    if (tail) yield tail
  } finally {
    reader.releaseLock()
  }
}
