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
import { openIdFromHash } from '@/lib/route'
import {
  ApiError,
  DEFAULT_PAGE_SIZE,
  DEFAULT_SORT,
  accountChoices,
  accountNames,
  allTags,
  createCategory,
  createTransaction,
  defaultRange,
  deleteTransactions,
  fetchCategories,
  fetchTransactions,
  filterTransactions,
  groupByDay,
  changesRecurrence,
  inversePatch,
  noFilters,
  paginate,
  restoreTransactions,
  runBulk,
  sameRange,
  sortTransactions,
  splitTransaction,
  syncMessage,
  syncTransactions,
  tabCounts,
  toDateString,
  updateTransaction,
  type Category,
  type Filters,
  type NewTransaction,
  type Sort,
  type SortKey,
  type Tab,
  type Transaction,
  type SplitPartInput,
  type TransactionPatch,
  type CategoryGroup,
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

function notify(message: string, undo?: () => Promise<void>, closeButton = false) {
  toast.dismiss()
  toast(message, {
    duration: 8000,
    closeButton,
    action: undo
      ? {
          label: 'Undo',
          onClick: () => {
            undo().catch((error: unknown) => {
              console.error(error)
              toast.error('Could not undo that change.')
            })
          },
        }
      : undefined,
  })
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

  const [tab, setTab] = useState<Tab>('all')
  const [filters, setFilters] = useState<Filters>(() => noFilters(defaultRange(today)))
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [selection, setSelection] = useState<Set<number>>(new Set())
  const [panel, setPanel] = useState<Panel>(null)
  const [pending, setPending] = useState<Set<number>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)
  const wide = useMediaQuery('(min-width: 1100px)')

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
  const tags = useMemo(() => allTags(transactions), [transactions])
  const byId = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions])

  const selectedIds = useMemo(() => [...selection].filter((id) => byId.has(id)), [selection, byId])
  const onPageSelected = rows.filter((t) => selection.has(t.id)).length
  const pageSelected = onPageSelected === 0 ? 'none' : onPageSelected === rows.length ? 'all' : 'some'
  const filtersActive =
    filters.search.trim() !== '' ||
    filters.category !== null ||
    filters.account !== null ||
    filters.tag !== null ||
    filters.type !== null ||
    !sameRange(filters.range, defaultRange(today))

  // Latest values for callbacks that outlive a render (undo, async saves).
  const latest = useRef({ byId, categories })
  useEffect(() => {
    latest.current = { byId, categories }
  })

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
  }, [])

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

  const replace = (item: Transaction) =>
    setTransactions((cur) => cur.map((t) => (t.id === item.id ? item : t)))

  /** Save a change from the server's response; false (and an error notice) when it fails. */
  const patchOne = async (
    id: number,
    patch: TransactionPatch,
    message: string | null = 'Saved changes',
  ): Promise<boolean> => {
    const before = latest.current.byId.get(id)
    if (!before) return false
    try {
      replace(await updateTransaction(id, patch))
    } catch (error) {
      console.error(error)
      toast.error('Could not save the change. Nothing was changed.')
      return false
    }
    if (changesRecurrence(patch, before)) void reloadTransactions()
    if (message !== null) {
      notify(message, async () => replace(await updateTransaction(id, inversePatch(before, patch))))
    }
    return true
  }

  /** Swap in the server's latest list, for changes that re-link other transactions. */
  const reloadTransactions = async () => {
    try {
      setTransactions(await fetchTransactions())
    } catch (error) {
      console.error(error)
    }
  }

  /** Unlink one other transaction from the open one's recurring transaction. */
  const unlinkOther = async (id: number): Promise<Transaction | null> => {
    try {
      const item = await updateTransaction(id, { recurring_transaction_id: null })
      replace(item)
      return item
    } catch (error) {
      console.error(error)
      toast.error('Could not unlink the transaction.')
      return null
    }
  }

  const markPending = (id: number, on: boolean) =>
    setPending((cur) => {
      const next = new Set(cur)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const setReviewed = async (t: Transaction, reviewed: boolean) => {
    markPending(t.id, true)
    const ok = await patchOne(t.id, { reviewed }, null)
    markPending(t.id, false)
    return ok
  }

  /** Mark reviewed; if the panel is editing this transaction, close it. */
  const markReviewed = async (t: Transaction) => {
    const ok = await setReviewed(t, true)
    if (ok && panel?.kind === 'edit' && panel.id === t.id) closePanel()
  }

  const ensureCategory = async (name: string, group: CategoryGroup): Promise<string | null> => {
    const find = (list: Category[]) => list.find((c) => c.name.toLowerCase() === name.toLowerCase())
    const existing = find(latest.current.categories)
    if (existing) return existing.name
    try {
      const created = await createCategory(name, group)
      setCategories((cur) => [...cur, created])
      return created.name
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const list = await fetchCategories()
          setCategories(list)
          const found = find(list)
          if (found) return found.name
        } catch (reloadError) {
          console.error(reloadError)
        }
      }
      console.error(error)
      toast.error('Could not create the category.')
      return null
    }
  }

  const removeFromView = (ids: number[]) => {
    const gone = new Set(ids)
    setTransactions((cur) => cur.filter((t) => !gone.has(t.id)))
    setSelection((cur) => new Set([...cur].filter((id) => !gone.has(id))))
    setPanel((cur) => (cur?.kind === 'edit' && gone.has(cur.id) ? null : cur))
  }

  const deleteIds = async (ids: number[]) => {
    const snapshot = ids.flatMap((id) => latest.current.byId.get(id) ?? [])
    try {
      const result = await deleteTransactions(ids)
      removeFromView(result.deleted)
      const gone = new Set(result.deleted)
      const failed = ids.length - result.deleted.length
      const noun = result.deleted.length === 1 ? 'transaction' : 'transactions'
      notify(`Deleted ${result.deleted.length} ${noun}${failed ? `; ${failed} could not be deleted` : ''}`, async () => {
        await restoreTransactions(result.deleted)
        setTransactions((cur) => [...cur, ...snapshot.filter((s) => gone.has(s.id) && !cur.some((c) => c.id === s.id))])
      })
    } catch (error) {
      console.error(error)
      toast.error('Could not delete. Nothing was changed.')
    }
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

  /** Every field a split can change on the first part, for building its undo. */
  const splitTouched: TransactionPatch = {
    merchant: null,
    amount: null,
    transaction_date: null,
    category: null,
    transaction_type: null,
    tags: [],
    notes: null,
  }

  /** Split a transaction: the first part replaces it in the table and the others are added. */
  const splitOne = async (before: Transaction, parts: SplitPartInput[]): Promise<boolean> => {
    let items: Transaction[]
    try {
      items = await splitTransaction(before.id, parts)
    } catch (error) {
      console.error(error)
      toast.error('Could not split the transaction. Nothing was changed.')
      return false
    }
    const [first, ...added] = items
    setTransactions((cur) => [...added, ...cur.map((t) => (t.id === first.id ? first : t))])
    const hidden = filterTransactions(items, filters, tab).length < items.length
    notify(`Split into ${items.length} transactions${hidden ? '. Some are hidden by the current filters' : ''}`, async () => {
      const ids = added.map((t) => t.id)
      await deleteTransactions(ids)
      removeFromView(ids)
      replace(await updateTransaction(before.id, inversePatch(before, splitTouched)))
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
