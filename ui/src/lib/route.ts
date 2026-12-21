import { useSyncExternalStore } from 'react'

export type Route = 'investments' | 'transactions' | 'settings/categories'

/** The page a URL hash selects; no hash or an unknown one selects Investments. */
export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').toLowerCase()
  if (name === 'transactions' || name === 'settings/categories') return name
  return 'investments'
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
