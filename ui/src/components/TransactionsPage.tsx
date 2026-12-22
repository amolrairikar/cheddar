import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { AddPanel, EditPanel } from '@/components/TransactionPanel'
import { BulkBar } from '@/components/BulkBar'
import { TransactionsPagination } from '@/components/TransactionsPagination'
import { TransactionsTable } from '@/components/TransactionsTable'
import { TransactionsToolbar } from '@/components/TransactionsToolbar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMediaQuery } from '@/hooks/use-media-query'
import { notify, useTransactionEditing } from '@/hooks/use-transaction-editing'
import { openIdFromHash, tabFromHash } from '@/lib/route'
import {
  ApiError,
  DEFAULT_PAGE_SIZE,
  DEFAULT_SORT,
  accountChoices,
  accountNames,
  createTransaction,
  defaultRange,
  deleteTransactions,
  fetchCategories,
  fetchTransactions,
  filterTransactions,
  groupByDay,
  inversePatch,
  noFilters,
  paginate,
  runBulk,
  sameRange,
  sortTransactions,
  syncMessage,
  syncTransactions,
  tabCounts,
  toDateString,
  updateTransaction,
  type Category,
  type DateRange,
  type Filters,
  type NewTransaction,
  type Sort,
  type SortKey,
  type Tab,
  type Transaction,
  type TransactionPatch,
} from '@/lib/transactions'

type Status = 'loading' | 'error' | 'ready'
type Panel = { kind: 'edit'; id: number } | { kind: 'add' } | null

const TABS: { value: Tab; label: string }[] = [
  { value: 'review', label: 'Needs review' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'all', label: 'All' },
]

const FIRST_SORT: Record<SortKey, Sort['dir']> = { date: 'desc', merchant: 'asc', amount: 'desc' }

/** Keyboard events that start in a field are the user typing. */
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) ||
    el.isContentEditable ||
    el.getAttribute('role') === 'combobox'
  )
}

