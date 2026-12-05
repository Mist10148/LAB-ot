/**
 * Lazy-load a page chunk. After a new deploy the old chunk names are gone, so a failed
 * import reloads the page once (fresh index.html, fresh chunk names) instead of crashing.
 */
const KEY = 'sinag-chunk-reload'

export function lazyRetry<T>(
  load: () => Promise<T>,
  /**
   * `reload: false` for a chunk that has its own fallback (the 3D bench drops to 2D):
   * the failure is thrown to the error boundary instead of interrupting the lesson.
   */
  { reload = true }: { reload?: boolean } = {},
): () => Promise<T> {
  return async () => {
    try {
      const mod = await load()
      sessionStorage.removeItem(KEY)
      return mod
    } catch (err) {
      if (reload && !sessionStorage.getItem(KEY)) {
        sessionStorage.setItem(KEY, '1')
        window.location.reload()
        return new Promise<T>(() => undefined) // page is reloading
      }
      throw err
    }
  }
}
