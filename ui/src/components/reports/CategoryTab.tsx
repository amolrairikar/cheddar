import { useMemo, type KeyboardEvent } from 'react'
import { ResponsiveContainer, Treemap } from 'recharts'
import { ChartTable } from '@/components/dashboard/chart'
import { RangeSelect } from '@/components/reports/RangeSelect'
import { useTip } from '@/components/reports/useTip'
import { formatCents, formatDollars } from '@/lib/format'
import {
  PERIODS,
  categoryTotals,
  formatShare,
  inkOn,
  tileLabels,
  type CategoryTotal,
  type Period,
} from '@/lib/reports'
import type { Category, Direction, Transaction } from '@/lib/transactions'

const WORDS: Record<Direction, { title: string; empty: string }> = {
  income: { title: 'Income by category', empty: 'No income in this period.' },
  expense: { title: 'Spending by category', empty: 'No spending in this period.' },
}

/** The box the chart library gives each tile. */
interface Box {
  x: number
  y: number
  width: number
  height: number
  depth: number
  index: number
}

/** The Income or Spending tab: a treemap of one direction's categories over a period. */
export function CategoryTab({
  direction,
  transactions,
  categories,
  today,
  period,
  onPeriod,
  onOpen,
}: {
  direction: Direction
  transactions: Transaction[]
  categories: Category[]
  today: string
  period: Period
  onPeriod: (period: Period) => void
  onOpen: (category: string | null) => void
}) {
  const rows = useMemo(
    () => categoryTotals(transactions, categories, direction, period, today),
    [transactions, categories, direction, period, today],
  )
  const data = useMemo(() => rows.map((r) => ({ name: r.name, cents: r.cents })), [rows])
  const { bind, tip } = useTip()
  const words = WORDS[direction]

  const tile = (row: CategoryTotal, { x, y, width, height }: Box) => {
    const amount = formatDollars(row.cents / 100)
    const { showName, showAmount } = tileLabels(width, height, row.name, amount)
    const ink = inkOn(row.color)
    const open = () => onOpen(row.category)
    return (
      <g
        role="button"
        tabIndex={0}
        aria-label={`${row.name}, ${formatCents(row.cents / 100)}, ${formatShare(row.share)}`}
        className="cursor-pointer outline-none hover:brightness-110 focus-visible:brightness-110 [&:focus-visible>rect]:stroke-foreground [&:focus-visible>rect]:stroke-[3px]"
        onClick={open}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          open()
        }}
        {...bind([
          { text: row.name, bold: true },
          { text: `${formatCents(row.cents / 100)} (${formatShare(row.share)})` },
        ])}
      >
        <rect x={x} y={y} width={width} height={height} rx={6} fill={row.color} stroke="#fff" strokeWidth={2} />
        {showName && (
          <text x={x + 9} y={y + 19} fontSize={13} fontWeight={600} fill={ink} stroke="none">
            {row.name}
          </text>
        )}
        {showAmount && (
          <text x={x + 9} y={y + 37} fontSize={12} fill={ink} stroke="none">
            {amount}
          </text>
        )}
      </g>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <RangeSelect label="Period" items={PERIODS} value={period} onChange={onPeriod} />
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border bg-card px-6 py-16 text-center text-sm">{words.empty}</p>
      ) : (
        <section aria-label={words.title} className="rounded-2xl border bg-card p-5">
          <div className="aspect-[2/1] max-h-[760px] min-h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={data}
                dataKey="cents"
                isAnimationActive={false}
                content={(node: unknown) => {
                  const box = node as Box
                  // The root node covers the whole chart and has nothing to draw.
                  const row = box.depth === 1 ? rows[box.index] : undefined
                  return row ? tile(row, box) : <g />
                }}
              />
            </ResponsiveContainer>
          </div>
          <ChartTable
            caption={words.title}
            columns={['Category', 'Amount', 'Share']}
            rows={rows.map((r) => [r.name, formatCents(r.cents / 100), formatShare(r.share)])}
          />
        </section>
      )}
      {tip}
    </div>
  )
}
