import { useSyncExternalStore } from 'react'

export type Route =
  | 'dashboard'
  | 'investments'
  | 'transactions'
  | 'recurring'
  | 'reports'
  | 'settings/categories'
  | 'settings/rules'
  | 'settings/account'

/** The page a URL hash selects; no hash or an unknown one selects the Dashboard. */
export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split('?')[0].toLowerCase()
  if (
    name === 'investments' ||
    name === 'transactions' ||
    name === 'recurring' ||
    name === 'reports' ||
    name === 'settings/categories' ||
    name === 'settings/rules' ||
    name === 'settings/account'
  )
    return name
  return 'dashboard'
}

/** The id in a `#transactions?open=<id>` link, or null. */
export function openIdFromHash(hash: string): number | null {
  const value = new URLSearchParams(hash.split('?')[1] ?? '').get('open')
  return value !== null && /^\d+$/.test(value) ? Number(value) : null
}

/** The tab in a `#transactions?tab=review` link, or null for no tab or one that is not known. */
export function tabFromHash(hash: string): 'review' | null {
  return new URLSearchParams(hash.split('?')[1] ?? '').get('tab') === 'review' ? 'review' : null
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
    () => 'dashboard',
  )
}
