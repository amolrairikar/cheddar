import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartFrame, ChartTable, TipBox } from '@/components/dashboard/chart'
import { CHART_MARGIN, activeRow, gridProps, xAxisProps, yAxisProps } from '@/components/dashboard/chartProps'
import { niceAxis, shortMonth } from '@/lib/dashboard'
import { formatCents } from '@/lib/format'
import { monthAndYear, type FlowMonth } from '@/lib/reports'

/** A month in dollars; expenses are negative so their bar hangs below zero. */
interface Row {
  month: string
  income: number
  expense: number
  net: number
}

const signed = (n: number) => `${n < 0 ? '−' : '+'}${formatCents(Math.abs(n))}`

function FlowTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Row }[] }) {
  const row = activeRow(active, payload)
  if (!row) return null
  return (
    <TipBox
      lines={[
        { text: monthAndYear(row.month), bold: true },
        { text: `Income ${signed(row.income)}`, muted: true },
        { text: `Expenses ${signed(row.expense)}`, muted: true },
        { text: `Net ${signed(row.net)}`, bold: true },
      ]}
    />
  )
}

const LEGEND = [
  { label: 'Income', swatch: 'size-3 rounded-[3px] bg-gain' },
  { label: 'Expenses', swatch: 'size-3 rounded-[3px] bg-loss' },
  { label: 'Net cash flow', swatch: 'h-0.5 w-4 bg-foreground' },
]

/** Income above zero, expenses below, and the net as a line. */
export function CashFlowChart({ months }: { months: FlowMonth[] }) {
  const rows: Row[] = months.map((m) => ({
    month: m.month,
    income: m.income / 100,
    expense: m.expense === 0 ? 0 : -m.expense / 100,
    net: m.net / 100,
  }))
  const axis = niceAxis(Math.min(...rows.map((r) => r.expense)), Math.max(...rows.map((r) => r.income + Math.max(r.expense, 0))), 5)

  return (
    <section aria-label="Cash flow by month" className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="text-base font-semibold">Cash flow by month</h2>
        <ul aria-label="Legend" className="flex flex-wrap gap-4 text-[13px]">
          {LEGEND.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span aria-hidden className={item.swatch} />
              {item.label}
            </li>
          ))}
        </ul>
      </div>
      <ChartFrame label={`Income, expenses and net cash flow for the last ${months.length} months`}>
        <ComposedChart data={rows} margin={CHART_MARGIN} stackOffset="sign">
          <CartesianGrid {...gridProps} />
          <XAxis {...xAxisProps} dataKey="month" tickFormatter={shortMonth} />
          <YAxis {...yAxisProps(axis)} />
          <Tooltip content={<FlowTip />} cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} />
          <ReferenceLine y={0} stroke="var(--chart-muted)" />
          <Bar dataKey="income" stackId="flow" fill="var(--gain)" maxBarSize={48} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="expense" stackId="flow" fill="var(--loss)" maxBarSize={48} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Line
            dataKey="net"
            stroke="var(--foreground)"
            strokeWidth={2}
            dot={{ r: 4, fill: 'var(--foreground)', stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartFrame>
      <ChartTable
        caption="Cash flow by month"
        columns={['Month', 'Income', 'Expenses', 'Net']}
        rows={rows.map((r) => [monthAndYear(r.month), signed(r.income), signed(r.expense), signed(r.net)])}
      />
    </section>
  )
}
