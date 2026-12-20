import type { Page, Route } from '@playwright/test'
import { API_URL } from './data'

/** A `POST /refresh` body reporting `parsed` new transactions and `failed` unparseable emails. */
export function refreshResult(parsed: number, failed = 0) {
  return {
    parsed_count: parsed,
    failed_count: failed,
    parsed: Array.from({ length: parsed }, (_, i) => ({ uid: String(i), result: { type: 'transaction' } })),
  }
}

/**
 * Stand in for the mailbox (the real `/refresh` needs one). `beforeReply` can insert the rows the
 * "sync" is supposed to have found.
 */
export async function mockRefresh(
  page: Page,
  { parsed = 0, failed = 0, beforeReply }: { parsed?: number; failed?: number; beforeReply?: () => Promise<void> } = {},
) {
  await page.route('**/refresh', async (route) => {
    await beforeReply?.()
    await route.fulfill({ json: refreshResult(parsed, failed) })
  })
}

export async function mockRefreshError(page: Page, status: number, detail = 'error') {
  await page.route('**/refresh', (route) => route.fulfill({ status, json: { detail } }))
}

export async function mockRefreshUnreachable(page: Page) {
  await page.route('**/refresh', (route) => route.abort())
}

/** A `/refresh` that stays pending until `release()`; `requests()` counts how many were sent. */
export async function mockRefreshPending(page: Page, parsed = 0) {
  let count = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/refresh', async (route) => {
    count++
    await gate
    await route.fulfill({ json: refreshResult(parsed) })
  })
  return { release, requests: () => count }
}

/** Fail `PATCH /transactions/:id` with a 500: every one, or only the `nth` (1-based). */
export async function failPatches(page: Page, nth?: number) {
  let seen = 0
  await page.route('**/transactions/*', (route: Route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    return nth === undefined || ++seen === nth ? route.fulfill({ status: 500, body: '{}' }) : route.fallback()
  })
}

/** The JSON bodies of every `PATCH /transactions/:id` the page sends. */
export async function recordPatches(page: Page): Promise<unknown[]> {
  const bodies: unknown[] = []
  await page.route('**/transactions/*', (route) => {
    if (route.request().method() === 'PATCH') bodies.push(route.request().postDataJSON())
    return route.fallback()
  })
  return bodies
}

/** Hold responses for requests matching `pattern` for `ms` milliseconds. */
export async function delayRoute(page: Page, pattern: string, ms: number) {
  await page.route(pattern, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms))
    await route.continue()
  })
}

/** Abort requests matching `pattern` until the returned `recover()` is called. */
export async function failRouteUntilRecovered(page: Page, pattern: string) {
  let failing = true
  await page.route(pattern, (route) => (failing ? route.abort() : route.continue()))
  return { recover: () => void (failing = false) }
}

/** Make the API answer `status` to every request matching `pattern`. */
export async function respondWith(page: Page, pattern: string, status: number) {
  await page.route(pattern, (route) => route.fulfill({ status, body: '{}' }))
}

/** Count `GET /transactions` requests from now on. */
export function countListRequests(page: Page): () => number {
  let n = 0
  page.on('request', (r) => {
    if (r.method() === 'GET' && new URL(r.url()).pathname === '/transactions') n++
  })
  return () => n
}

/** Create a transaction through the API, as if the mailbox had delivered it. */
export async function apiCreate(input: { merchant: string; amount: string; date: string; account: string }) {
  await fetch(`${API_URL}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      merchant: input.merchant,
      amount: input.amount,
      transaction_type: Number(input.amount) < 0 ? 'Expense' : 'Income',
      transaction_date: input.date,
      account: input.account,
    }),
  })
}
