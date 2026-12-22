import { useEffect, useMemo, useState } from 'react'
import { CashFlowCard } from '@/components/dashboard/CashFlowCard'
import { MonthComparisonCard } from '@/components/dashboard/MonthComparisonCard'
import { MonthlySpendingCard } from '@/components/dashboard/MonthlySpendingCard'
import { ReviewCard } from '@/components/dashboard/ReviewCard'
import { TopCategoriesCard } from '@/components/dashboard/TopCategoriesCard'
import { EditPanel } from '@/components/TransactionPanel'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useTransactionEditing } from '@/hooks/use-transaction-editing'
import {
  cashFlowDays,
  cumulativeSpend,
  monthWindow,
  reviewQueue,
  topCategories,
} from '@/lib/dashboard'
import { fetchRecurring } from '@/lib/recurring'
import {
  fetchCategories,
  fetchTransactions,
  toDateString,
  type Category,
  type Transaction,
} from '@/lib/transactions'

/** At most two cards per row, one on narrow screens. Shared with the loading placeholders. */
const GRID_CLASS = 'grid grid-cols-1 gap-6 xl:grid-cols-2'

const REVIEW_ROWS = 5
const TOP_CATEGORIES = 5

interface Loaded {
  /** Today according to the API, so the page agrees with the Recurring page. */
  today: string
  /** The month's expected income from recurring transactions. */
  expectedIn: number
}

function Placeholders() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard"
      role="region"
      className={GRID_CLASS}
    >
      {[480, 480, 300, 300, 300, 300].map((h, i) => (
        <Skeleton key={i} style={{ height: h }} className="w-full rounded-xl" />
      ))}
    </div>
  )
}

export function DashboardPage() {
  const [browserToday] = useState(() => toDateString(new Date()))
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [openId, setOpenId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    ;(async () => {
      const browserMonth = browserToday.slice(0, 7)
      const [recurring, list, cats] = await Promise.all([
        fetchRecurring(browserMonth, signal),
        fetchTransactions(signal),
        fetchCategories(signal),
      ])
      // The API's clock decides the month; ask again if it is not the browser's.
      const apiMonth = recurring.today.slice(0, 7)
      const month = apiMonth === browserMonth ? recurring : await fetchRecurring(apiMonth, signal)
      setTransactions(list)
      setCategories(cats)
      setLoaded({ today: recurring.today, expectedIn: Number(month.summary.expected_in) })
      setFailed(false)
    })().catch((error: unknown) => {
      if (!signal.aborted) {
        console.error(error)
        setFailed(true)
      }
    })
    return () => controller.abort()
  }, [browserToday, attempt])

  const retry = () => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }

  const editing = useTransactionEditing({
    transactions,
    setTransactions,
    categories,
    setCategories,
    onRemoved: (ids) => setOpenId((cur) => (cur !== null && ids.includes(cur) ? null : cur)),
  })

  const view = useMemo(() => {
    if (!loaded) return null
    const w = monthWindow(loaded.today)
    return {
      w,
      expectedIn: loaded.expectedIn,
      cur: cumulativeSpend(transactions, w.month, w.day),
      prev: cumulativeSpend(transactions, w.prevMonth, w.prevDays),
      queue: reviewQueue(transactions, REVIEW_ROWS),
      top: topCategories(transactions, w.month, w.day, TOP_CATEGORIES),
      cash: cashFlowDays(transactions, w.month, w.day),
    }
  }, [loaded, transactions])

  const open = openId === null ? undefined : editing.byId.get(openId)
  const markReviewed = async (t: Transaction) => {
    if (await editing.setReviewed(t, true)) setOpenId(null)
  }

  let body
  if (!view) {
    body = failed ? (
      <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
        <p>The dashboard could not be loaded.</p>
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </div>
    ) : (
      <Placeholders />
    )
  } else {
    body = (
      <>
        {failed && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <p>The dashboard could not be refreshed. The data shown may be out of date.</p>
            <Button variant="outline" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
        <div className={GRID_CLASS}>
          <MonthlySpendingCard window={view.w} spend={view.cur} expectedIn={view.expectedIn} />
          <MonthComparisonCard window={view.w} cur={view.cur} prev={view.prev} />
          <ReviewCard rows={view.queue.rows} count={view.queue.count} onOpen={setOpenId} />
          <TopCategoriesCard rows={view.top.rows} month={view.w.month} categories={categories} />
          <CashFlowCard days={view.cash} month={view.w.month} />
          <div aria-hidden className="min-h-64 rounded-xl border-2 border-dashed border-border" />
        </div>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      {body}
      {open && (
        <Sheet open onOpenChange={(next) => !next && setOpenId(null)}>
          <SheetContent showCloseButton={false} className="w-full overflow-y-auto overscroll-contain sm:max-w-md">
            <SheetTitle className="sr-only">Edit transaction</SheetTitle>
            <EditPanel
              key={open.id}
              transaction={open}
              pending={editing.pending.has(open.id)}
              categories={categories}
              tagSuggestions={editing.tags}
              onNewCategory={editing.ensureCategory}
              onPatch={(patch, message) => editing.patchOne(open.id, patch, message)}
              onUnlinkOther={editing.unlinkOther}
              onRuleCreated={() => void editing.reloadTransactions()}
              onToggleReview={() =>
                void (open.reviewed ? editing.setReviewed(open, false) : markReviewed(open))
              }
              onDelete={() => void editing.deleteIds([open.id])}
              onSplit={(parts) => editing.splitOne(open, parts)}
              onClose={() => setOpenId(null)}
            />
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
