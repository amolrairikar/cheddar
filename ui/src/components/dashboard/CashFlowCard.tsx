import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartFrame, ChartTable, DashCard, TipBox } from '@/components/dashboard/chart'
import { CHART_MARGIN, activeRow, gridProps, xAxisProps, yAxisProps } from '@/components/dashboard/chartProps'
import { longMonth, niceAxis, shortMonth, type CashFlowDay } from '@/lib/dashboard'
import { formatDollars } from '@/lib/format'

const signed = (v: number) => `${v < 0 ? '-' : '+'}${formatDollars(Math.abs(v))}`

/** A day's net expenses with their effect on cash: "-$90", or "+$50" when refunds exceed purchases. */
const spent = (v: number) => (v ? signed(-v) : formatDollars(0))

interface Row extends CashFlowDay {
  /** The floating bar: from the lower to the higher of the running totals. */
  range: [number, number]
  up: boolean
}

export function CashFlowTip({
  active,
  payload,
  month,
}: {
  active?: boolean
  payload?: readonly { payload?: Row }[]
  month: string
}) {
  const row = activeRow(active, payload)
  if (!row) return null
  return (
    <TipBox
      lines={[
        { text: `${month} ${row.day}`, bold: true },
        { text: `Income ${row.income ? '+' : ''}${formatDollars(row.income)}`, muted: true },
        { text: `Expenses ${spent(row.expenses)}`, muted: true },
        { text: `Cumulative ${signed(row.to)}`, bold: true },
      ]}
    />
  )
}

/** Daily net cash flow as a waterfall on a running total. */
export function CashFlowCard({ days, month }: { days: CashFlowDay[]; month: string }) {
  const rows = useMemo<Row[]>(
    () => days.map((d) => ({ ...d, range: [d.low, d.high], up: d.to >= d.from })),
    [days],
  )
  const levels = days.flatMap((d) => [d.low, d.high])
  const axis = niceAxis(Math.min(...levels, 0), Math.max(...levels, 0))
  const mon = shortMonth(month)
  const last = days[days.length - 1]
  const sum = (key: 'income' | 'expenses') => days.reduce((s, d) => s + d[key], 0)

  return (
    <DashCard title="Cash flow">
      <ChartFrame
        label={`Daily cash flow for ${longMonth(month)} 1 to ${last.day}: income ${formatDollars(sum('income'))}, expenses ${formatDollars(sum('expenses'))}, running total ${signed(last.to)}`}
      >
        <BarChart data={rows} margin={CHART_MARGIN} barCategoryGap="25%">
          <CartesianGrid {...gridProps} />
          <XAxis
            {...xAxisProps}
            dataKey="day"
            interval={4}
            tickFormatter={(d: number) => `${mon} ${d}`}
          />
          <YAxis {...yAxisProps(axis)} />
          <Tooltip
            content={<CashFlowTip month={mon} />}
            cursor={{ fill: 'var(--foreground)', fillOpacity: 0.06 }}
            isAnimationActive={false}
          />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" />
          {rows.slice(0, -1).map((d, i) => (
            <ReferenceLine
              key={d.day}
              className="connector"
              segment={[
                { x: d.day, y: d.to },
                { x: rows[i + 1].day, y: d.to },
              ]}
              stroke="var(--chart-muted)"
              strokeWidth={1}
            />
          ))}
          <Bar dataKey="range" radius={2} minPointSize={2} isAnimationActive={false}>
            {rows.map((d) => (
              <Cell key={d.day} fill={d.up ? 'var(--gain)' : 'var(--loss)'} />
            ))}
          </Bar>
        </BarChart>
      </ChartFrame>
      <ChartTable
        caption={`Daily cash flow in ${longMonth(month)}`}
        columns={['Day', 'Income', 'Expenses', 'Direction', 'Cumulative']}
        rows={rows.map((d) => [
          `${mon} ${d.day}`,
          formatDollars(d.income),
          d.expenses < 0 ? spent(d.expenses) : formatDollars(d.expenses),
          d.up ? 'Up' : 'Down',
          signed(d.to),
        ])}
      />
    </DashCard>
  )
}
