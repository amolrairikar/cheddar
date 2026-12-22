import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceDot, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartFrame, ChartTable, DashCard, Figure, TipBox } from '@/components/dashboard/chart'
import { CHART_MARGIN, activeRow, cursorProps, gridProps, xAxisProps, yAxisProps } from '@/components/dashboard/chartProps'
import {
  compareAt,
  compareRows,
  longMonth,
  niceAxis,
  shortMonth,
  type CompareRow,
  type MonthWindow,
} from '@/lib/dashboard'
import { formatDollars } from '@/lib/format'

const money = (v: number | null) => (v === null ? '—' : formatDollars(v))

export function CompareTip({
  active,
  payload,
  cur,
  prev,
}: {
  active?: boolean
  payload?: readonly { payload?: CompareRow }[]
  cur: string
  prev: string
}) {
  const row = activeRow(active, payload)
  if (!row) return null
  return (
    <TipBox
      lines={[
        { text: `${cur} ${row.day}: ${money(row.cur)}`, bold: true },
        { text: `${prev} ${row.day}: ${money(row.prev)}`, bold: true, muted: true },
      ]}
    />
  )
}

/** Cumulative spend by day of month: this month through today and all of last month. */
export function MonthComparisonCard({
  window: w,
  cur,
  prev,
}: {
  window: MonthWindow
  cur: number[]
  prev: number[]
}) {
  const [hovering, setHovering] = useState(false)
  const cmp = compareAt(prev, w.day, w.prevDays)
  const rows = useMemo(() => compareRows(cur, prev, w.day, w.days, w.prevDays), [cur, prev, w])
  const axis = niceAxis(Math.min(...cur, ...prev), Math.max(...cur, ...prev))
  const cm = shortMonth(w.month)
  const pm = shortMonth(w.prevMonth)

  return (
    <DashCard title="This month vs. last month">
      <Figure value={formatDollars(cur[w.day])} caption={`spent vs. ${formatDollars(cmp.spend)} by ${pm} ${cmp.day}`} />
      <ChartFrame
        label={`Cumulative spending: ${longMonth(w.month)} ${formatDollars(cur[w.day])} through day ${w.day}, ${longMonth(w.prevMonth)} ${formatDollars(cmp.spend)} at the same point and ${formatDollars(prev[w.prevDays])} for the full month`}
      >
        <LineChart
          data={rows}
          margin={{ ...CHART_MARGIN, right: 28 }}
          onMouseMove={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
        >
          <CartesianGrid {...gridProps} />
          <XAxis
            {...xAxisProps}
            dataKey="day"
            type="number"
            domain={[1, w.days]}
            ticks={[1, 6, 11, 16, 21, 26, 31].filter((d) => d <= w.days)}
          />
          <YAxis {...yAxisProps(axis)} />
          <Tooltip content={<CompareTip cur={cm} prev={pm} />} cursor={cursorProps} isAnimationActive={false} />
          <Line
            dataKey="prev"
            stroke="var(--chart-muted)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 4.5, fill: 'var(--chart-muted)', stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="cur"
            stroke="var(--chart-5)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 5, fill: 'var(--chart-5)', stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <ReferenceDot
            x={w.prevDays}
            y={prev[w.prevDays]}
            r={0}
            fill="none"
            stroke="none"
            label={{
              value: `${pm} ${formatDollars(prev[w.prevDays])}`,
              position: 'top',
              offset: 8,
              fontSize: 12,
              fontWeight: 600,
              fill: 'var(--muted-foreground)',
            }}
          />
          {!hovering && <ReferenceDot x={w.day} y={cur[w.day]} r={5} fill="var(--chart-5)" stroke="#fff" strokeWidth={2} />}
        </LineChart>
      </ChartFrame>
      <ChartTable
        caption={`Cumulative spending by day of the month, ${longMonth(w.month)} and ${longMonth(w.prevMonth)}`}
        columns={['Day', longMonth(w.month), longMonth(w.prevMonth)]}
        rows={rows.map((r) => [String(r.day), money(r.cur), money(r.prev)])}
      />
    </DashCard>
  )
}
