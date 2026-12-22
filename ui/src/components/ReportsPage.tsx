import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { CashFlowTab } from '@/components/reports/CashFlowTab'
import { CategoryDrawer } from '@/components/reports/CategoryDrawer'
import { CategoryTab } from '@/components/reports/CategoryTab'
import { EditPanel } from '@/components/TransactionPanel'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTransactionEditing } from '@/hooks/use-transaction-editing'
import { UNCATEGORIZED_LABEL } from '@/lib/dashboard'
import type { Period } from '@/lib/reports'
import {
  fetchCategories,
  fetchTransactions,
  toDateString,
  type Category,
  type Direction,
  type Transaction,
} from '@/lib/transactions'

const TABS = [
  { value: 'income', label: 'Income' },
  { value: 'spending', label: 'Spending' },
  { value: 'cash-flow', label: 'Cash Flow' },
]

/** The category whose drawer is open. */
interface Drawer {
  category: string | null
  direction: Direction
}

export function ReportsPage() {
  const [today] = useState(() => toDateString(new Date()))
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [period, setPeriod] = useState<Period>('year')
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([fetchTransactions(controller.signal), fetchCategories(controller.signal)])
      .then(([list, cats]) => {
        setTransactions(list)
        setCategories(cats)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setStatus('error')
        }
      })
    return () => controller.abort()
  }, [attempt])

  const retry = () => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  const editing = useTransactionEditing({
    transactions,
    setTransactions,
    categories,
    setCategories,
    onRemoved: (ids) => setEditingId((cur) => (cur !== null && ids.includes(cur) ? null : cur)),
  })
  const open = editingId === null ? undefined : editing.byId.get(editingId)

  const close = () => {
    setDrawer(null)
    setEditingId(null)
  }

  const categoryTab = (direction: Direction) => (
    <CategoryTab
      direction={direction}
      transactions={transactions}
      categories={categories}
      today={today}
      period={period}
      onPeriod={setPeriod}
      onOpen={(category) => setDrawer({ category, direction })}
    />
  )

  let body
  if (status === 'loading') {
    body = (
      <div role="region" aria-busy="true" aria-label="Loading reports">
        <Skeleton className="aspect-[2/1] max-h-[760px] min-h-[300px] w-full rounded-2xl" />
      </div>
    )
  } else if (status === 'error') {
    body = (
      <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
        <p>The reports could not be loaded.</p>
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </div>
    )
  } else {
    body = (
      <Tabs defaultValue="spending" className="gap-5">
        <TabsList variant="line" className="w-full justify-start gap-4 border-b group-data-horizontal/tabs:h-11">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="flex-none px-1 text-[15px] text-muted-foreground">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="income">{categoryTab('income')}</TabsContent>
        <TabsContent value="spending">{categoryTab('expense')}</TabsContent>
        <TabsContent value="cash-flow">
          <CashFlowTab transactions={transactions} categories={categories} today={today} />
        </TabsContent>
      </Tabs>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
      {body}
      {drawer && (
        <Sheet open onOpenChange={(next) => !next && close()}>
          <SheetContent showCloseButton={false} className="w-full gap-0 overflow-y-auto overscroll-contain data-[side=right]:sm:max-w-lg">
            <SheetTitle className="sr-only">
              {open ? 'Edit transaction' : (drawer.category ?? UNCATEGORIZED_LABEL)}
            </SheetTitle>
            {open ? (
              <>
                <Button variant="ghost" className="mx-2 mt-2 self-start" autoFocus onClick={() => setEditingId(null)}>
                  <ChevronLeft aria-hidden />
                  Back to {drawer.category ?? UNCATEGORIZED_LABEL}
                </Button>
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
                  onToggleReview={() => void editing.setReviewed(open, !open.reviewed)}
                  onDelete={() => void editing.deleteIds([open.id])}
                  onSplit={(parts) => editing.splitOne(open, parts)}
                  onClose={close}
                />
              </>
            ) : (
              <CategoryDrawer
                category={drawer.category}
                direction={drawer.direction}
                transactions={transactions}
                categories={categories}
                today={today}
                onEdit={setEditingId}
                onClose={close}
              />
            )}
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
