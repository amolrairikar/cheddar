import { ArrowDown, ArrowUp, ArrowUpDown, Repeat, Split, StickyNote } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { CategoryPill } from '@/components/CategoryPill'
import { ReviewDot } from '@/components/ReviewDot'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCents } from '@/lib/format'
import {
  accountName,
  direction,
  formatDay,
  formatSigned,
  merchantEdited,
  type Category,
  type DayGroup,
  type Sort,
  type SortKey,
  type Transaction,
} from '@/lib/transactions'
import { cn } from '@/lib/utils'

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string
  sortKey: SortKey
  sort: Sort
  onSort: (key: SortKey) => void
  className?: string
}) {
  const active = sort.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <TableHead
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={className}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-1 rounded-md py-1 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {label}
        <Icon aria-hidden className={cn('size-3.5', !active && 'opacity-50')} />
      </button>
    </TableHead>
  )
}

const COLS = 8

export function TransactionsTable({
  groups,
  rows,
  grouped,
  categories,
  sort,
  selection,
  pageSelected,
  activeId,
  pending,
  onSort,
  onOpen,
  onToggleReview,
  onSelect,
  onSelectPage,
}: {
  groups: DayGroup[]
  rows: Transaction[]
  grouped: boolean
  categories: Category[]
  sort: Sort
  selection: Set<number>
  /** 'all', 'some' or 'none' of the rows on this page are selected. */
  pageSelected: 'all' | 'some' | 'none'
  activeId: number | null
  pending: Set<number>
  onSort: (key: SortKey) => void
  onOpen: (id: number) => void
  onToggleReview: (t: Transaction) => void
  onSelect: (id: number, selected: boolean) => void
  onSelectPage: (selected: boolean) => void
}) {
  const renderRow = (t: Transaction) => {
    const dir = direction(t)
    const active = t.id === activeId
    const selected = selection.has(t.id)
    return (
      <TableRow
        key={t.id}
        data-row-id={t.id}
        tabIndex={0}
        aria-current={active ? 'true' : undefined}
        data-state={selected ? 'selected' : undefined}
        onClick={() => onOpen(t.id)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            onOpen(t.id)
          }
        }}
        className={cn(
          'cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50',
          !t.reviewed && 'bg-cheddar-wash',
          active && 'bg-accent',
        )}
      >
        <TableCell className="w-10" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            aria-label={`Select ${t.merchant}`}
            className="border-muted-foreground/60"
            checked={selected}
            onCheckedChange={(checked) => onSelect(t.id, checked)}
          />
        </TableCell>
        <TableCell className="w-10">
          <ReviewDot
            reviewed={t.reviewed}
            merchant={t.merchant}
            pending={pending.has(t.id)}
            onToggle={() => onToggleReview(t)}
          />
        </TableCell>
        <TableCell className="max-w-[18rem] min-w-40">
          <div className="flex items-center gap-2">
            <span data-testid="merchant" className="truncate font-medium">{t.merchant}</span>
            {t.notes && <StickyNote aria-label="Has notes" role="img" className="size-3.5 shrink-0 text-muted-foreground" />}
            {t.split_group_id && <Split aria-label="Split transaction" role="img" className="size-3.5 shrink-0 text-muted-foreground" />}
            {t.recurring_transaction_id !== null && <Repeat aria-label="Recurring transaction" role="img" className="size-3.5 shrink-0 text-muted-foreground" />}
            {!t.reviewed && (
              <Badge variant="outline" className="shrink-0 border-cheddar-line/40 bg-cheddar-tint">
                Review
              </Badge>
            )}
          </div>
          {merchantEdited(t) && <div className="truncate text-xs text-muted-foreground">{t.original_merchant}</div>}
        </TableCell>
        <TableCell>
          <CategoryPill name={t.category} categories={categories} />
        </TableCell>
        <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
          {formatDay(t.transaction_date, false)}
        </TableCell>
        <TableCell className="hidden text-muted-foreground lg:table-cell">{accountName(t)}</TableCell>
        <TableCell className="hidden xl:table-cell">
          <div className="flex items-center gap-1">
            {t.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                #{tag}
              </span>
            ))}
            {t.tags.length > 2 && <span className="text-xs text-muted-foreground">+{t.tags.length - 2}</span>}
          </div>
        </TableCell>
        <TableCell className={cn('text-right font-medium tabular-nums', dir === 'income' ? 'text-gain' : 'text-loss')}>
          {formatSigned(t)}
        </TableCell>
      </TableRow>
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">
            <Checkbox
              aria-label="Select all on this page"
              className="border-muted-foreground/60"
              checked={pageSelected === 'all'}
              indeterminate={pageSelected === 'some'}
              onCheckedChange={(checked) => onSelectPage(checked)}
            />
          </TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Review status</span>
          </TableHead>
          <SortHeader label="Merchant" sortKey="merchant" sort={sort} onSort={onSort} />
          <TableHead>Category</TableHead>
          <SortHeader label="Date" sortKey="date" sort={sort} onSort={onSort} className="hidden md:table-cell" />
          <TableHead className="hidden lg:table-cell">Account</TableHead>
          <TableHead className="hidden xl:table-cell">Tags</TableHead>
          <SortHeader label="Amount" sortKey="amount" sort={sort} onSort={onSort} className="text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {grouped
          ? groups.flatMap((g) => [
              <TableRow key={`day-${g.date}`} className="bg-muted/60 hover:bg-muted/60">
                <TableCell colSpan={COLS} className="py-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>{formatDay(g.date)}</span>
                    <span className="tabular-nums">
                      {g.net < 0 ? '−' : g.net > 0 ? '+' : ''}
                      {formatCents(Math.abs(g.net))}
                    </span>
                  </div>
                </TableCell>
              </TableRow>,
              ...g.items.map(renderRow),
            ])
          : rows.map(renderRow)}
      </TableBody>
    </Table>
  )
}
