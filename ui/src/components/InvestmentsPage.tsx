import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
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
import { GrowthChart } from '@/components/GrowthChart'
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
      <Card className="gap-5 p-5 sm:p-7" role="region" aria-busy="true" aria-label="Loading investments">
        <p className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
          Loading investments…
        </p>
        <Skeleton className="h-70 rounded-xl bg-cheddar-wash" />
      </Card>
    )
  } else if (load.status === 'error') {
    body = (
      <Card className="items-center gap-3 px-6 py-12 text-center" role="alert">
        <h2 className="text-xl font-semibold">Couldn’t load your investments</h2>
        <p className="text-muted-foreground">The cheddar API didn’t respond as expected.</p>
        <Button type="button" className="h-11 rounded-full px-5 font-semibold" onClick={retry}>
          Try again
        </Button>
      </Card>
    )
  } else if (positions.length === 0) {
    body = (
      <Card className="items-center gap-3 px-6 py-12 text-center">
        <h2 className="text-xl font-semibold">No investments yet</h2>
        <p className="text-muted-foreground">
          Nothing has been loaded yet. Refresh your email to pull in position summaries.
        </p>
      </Card>
    )
  } else {
    const { diff, pct } = change(visible)
    const latest = history[history.length - 1]
    const first = visible[0]
    const chartLabel = `Line chart of total investment value, ${RANGE_NAMES[range]}, from ${formatDollars(first.v)} to ${formatDollars(visible[visible.length - 1].v)}`
    body = (
      <>
        <Card className="gap-5 p-5 sm:p-7" role="region" aria-label="Portfolio growth">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="sr-only">Investments</h1>
              <p className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                Total Investments
              </p>
              <div className="mt-1 text-[44px] leading-[1.1] font-bold tracking-tight">
                {formatDollars(latest.v)}
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className={cn('font-semibold', diff < 0 ? 'text-loss' : 'text-gain')}>
                  {formatChange(diff, pct)}
                </span>
                <span className="text-muted-foreground">{RANGE_NAMES[range]}</span>
              </div>
            </div>
            <RangeSelector value={range} onChange={setRange} />
          </div>
          <GrowthChart points={visible} label={chartLabel} />
        </Card>
        <section className="flex flex-col gap-4" aria-label="Current positions">
          <h2 className="text-[22px] font-semibold tracking-tight">Positions</h2>
          <PositionsTable groups={groups} onRename={rename} />
        </section>
      </>
    )
  }

  return body
}
