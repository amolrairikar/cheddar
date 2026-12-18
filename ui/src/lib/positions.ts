export interface Position {
  ticker: string
  quantity: string
  price: string
  value: string
  account: string
  account_type: string
  account_friendly_name: string | null
  snapshot_date: string
}

export interface Point {
  /** Midnight UTC of the snapshot day, in ms. */
  t: number
  /** Total value across all accounts, in dollars. */
  v: number
}

export interface Holding {
  ticker: string
  quantity: number
  price: number
  value: number
  /** Share of the account's value, 0 to 1. */
  allocation: number
}

export interface AccountGroup {
  account: string
  /** The user's name for the account, shown after `account`; null when none is set. */
  friendlyName: string | null
  total: number
  /** Share of the total across accounts, 0 to 1. */
  share: number
  holdings: Holding[]
}

export type Range = '3M' | '6M' | 'YTD' | '1Y' | 'All'
export const RANGES: Range[] = ['3M', '6M', 'YTD', '1Y', 'All']

const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'
const DAY = 86_400_000

/** Every stored snapshot of every account. */
export async function fetchPositions(signal?: AbortSignal): Promise<Position[]> {
  const response = await fetch(`${API_URL}/positions?start_date=1970-01-01`, { signal })
  if (!response.ok) throw new Error(`positions request failed (${response.status})`)
  const body = (await response.json()) as { positions: Position[] }
  return body.positions
}

/**
 * Set an account's friendly name; an empty or null name clears it.
 * Resolves to the name the API stored (null when cleared).
 */
export async function renameAccount(account: string, name: string | null): Promise<string | null> {
  const response = await fetch(`${API_URL}/positions/accounts/${encodeURIComponent(account)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ friendly_name: name }),
  })
  if (!response.ok) throw new Error(`rename request failed (${response.status})`)
  const body = (await response.json()) as { friendly_name: string | null }
  return body.friendly_name
}

/**
 * Total value per UTC day. Each account counts at its latest snapshot on or
 * before the day, so an account that was not snapshotted that day does not make
 * the total dip. Days before an account's first snapshot leave it out.
 */
export function buildHistory(positions: Position[]): Point[] {
  // account -> snapshot timestamp -> total value
  const snapshots = new Map<string, Map<number, number>>()
  for (const p of positions) {
    const t = Date.parse(p.snapshot_date)
    const byTime = snapshots.get(p.account) ?? new Map<number, number>()
    byTime.set(t, (byTime.get(t) ?? 0) + Number(p.value))
    snapshots.set(p.account, byTime)
  }
  // account -> day -> value of that day's last snapshot
  const perDay = new Map<string, Map<number, number>>()
  const days = new Set<number>()
  for (const [account, byTime] of snapshots) {
    const lastOfDay = new Map<number, { t: number; v: number }>()
    for (const [t, v] of byTime) {
      const d = Math.floor(t / DAY) * DAY
      const seen = lastOfDay.get(d)
      if (!seen || t > seen.t) lastOfDay.set(d, { t, v })
    }
    const values = new Map<number, number>()
    for (const [d, { v }] of lastOfDay) {
      values.set(d, v)
      days.add(d)
    }
    perDay.set(account, values)
  }
  const sorted = [...days].sort((a, b) => a - b)
  const latest = new Map<string, number>()
  return sorted.map((t) => {
    let v = 0
    for (const [account, values] of perDay) {
      const today = values.get(t)
      if (today !== undefined) latest.set(account, today)
      v += latest.get(account) ?? 0
    }
    return { t, v }
  })
}

/** Each account's newest snapshot, largest account first, largest holding first. */
export function currentGroups(positions: Position[]): AccountGroup[] {
  const newest = new Map<string, number>()
  for (const p of positions) {
    const t = Date.parse(p.snapshot_date)
    if (t > (newest.get(p.account) ?? -Infinity)) newest.set(p.account, t)
  }
  const byAccount = new Map<string, Position[]>()
  for (const p of positions) {
    if (Date.parse(p.snapshot_date) !== newest.get(p.account)) continue
    byAccount.set(p.account, [...(byAccount.get(p.account) ?? []), p])
  }
  const groups = [...byAccount].map(([account, items]) => {
    const total = items.reduce((s, p) => s + Number(p.value), 0)
    const holdings = items
      .map((p) => ({
        ticker: p.ticker,
        quantity: Number(p.quantity),
        price: Number(p.price),
        value: Number(p.value),
        allocation: total ? Number(p.value) / total : 0,
      }))
      .sort((a, b) => b.value - a.value)
    return { account, friendlyName: items[0].account_friendly_name, total, share: 0, holdings }
  })
  const grand = groups.reduce((s, g) => s + g.total, 0)
  return groups
    .map((g) => ({ ...g, share: grand ? g.total / grand : 0 }))
    .sort((a, b) => b.total - a.total)
}

const MONTHS: Partial<Record<Range, number>> = { '3M': 3, '6M': 6, '1Y': 12 }

/** The points in a range, counted back from the latest point. */
export function filterRange(points: Point[], range: Range): Point[] {
  if (range === 'All' || points.length === 0) return points
  const latest = new Date(points[points.length - 1].t)
  const cutoff =
    range === 'YTD'
      ? Date.UTC(latest.getUTCFullYear(), 0, 1)
      : Date.UTC(latest.getUTCFullYear(), latest.getUTCMonth() - MONTHS[range]!, latest.getUTCDate())
  return points.filter((p) => p.t >= cutoff)
}

/** Dollar and percent change from the first to the last point; zero below two points. */
export function change(points: Point[]): { diff: number; pct: number } {
  if (points.length < 2) return { diff: 0, pct: 0 }
  const first = points[0].v
  const diff = points[points.length - 1].v - first
  return { diff, pct: first ? (diff / first) * 100 : 0 }
}
