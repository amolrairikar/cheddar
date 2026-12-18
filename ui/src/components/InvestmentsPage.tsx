import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatChange, formatDollars } from '../lib/format'
import {
  buildHistory,
  change,
  currentGroups,
  fetchPositions,
  filterRange,
  renameAccount,
  type Position,
  type Range,
} from '../lib/positions'
import { GrowthChart } from './GrowthChart'
import { Logo } from './Logo'
import { PositionsTable } from './PositionsTable'
import { RangeSelector } from './RangeSelector'

type Load =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; positions: Position[] }

const NO_POSITIONS: Position[] = []

const RANGE_NAMES: Record<Range, string> = {
  '3M': 'past 3 months',
  '6M': 'past 6 months',
  YTD: 'year to date',
  '1Y': 'past year',
  All: 'all time',
}

function Header() {
  return (
    <header className="site-header">
      <div className="site-header__inner">
        <div className="brand">
          <Logo />
          <span className="brand__name">cheddar</span>
        </div>
        <nav className="nav" aria-label="Main">
          <a href="#">Dashboard</a>
          <a href="#">Transactions</a>
          <a href="#" aria-current="page">Investments</a>
        </nav>
      </div>
    </header>
  )
}

export function InvestmentsPage() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [range, setRange] = useState<Range>('All')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchPositions(controller.signal)
      .then((positions) => setLoad({ status: 'ready', positions }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setLoad({ status: 'error' })
        }
      })
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setLoad({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const rename = useCallback(async (account: string, name: string | null) => {
    const saved = await renameAccount(account, name)
    // Patch the loaded positions rather than refetching all of them for one field.
    setLoad((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            positions: current.positions.map((p) =>
              p.account === account ? { ...p, account_friendly_name: saved } : p,
            ),
          }
        : current,
    )
  }, [])

  const positions = load.status === 'ready' ? load.positions : NO_POSITIONS
  const history = useMemo(() => buildHistory(positions), [positions])
  const groups = useMemo(() => currentGroups(positions), [positions])
  const visible = useMemo(() => filterRange(history, range), [history, range])

  let body
  if (load.status === 'loading') {
    body = (
      <section className="card growth" aria-busy="true" aria-label="Loading investments">
        <p className="eyebrow">Loading investments…</p>
        <div className="skeleton" />
      </section>
    )
  } else if (load.status === 'error') {
    body = (
      <section className="card state" role="alert">
        <h2>Couldn’t load your investments</h2>
        <p>The cheddar API didn’t respond as expected.</p>
        <button type="button" onClick={retry}>Try again</button>
      </section>
    )
  } else if (positions.length === 0) {
    body = (
      <section className="card state">
        <h2>No investments yet</h2>
        <p>Nothing has been loaded yet. Refresh your email to pull in position summaries.</p>
      </section>
    )
  } else {
    const { diff, pct } = change(visible)
    const latest = history[history.length - 1]
    const first = visible[0]
    const chartLabel = `Line chart of total investment value, ${RANGE_NAMES[range]}, from ${formatDollars(first.v)} to ${formatDollars(visible[visible.length - 1].v)}`
    body = (
      <>
        <section className="card growth" aria-label="Portfolio growth">
          <div className="growth__top">
            <div>
              <h1 className="sr-only">Investments</h1>
              <p className="eyebrow">Total Investments</p>
              <div className="total">{formatDollars(latest.v)}</div>
              <div className="delta">
                <span className={`delta__value${diff < 0 ? ' delta__value--down' : ''}`}>
                  {formatChange(diff, pct)}
                </span>
                <span className="delta__range">{RANGE_NAMES[range]}</span>
              </div>
            </div>
            <RangeSelector value={range} onChange={setRange} />
          </div>
          <GrowthChart points={visible} label={chartLabel} />
        </section>
        <section className="positions" aria-label="Current positions">
          <h2>Positions</h2>
          <PositionsTable groups={groups} onRename={rename} />
        </section>
      </>
    )
  }

  return (
    <>
      <Header />
      <main className="page">{body}</main>
    </>
  )
}
