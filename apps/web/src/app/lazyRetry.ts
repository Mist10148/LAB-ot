/**
 * Lazy-load a page chunk. After a new deploy the old chunk names are gone, so a failed
 * import reloads the page once (fresh index.html, fresh chunk names) instead of crashing.
 */
const KEY = 'sinag-chunk-reload'

export function lazyRetry<T>(load: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      const mod = await load()
      sessionStorage.removeItem(KEY)
      return mod
    } catch (err) {
      if (!sessionStorage.getItem(KEY)) {
        sessionStorage.setItem(KEY, '1')
        window.location.reload()
        return new Promise<T>(() => undefined) // page is reloading
      }
      throw err
    }
  }
}
