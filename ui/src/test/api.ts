import { vi } from 'vitest'

export interface Call {
  method: string
  /** Path and query, such as `/rules/3?keep_changes=true`. */
  path: string
  body: unknown
}

type Reply = unknown | ((call: Call) => unknown | Response)

/**
 * Stand in for the API. `routes` maps "METHOD /path" to a JSON body (or a function of the call
 * returning a body or a `Response`); a request with no route answers 404. Returns every call made.
 */
export function mockApi(routes: Record<string, Reply>): Call[] {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname, search } = new URL(url)
      const call: Call = {
        method: init?.method ?? 'GET',
        path: pathname + search,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      }
      calls.push(call)
      const reply = routes[`${call.method} ${call.path}`] ?? routes[`${call.method} ${pathname}`]
      if (reply === undefined) return new Response('{}', { status: 404 })
      const out = typeof reply === 'function' ? (reply as (c: Call) => unknown)(call) : reply
      return out instanceof Response ? out : new Response(JSON.stringify(out), { status: 200 })
    }),
  )
  return calls
}

export const fail = (status: number) => new Response('{}', { status })
