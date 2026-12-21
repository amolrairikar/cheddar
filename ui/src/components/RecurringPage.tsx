import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, List, Repeat } from 'lucide-react'
import { CalendarView, DetailCard, ListView, SummaryCards } from '@/components/RecurringParts'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  fetchRecurring,
  monthLabel,
  occurrenceKey,
  shiftMonth,
  type RecurringResponse,
} from '@/lib/recurring'
import { fetchTransactions, toDateString } from '@/lib/transactions'
import { cn } from '@/lib/utils'

type View = 'calendar' | 'list'

export function RecurringPage() {
  const [browserToday] = useState(() => toDateString(new Date()))
  const [month, setMonth] = useState(browserToday.slice(0, 7))
  const [data, setData] = useState<RecurringResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [view, setView] = useState<View>('calendar')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [anyRecurring, setAnyRecurring] = useState<boolean | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchRecurring(month, controller.signal)
      .then((loaded) => {
        setData(loaded)
        setFailed(false)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setFailed(true)
        }
      })
    return () => controller.abort()
  }, [month, attempt])

  // With nothing expected this month, check whether any recurring transaction exists at all.
  const empty = data !== null && data.month === month && data.occurrences.length === 0
  useEffect(() => {
    if (!empty || anyRecurring !== null) return
    const controller = new AbortController()
    fetchTransactions(controller.signal)
      .then((list) => setAnyRecurring(list.some((t) => t.recurrence !== null)))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setAnyRecurring(true) // cannot tell: show the calendar rather than a wrong empty state
        }
      })
    return () => controller.abort()
  }, [empty, anyRecurring])

  const go = (next: (m: string) => string) => {
    setFailed(false)
    setMonth(next)
  }

  // Escape closes the detail card, unless the user is typing.
  const hasSelection = selectedKey !== null
  useEffect(() => {
    if (!hasSelection) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
      if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing) setSelectedKey(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasSelection])

  const today = data?.today ?? browserToday
  const loading = !failed && (data === null || data.month !== month)
  const checking = empty && anyRecurring === null
  const shown = data && !loading ? data : failed ? data : null
  const selected = shown?.occurrences.find((o) => occurrenceKey(o) === selectedKey) ?? null
  const heading = monthLabel(shown?.month ?? month)

  let body
  if (failed && !shown) {
    body = null
  } else if (loading || checking || !shown) {
    body = (
      <div aria-busy="true" aria-label="Loading recurring transactions" className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  } else if (empty && anyRecurring === false) {
    body = (
      <Card className="items-center gap-3 px-6 py-12 text-center">
        <Repeat aria-hidden className="size-8 text-muted-foreground" />
        <p className="text-lg font-semibold">No recurring transactions yet</p>
        <p className="max-w-md text-muted-foreground">
          Open a transaction and turn on Recurring to track bills, subscriptions and paychecks here.
        </p>
        <Button render={<a href="#transactions" />}>Go to Transactions</Button>
      </Card>
    )
  } else {
    body = (
      <>
        <SummaryCards summary={shown.summary} />
        <div className={cn('grid items-start gap-4', selected && 'lg:grid-cols-[minmax(0,1fr)_20rem]')}>
          <Card className="p-0">
            {view === 'calendar' ? (
              <CalendarView
                month={shown.month}
                today={shown.today}
                occurrences={shown.occurrences}
                selectedKey={selected ? selectedKey : null}
                onSelect={setSelectedKey}
              />
            ) : (
              <ListView
                occurrences={shown.occurrences}
                today={shown.today}
                selectedKey={selected ? selectedKey : null}
                onSelect={setSelectedKey}
              />
            )}
          </Card>
          <DetailCard occurrence={selected} today={shown.today} onClose={() => setSelectedKey(null)} />
        </div>
      </>
    )
  }

  const hideChrome = empty && anyRecurring === false && !failed
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Recurring</h1>
      </div>
      {!hideChrome && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => go((m) => shiftMonth(m, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <h2 className="min-w-40 text-center text-lg font-semibold">{heading}</h2>
            <Button variant="outline" size="icon" aria-label="Next month" onClick={() => go((m) => shiftMonth(m, 1))}>
              <ChevronRight aria-hidden />
            </Button>
            <Button variant="outline" onClick={() => go(() => today.slice(0, 7))}>
              Today
            </Button>
          </div>
          <div role="group" aria-label="View" className="flex gap-0.5 rounded-lg border bg-muted p-0.5">
            {(
              [
                ['calendar', 'Calendar', CalendarDays],
                ['list', 'List', List],
              ] as const
            ).map(([value, label, Icon]) => (
              <Button
                key={value}
                variant="ghost"
                size="sm"
                className={view === value ? 'bg-white text-foreground shadow-sm hover:bg-white' : 'text-muted-foreground'}
                aria-pressed={view === value}
                onClick={() => setView(value)}
              >
                <Icon aria-hidden />
                {label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {failed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-status-late-line bg-status-late-bg px-4 py-3 text-status-late">
          <p>Recurring transactions could not be loaded.</p>
          <Button variant="outline" onClick={() => {
              setFailed(false)
              setAttempt((n) => n + 1)
            }}>
            Retry
          </Button>
        </div>
      )}
      {body}
    </div>
  )
}
