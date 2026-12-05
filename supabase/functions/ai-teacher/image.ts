// The size of a JPEG from its own header (SOF marker), without decoding it, so the server
// can enforce LLM_MAX_IMAGE_PX as well as the client (docs/AI-LAB-GUIDE.md §3).
// Pure; unit-tested from Vitest.

/** Width and height of a base64 JPEG, or null when no frame header is found. */
export function jpegSize(base64: string): { width: number; height: number } | null {
  // The frame header sits near the start; 64 KB of base64 covers any EXIF block we accept.
  let bytes: Uint8Array
  try {
    const clean = base64.slice(0, 90_000).replace(/[^A-Za-z0-9+/]/g, '')
    const head = atob(clean.slice(0, clean.length - (clean.length % 4)))
    bytes = Uint8Array.from(head, (c) => c.charCodeAt(0))
  } catch {
    return null
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++
      continue
    }
    const marker = bytes[i + 1]
    // Start-of-frame markers (baseline, progressive, ...), not DHT/JPG/DAC.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return {
        height: (bytes[i + 5] << 8) | bytes[i + 6],
        width: (bytes[i + 7] << 8) | bytes[i + 8],
      }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3])
  }
  return null
}

/** True when the image is larger than `maxPx` on its longest side, or unreadable. */
export function imageTooLarge(base64: string, maxPx: number): boolean {
  const size = jpegSize(base64)
  return !size || Math.max(size.width, size.height) > maxPx
}
