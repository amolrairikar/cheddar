import { useMemo } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartFrame, ChartTable, TipBox } from '@/components/dashboard/chart'
import { CHART_MARGIN, activeRow, gridProps, xAxisProps, yAxisProps } from '@/components/dashboard/chartProps'
import { Button } from '@/components/ui/button'
import { UNCATEGORIZED_LABEL, niceAxis, shortMonth } from '@/lib/dashboard'
import { formatCents } from '@/lib/format'
import { categoryColor, categoryDetail, monthAndYear } from '@/lib/reports'
import { accountName, formatDay, formatSigned, isMoneyIn, type Category, type Direction, type Transaction } from '@/lib/transactions'
import { cn } from '@/lib/utils'

interface Row {
  month: string
  amount: number
}

function MonthTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Row }[] }) {
  const row = activeRow(active, payload)
  return row && <TipBox lines={[{ text: monthAndYear(row.month), bold: true }, { text: formatCents(row.amount) }]} />
}

/** One category's history: twelve months, all-time figures and its latest transactions. */
export function CategoryDrawer({
  category,
  direction,
  transactions,
  categories,
  today,
  onEdit,
  onClose,
}: {
  category: string | null
  direction: Direction
  transactions: Transaction[]
  categories: Category[]
  today: string
  onEdit: (id: number) => void
  onClose: () => void
}) {
  const detail = useMemo(
    () => categoryDetail(transactions, category, direction, today),
    [transactions, category, direction, today],
  )
  const name = category ?? UNCATEGORIZED_LABEL
  const color = categoryColor(category, categories)
  const rows: Row[] = detail.months.map((m) => ({ month: m.month, amount: m.cents / 100 }))
  const axis = niceAxis(Math.min(...rows.map((r) => r.amount)), Math.max(...rows.map((r) => r.amount)))
  const average = detail.averageMonth / 100
  const money = (cents: number) => formatCents(cents / 100)
  const metrics = [
    ['Transactions, all time', String(detail.count)],
    ['Largest transaction', money(detail.largest)],
    ['Average transaction', money(detail.averageTransaction)],
    [direction === 'income' ? 'Total received, all time' : 'Total spent, all time', money(detail.total)],
  ]

  return (
    <section aria-label={name} className="flex flex-col gap-5 p-4">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{name}</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Last 12 months</h3>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span aria-hidden className="w-4 border-t-2 border-dashed border-foreground" />
            Monthly average {formatCents(average)}
          </span>
        </div>
        <ChartFrame label={`${name} by month over the last 12 months, average ${formatCents(average)}`}>
          <BarChart data={rows} margin={CHART_MARGIN}>
            <CartesianGrid {...gridProps} />
            <XAxis {...xAxisProps} dataKey="month" tickFormatter={(m: string) => shortMonth(m)[0]} interval={0} />
            <YAxis {...yAxisProps(axis)} />
            <Tooltip content={<MonthTip />} cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} />
            <Bar dataKey="amount" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <ReferenceLine y={average} stroke="var(--foreground)" strokeWidth={2} strokeDasharray="6 4" />
          </BarChart>
        </ChartFrame>
        <ChartTable
          caption={`${name} by month`}
          columns={['Month', 'Amount']}
          rows={rows.map((r) => [monthAndYear(r.month), formatCents(r.amount)])}
        />
      </div>

      <table className="w-full overflow-hidden rounded-xl border text-sm">
        <tbody>
          {metrics.map(([label, value]) => (
            <tr key={label} className="border-b last:border-b-0">
              <th scope="row" className="px-3.5 py-2.5 text-left font-normal text-muted-foreground">
                {label}
              </th>
              <td className="px-3.5 py-2.5 text-right font-semibold">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Recent transactions</h3>
        {detail.recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions left in this category.</p>
        ) : (
          <ul aria-label="Recent transactions">
            {detail.recent.map((t) => (
              <li key={t.id} className="border-b">
                <button
                  type="button"
                  onClick={() => onEdit(t.id)}
                  className="flex min-h-13 w-full items-center gap-3 px-1 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{t.merchant}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {formatDay(t.transaction_date)} · {accountName(t)}
                    </span>
                  </span>
                  <span className={cn('text-sm font-medium', isMoneyIn(t) ? 'text-gain' : 'text-loss')}>
                    {formatSigned(t)}
                  </span>
                  <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
