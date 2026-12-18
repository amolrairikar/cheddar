import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildHistory,
  change,
  currentGroups,
  filterRange,
  renameAccount,
  type Point,
  type Position,
} from './positions'

const pos = (
  account: string,
  ticker: string,
  value: number,
  snapshot_date: string,
  account_type = 'Brokerage',
  account_friendly_name: string | null = null,
): Position => ({
  ticker,
  quantity: '1.0',
  price: String(value),
  value: String(value),
  account,
  account_type,
  account_friendly_name,
  snapshot_date,
})

describe('buildHistory', () => {
  it('sums accounts at each snapshot date', () => {
    const h = buildHistory([
      pos('A', 'VTI', 600, '2026-11-01T12:00:00+00:00'),
      pos('A', 'BND', 400, '2026-11-01T12:00:00+00:00'),
      pos('B', 'VTI', 500, '2026-11-01T12:00:00+00:00'),
    ])
    expect(h).toEqual([{ t: Date.UTC(2026, 10, 1), v: 1500 }])
  })

  it('carries an account forward and leaves it out before its first snapshot', () => {
    const h = buildHistory([
      pos('A', 'VTI', 1000, '2026-11-01T12:00:00+00:00'),
      pos('A', 'VTI', 1100, '2026-11-20T12:00:00+00:00'),
      pos('B', 'VTI', 500, '2026-11-10T12:00:00+00:00'),
    ])
    expect(h.map((p) => p.v)).toEqual([1000, 1500, 1600])
  })

  it('keeps the last snapshot of a day', () => {
    const h = buildHistory([
      pos('A', 'VTI', 100, '2026-11-20T14:00:00+00:00'),
      pos('A', 'VTI', 120, '2026-11-20T21:00:00+00:00'),
    ])
    expect(h).toEqual([{ t: Date.UTC(2026, 10, 20), v: 120 }])
  })

  it('is empty with no positions', () => {
    expect(buildHistory([])).toEqual([])
  })
})

describe('currentGroups', () => {
  const data = [
    pos('A', 'VTI', 100, '2026-11-01T12:00:00+00:00', 'Roth IRA'),
    pos('A', 'VXUS', 50, '2026-11-01T12:00:00+00:00', 'Roth IRA'),
    pos('A', 'VTI', 300, '2026-11-20T12:00:00+00:00', 'Roth IRA'),
    pos('B', 'VTI', 100, '2026-11-20T12:00:00+00:00'),
    pos('B', 'BND', 500, '2026-11-20T12:00:00+00:00'),
  ]

  it('uses each account newest snapshot only', () => {
    const a = currentGroups(data).find((g) => g.account === 'A')!
    expect(a.holdings.map((h) => h.ticker)).toEqual(['VTI'])
    expect(a.total).toBe(300)
  })

  it('orders accounts and holdings by value and computes shares', () => {
    const groups = currentGroups(data)
    expect(groups.map((g) => g.account)).toEqual(['B', 'A'])
    expect(groups[0].holdings.map((h) => h.ticker)).toEqual(['BND', 'VTI'])
    expect(groups[0].holdings[0].allocation).toBeCloseTo(500 / 600)
    expect(groups[0].share).toBeCloseTo(600 / 900)
  })
})

describe('filterRange and change', () => {
  const at = (y: number, m: number, d: number, v: number): Point => ({ t: Date.UTC(y, m - 1, d), v })
  const points = [
    at(2025, 11, 15, 90),
    at(2025, 12, 15, 100),
    at(2026, 1, 15, 110),
    at(2026, 6, 15, 120),
    at(2026, 9, 15, 130),
    at(2026, 12, 15, 140),
  ]

  it('All keeps everything', () => {
    expect(filterRange(points, 'All')).toHaveLength(6)
  })

  it('3M and 6M count back calendar months from the latest point', () => {
    expect(filterRange(points, '3M').map((p) => p.v)).toEqual([130, 140])
    expect(filterRange(points, '6M').map((p) => p.v)).toEqual([120, 130, 140])
  })

  it('1Y includes the point exactly a year back', () => {
    expect(filterRange(points, '1Y').map((p) => p.v)).toEqual([100, 110, 120, 130, 140])
  })

  it('YTD starts on 1 January of the latest year', () => {
    expect(filterRange(points, 'YTD').map((p) => p.v)).toEqual([110, 120, 130, 140])
  })

  it('computes change, and zero below two points', () => {
    expect(change([at(2026, 1, 1, 10000), at(2026, 2, 1, 11000)])).toEqual({ diff: 1000, pct: 10 })
    expect(change([at(2026, 1, 1, 10000)])).toEqual({ diff: 0, pct: 0 })
    expect(change([])).toEqual({ diff: 0, pct: 0 })
  })
})

describe('friendly names', () => {
  it('carries the account friendly name into its group', () => {
    const groups = currentGroups([
      pos('A', 'VTI', 600, '2026-11-01T12:00:00+00:00', 'Brokerage', 'Roth IRA'),
      pos('A', 'BND', 100, '2026-11-01T12:00:00+00:00', 'Brokerage', 'Roth IRA'),
      pos('B', 'VTI', 50, '2026-11-01T12:00:00+00:00'),
    ])
    expect(groups.find((g) => g.account === 'A')!.friendlyName).toBe('Roth IRA')
    expect(groups.find((g) => g.account === 'B')!.friendlyName).toBeNull()
  })
})

describe('renameAccount', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('PUTs the name to the encoded account path and returns the stored name', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ account: 'Fidelity 1234', friendly_name: 'Roth IRA' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(renameAccount('Fidelity 1234', 'Roth IRA')).resolves.toBe('Roth IRA')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/positions\/accounts\/Fidelity%201234$/)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toEqual({ friendly_name: 'Roth IRA' })
  })

  it('sends null to clear the name', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ account: 'A', friendly_name: null }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(renameAccount('A', null)).resolves.toBeNull()
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ friendly_name: null })
  })

  it('throws when the API rejects the request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    await expect(renameAccount('A', 'x')).rejects.toThrow('404')
  })
})