/** Sticky side panel that scrolls internally and always fits between its current top edge and the viewport bottom. */
function DockedPanel({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [maxHeight, setMaxHeight] = useState<number>()
  useEffect(() => {
    const update = () => {
      const top = ref.current?.getBoundingClientRect().top ?? 0
      setMaxHeight(Math.max(240, window.innerHeight - Math.max(top, 16) - 16))
    }
    update()
    window.addEventListener('scroll', update, { passive: true, capture: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [])
  return (
    <aside
      ref={ref}
      style={{ maxHeight }}
      className="sticky top-4 overflow-y-auto overscroll-contain rounded-xl border bg-card shadow-sm"
    >
      {children}
    </aside>
  )
}

export function TransactionsPage() {
  // Read once, so the presets and the default range stay put while the page is open.
  const [today] = useState(() => toDateString(new Date()))
  const [status, setStatus] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  // A `#transactions?tab=review` link opens on Needs review across all time, so every unreviewed
  // transaction is listed.
  const [openedOnReview] = useState(() => tabFromHash(window.location.hash) === 'review')
  const [openedRange] = useState<DateRange>(() =>
    openedOnReview ? { from: null, to: null } : defaultRange(today),
  )
  const [tab, setTab] = useState<Tab>(openedOnReview ? 'review' : 'all')
  const [filters, setFilters] = useState<Filters>(() => noFilters(openedRange))
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [selection, setSelection] = useState<Set<number>>(new Set())
  const [panel, setPanel] = useState<Panel>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)
  const wide = useMediaQuery('(min-width: 1100px)')

  const { byId, tags, latest, pending, reloadTransactions, patchOne, unlinkOther, setReviewed, ensureCategory, removeFromView, deleteIds, splitOne } =
    useTransactionEditing({
      transactions,
      setTransactions,
      categories,
      setCategories,
      onRemoved: (ids) => {
        const gone = new Set(ids)
        setSelection((cur) => new Set([...cur].filter((id) => !gone.has(id))))
        setPanel((cur) => (cur?.kind === 'edit' && gone.has(cur.id) ? null : cur))
      },
      countHidden: (items) => items.length - filterTransactions(items, filters, tab).length,
    })

  useEffect(() => {
    // The tab was read at mount; drop it from the address so it is not applied again.
    if (tabFromHash(window.location.hash) !== null && openIdFromHash(window.location.hash) === null) {
      window.history.replaceState(null, '', '#transactions')
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([fetchTransactions(controller.signal), fetchCategories(controller.signal)])
      .then(([loaded, cats]) => {
        setTransactions(loaded)
        setCategories(cats)
        setStatus('ready')
        // Opened by a link such as `#transactions?open=12`; an unknown id opens nothing.
        const id = openIdFromHash(window.location.hash)
        if (id !== null) {
          if (loaded.some((t) => t.id === id)) setPanel({ kind: 'edit', id })
          window.history.replaceState(null, '', '#transactions')
        }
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

  /** Refresh from the mailbox, then swap in the latest data without the loading skeleton. */
  const sync = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      let result
      try {
        result = await syncTransactions()
      } catch (error) {
        console.error(error)
        if (error instanceof ApiError && error.status === 409) notify('A sync is already in progress.')
        else toast.error('Could not sync transactions.')
        return
      }
      try {
        const [loaded, cats] = await Promise.all([fetchTransactions(), fetchCategories()])
        setTransactions(loaded)
        setCategories(cats)
        notify(syncMessage(result), undefined, true)
      } catch (error) {
        console.error(error)
        toast.error('Synced, but the list could not be refreshed.')
      }
    } finally {
      setSyncing(false)
    }
  }

  // ------------------------------------------------------------ derived view

  const counts = useMemo(() => tabCounts(transactions, filters), [transactions, filters])
  const sorted = useMemo(
    () => sortTransactions(filterTransactions(transactions, filters, tab), sort),
    [transactions, filters, tab, sort],
  )
  const paging = paginate(sorted.length, page, pageSize)
  const rows = useMemo(() => sorted.slice(paging.start, paging.end), [sorted, paging.start, paging.end])
  const grouped = sort.key === 'date'
  const groups = useMemo(() => (grouped ? groupByDay(rows) : []), [grouped, rows])
  const accounts = useMemo(() => accountNames(transactions), [transactions])
  const accountOptions = useMemo(() => accountChoices(transactions), [transactions])

  const selectedIds = useMemo(() => [...selection].filter((id) => byId.has(id)), [selection, byId])
  const onPageSelected = rows.filter((t) => selection.has(t.id)).length
  const pageSelected = onPageSelected === 0 ? 'none' : onPageSelected === rows.length ? 'all' : 'some'
  const filtersActive =
    filters.search.trim() !== '' ||
    filters.category !== null ||
    filters.account !== null ||
    filters.tag !== null ||
    filters.type !== null ||
    (!sameRange(filters.range, defaultRange(today)) && !sameRange(filters.range, openedRange))

  // A `#transactions?open=<id>` link opens that transaction while the page is shown.
  useEffect(() => {
    const onHash = () => {
      const id = openIdFromHash(window.location.hash)
      if (id !== null && latest.current.byId.has(id)) {
        setPanel({ kind: 'edit', id })
        window.history.replaceState(null, '', '#transactions')
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [latest])

  // ------------------------------------------------------------ view changes

  const changeFilters = (next: Filters) => {
    setFilters(next)
    setPage(1)
  }
  const changeTab = (next: Tab) => {
    setTab(next)
    setPage(1)
    setSelection(new Set())
  }
  const changeSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: FIRST_SORT[key] }))
    setPage(1)
  }
  const clearFilters = () => changeFilters(noFilters(defaultRange(today)))

  // ------------------------------------------------------------ panel

  const openRow = (id: number) => setPanel({ kind: 'edit', id })
  const closePanel = useCallback(() => {
    setPanel((current) => {
      if (current?.kind === 'edit') {
        const id = current.id
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(),
        )
      }
      return null
    })
  }, [])

  // ------------------------------------------------------------ saving

  /** Mark reviewed; if the panel is editing this transaction, close it. */
  const markReviewed = async (t: Transaction) => {
    const ok = await setReviewed(t, true)
    if (ok && panel?.kind === 'edit' && panel.id === t.id) closePanel()
  }

  const createOne = async (input: NewTransaction): Promise<boolean> => {
    let item: Transaction
    try {
      item = await createTransaction(input)
    } catch (error) {
      console.error(error)
      toast.error('Could not add the transaction.')
      return false
    }
    setTransactions((cur) => [item, ...cur])
    setPanel({ kind: 'edit', id: item.id })
    const hidden = filterTransactions([item], filters, tab).length === 0
    notify(`Added ${item.merchant}${hidden ? '. It is hidden by the current filters' : ''}`, async () => {
      await deleteTransactions([item.id])
      removeFromView([item.id])
    })
    return true
  }

  // ------------------------------------------------------------ bulk actions

  const bulk = async (patchFor: (t: Transaction) => TransactionPatch, done: (n: number) => string) => {
    setBulkBusy(true)
    const planned = new Map<number, { before: Transaction; patch: TransactionPatch }>()
    const saved = new Map<number, Transaction>()
    const { ok, failed } = await runBulk(selectedIds, async (id) => {
      const before = latest.current.byId.get(id)
      if (!before) throw new Error('missing')
      const patch = patchFor(before)
      planned.set(id, { before, patch })
      saved.set(id, await updateTransaction(id, patch))
    })
    if (saved.size > 0) setTransactions((cur) => cur.map((t) => saved.get(t.id) ?? t))
    setSelection(new Set())
    setBulkBusy(false)
    if (ok.length === 0) {
      toast.error(`Could not save any of the ${failed.length} changes.`)
      return
    }
    const message = failed.length ? `${done(ok.length)}; ${failed.length} failed` : done(ok.length)
    notify(message, async () => {
      const restored = await Promise.all(
        ok.map((id) => {
          const { before, patch } = planned.get(id)!
          return updateTransaction(id, inversePatch(before, patch))
        }),
      )
      setTransactions((cur) => cur.map((t) => restored.find((r) => r.id === t.id) ?? t))
    })
  }

  // ------------------------------------------------------------ escape

  const escapeRef = useRef(() => {})
  useEffect(() => {
    escapeRef.current = () => {
      if (panel) closePanel()
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      escapeRef.current()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // ------------------------------------------------------------ render

  const open = panel?.kind === 'edit' ? byId.get(panel.id) : undefined
  const panelContent =
    panel?.kind === 'add' ? (
      <AddPanel
        key="add"
        today={today}
        accounts={accountOptions}
        categories={categories}
        tagSuggestions={tags}
        onNewCategory={ensureCategory}
        onCreate={createOne}
        onClose={closePanel}
      />
    ) : open ? (
      <EditPanel
        key={open.id}
        transaction={open}
        pending={pending.has(open.id)}
        categories={categories}
        tagSuggestions={tags}
        onNewCategory={ensureCategory}
        onPatch={(patch, message) => patchOne(open.id, patch, message)}
        onUnlinkOther={unlinkOther}
        onRuleCreated={() => void reloadTransactions()}
        onToggleReview={() => void (open.reviewed ? setReviewed(open, false) : markReviewed(open))}
        onDelete={() => void deleteIds([open.id])}
        onSplit={(parts) => splitOne(open, parts)}
        onClose={closePanel}
      />
    ) : null

  let body
  if (status === 'loading') {
    body = (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading transactions">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    )
  } else if (status === 'error') {
    body = (
      <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
        <p>Transactions could not be loaded.</p>
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </div>
    )
  } else if (sorted.length === 0) {
    body =
      tab === 'review' && !filtersActive ? (
        <div className="py-16 text-center">
          <p className="text-lg font-semibold">Inbox zero</p>
          <p className="text-muted-foreground">Every transaction has been reviewed.</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-lg font-semibold">No matching transactions</p>
          <Button variant="outline" onClick={clearFilters}>
            Clear search and filters
          </Button>
        </div>
      )
  } else {
    body = (
      <TransactionsTable
        groups={groups}
        rows={rows}
        grouped={grouped}
        categories={categories}
        sort={sort}
        selection={selection}
        pageSelected={pageSelected}
        activeId={panel?.kind === 'edit' ? panel.id : null}
        pending={pending}
        onSort={changeSort}
        onOpen={openRow}
        onToggleReview={(t) => void setReviewed(t, !t.reviewed)}
        onSelect={(id, on) =>
          setSelection((cur) => {
            const next = new Set(cur)
            if (on) next.add(id)
            else next.delete(id)
            return next
          })
        }
        onSelectPage={(on) =>
          setSelection((cur) => {
            const next = new Set(cur)
            for (const t of rows) {
              if (on) next.add(t.id)
              else next.delete(t.id)
            }
            return next
          })
        }
      />
    )
  }

  const docked = wide && panelContent !== null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Transactions</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => void sync()} disabled={syncing}>
            <RefreshCw aria-hidden className={syncing ? 'animate-spin' : undefined} />
            {syncing ? 'Syncing…' : 'Sync Transactions'}
          </Button>
          <Button onClick={() => setPanel({ kind: 'add' })}>
            <Plus aria-hidden />
            Add transaction
          </Button>
        </div>
      </div>
      <div className={docked ? 'grid grid-cols-[minmax(0,1fr)_400px] items-start gap-6' : undefined}>
        <div className="flex min-w-0 flex-col gap-4">
          <TransactionsToolbar
            filters={filters}
            today={today}
            categories={categories}
            accounts={accounts}
            tags={tags}
            searchRef={searchRef}
            onChange={changeFilters}
          />
          <Tabs value={tab} onValueChange={(v) => changeTab(v as Tab)}>
            <TabsList aria-label="Review status" className="h-9">
              {TABS.map(({ value, label }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="px-3 text-muted-foreground data-active:bg-white data-active:text-foreground"
                >
                  {label}
                  {status === 'ready' && <span className="tabular-nums text-muted-foreground">{counts[value]}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {selectedIds.length > 0 && (
            <BulkBar
              count={selectedIds.length}
              categories={categories}
              busy={bulkBusy}
              onReview={() => void bulk(() => ({ reviewed: true }), (n) => `Marked ${n} as reviewed`)}
              onCategory={(name) => void bulk(() => ({ category: name }), (n) => `Set category ${name} on ${n}`)}
              onTag={(tag) =>
                void bulk(
                  (t) => ({ tags: t.tags.some((x) => x.toLowerCase() === tag.toLowerCase()) ? t.tags : [...t.tags, tag] }),
                  (n) => `Added tag #${tag} to ${n}`,
                )
              }
              onDelete={() => void deleteIds(selectedIds)}
              onCancel={() => setSelection(new Set())}
            />
          )}
          <Card className="p-0">{body}</Card>
          {status === 'ready' && sorted.length > 0 && (
            <TransactionsPagination paging={paging} pageSize={pageSize} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1) }} />
          )}
        </div>
        {docked && (
          <DockedPanel>{panelContent}</DockedPanel>
        )}
      </div>
      {!wide && panelContent && (
        <Sheet open onOpenChange={(next) => !next && closePanel()}>
          <SheetContent showCloseButton={false} className="w-full overflow-y-auto overscroll-contain sm:max-w-md">
            <SheetTitle className="sr-only">{panel?.kind === 'add' ? 'Add transaction' : 'Transaction details'}</SheetTitle>
            {panelContent}
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
