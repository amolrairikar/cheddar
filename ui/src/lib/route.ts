import { useSyncExternalStore } from 'react'

export type Route = 'investments' | 'transactions' | 'recurring' | 'settings/categories'

/** The page a URL hash selects; no hash or an unknown one selects Investments. */
export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split('?')[0].toLowerCase()
  if (name === 'transactions' || name === 'recurring' || name === 'settings/categories') return name
  return 'investments'
}

/** The id in a `#transactions?open=<id>` link, or null. */
export function openIdFromHash(hash: string): number | null {
  const value = new URLSearchParams(hash.split('?')[1] ?? '').get('open')
  return value !== null && /^\d+$/.test(value) ? Number(value) : null
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The current page, following the URL hash (including back and forward). */
export function useRoute(): Route {
  return useSyncExternalStore(
    subscribe,
    () => parseRoute(window.location.hash),
    () => 'investments',
  )
}
