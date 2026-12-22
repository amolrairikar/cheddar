import { useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartFrame, ChartTable, DashCard, Figure, TipBox } from '@/components/dashboard/chart'
import { CHART_MARGIN, activeRow, cursorProps, gridProps, xAxisProps, yAxisProps, STATUS_COLOR } from '@/components/dashboard/chartProps'
import {
  longMonth,
  niceAxis,
  paceDelta,
  pacePoints,
  paceStatus,
  segments,
  shortMonth,
  type MonthWindow,
  type PaceStatus,
} from '@/lib/dashboard'
import { formatDollars } from '@/lib/format'

const STATUS_WORDS: Record<PaceStatus, string> = { ok: 'under pace', warn: 'near pace', over: 'over pace' }

/** One day of the chart; `s<day>` fields hold the segment ending on that day. */
export interface SpendRow {
  day: number
  spend: number | null
  pace: number
  status: PaceStatus | null
  [segment: `s${number}`]: number | null | undefined
}

export function SpendTip({
  active,
  payload,
  month,
  hasIncome,
}: {
  active?: boolean
  payload?: readonly { payload?: SpendRow }[]
  month: string
  hasIncome: boolean
}) {
  const row = activeRow(active, payload)
  if (!row) return null
  return (
    <TipBox
      lines={[
        { text: `${month} ${row.day}`, bold: true },
        ...(row.spend === null ? [] : [{ text: `Spent ${formatDollars(row.spend)}`, muted: true }]),
        ...(hasIncome ? [{ text: `Pace ${formatDollars(row.pace)}`, muted: true }] : []),
        ...(hasIncome && row.spend !== null ? [{ text: paceDelta(row.spend, row.pace, formatDollars), bold: true }] : []),
      ]}
    />
  )
}

/** Cumulative spend this month against a straight-line pace of the month's expected income. */
export function MonthlySpendingCard({
  window: w,
  spend,
  expectedIn,
}: {
  window: MonthWindow
  /** Cumulative spend, index = day of month, through today. */
  spend: number[]
  expectedIn: number
}) {
  const [hovering, setHovering] = useState(false)
  const hasIncome = expectedIn > 0
  const pace = useMemo(() => pacePoints(expectedIn, w.days), [expectedIn, w.days])
  const month = shortMonth(w.month)
  const axis = niceAxis(Math.min(...spend), Math.max(expectedIn, ...spend))
  const segs = useMemo(() => (hasIncome ? segments(spend, pace, w.day) : []), [hasIncome, spend, pace, w.day])

  const rows = useMemo(() => {
    const out: SpendRow[] = Array.from({ length: w.days }, (_, i) => {
      const day = i + 1
      return {
        day,
        spend: day <= w.day ? spend[day] : null,
        pace: pace[day],
        status: day <= w.day && hasIncome ? paceStatus(spend[day], pace[day]) : null,
      }
    })
    for (const s of segs) {
      out[s.from.day - 1][`s${s.to.day}`] = s.from.spend
      out[s.to.day - 1][`s${s.to.day}`] = s.to.spend
    }
    return out
  }, [w.days, w.day, spend, pace, segs, hasIncome])

  const todayStatus = paceStatus(spend[w.day], pace[w.day])
  const name = (d: number) => `${month} ${d}`
  const summary = hasIncome
    ? `Cumulative spending of ${formatDollars(spend[w.day])} through ${name(w.day)} against ${formatDollars(expectedIn)} of expected income: ${STATUS_WORDS[todayStatus]}`
    : `Cumulative spending of ${formatDollars(spend[w.day])} through ${name(w.day)}. No income is expected this month.`
  const dotColor = hasIncome ? STATUS_COLOR[todayStatus] : 'var(--chart-5)'

  return (
    <DashCard title="Monthly spending">
      <Figure
        value={formatDollars(spend[w.day])}
        caption={hasIncome ? `spent of ${formatDollars(expectedIn)} expected this month` : 'spent, no income expected this month'}
      />
      <ChartFrame label={summary}>
        <ComposedChart
          data={rows}
          margin={CHART_MARGIN}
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
            tickFormatter={name}
          />
          <YAxis {...yAxisProps(axis)} />
          <Tooltip
            content={<SpendTip month={month} hasIncome={hasIncome} />}
            cursor={cursorProps}
            isAnimationActive={false}
          />
          {hasIncome && (
            <>
              <ReferenceLine
                y={expectedIn}
                stroke="var(--muted-foreground)"
                strokeDasharray="1 4"
                strokeLinecap="round"
                label={{
                  value: `Expected income ${formatDollars(expectedIn)}`,
                  position: 'insideTopLeft',
                  fontSize: 11,
                  fill: 'var(--muted-foreground)',
                }}
              />
              <Line
                dataKey="pace"
                stroke="var(--muted-foreground)"
                strokeWidth={2}
                strokeDasharray="6 5"
                dot={false}
                activeDot={{ r: 4, fill: '#fff', stroke: 'var(--muted-foreground)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </>
          )}
          {segs.map((s) => (
            <Line
              key={s.to.day}
              className={`status-${s.status}`}
              dataKey={`s${s.to.day}`}
              stroke={STATUS_COLOR[s.status]}
              strokeWidth={2.5}
              strokeLinecap="round"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          ))}
          <Line
            dataKey="spend"
            stroke={hasIncome ? 'none' : 'var(--chart-5)'}
            strokeWidth={2.5}
            strokeLinejoin="round"
            dot={false}
            activeDot={(p: { cx?: number; cy?: number; payload?: SpendRow }) => (
              <circle
                cx={p.cx}
                cy={p.cy}
                r={5}
                fill={p.payload?.status ? STATUS_COLOR[p.payload.status] : 'var(--chart-5)'}
                stroke="#fff"
                strokeWidth={2}
              />
            )}
            isAnimationActive={false}
          />
          {!hovering && <ReferenceDot x={w.day} y={spend[w.day]} r={5} fill={dotColor} stroke="#fff" strokeWidth={2} />}
        </ComposedChart>
      </ChartFrame>
      <ChartTable
        caption={`Cumulative spending in ${longMonth(w.month)}, with the pace of expected income`}
        columns={['Day', 'Spent', 'Pace', 'Against pace']}
        rows={rows.map((r) => [
          name(r.day),
          r.spend === null ? 'not yet' : formatDollars(r.spend),
          hasIncome ? formatDollars(r.pace) : 'none',
          r.spend !== null && hasIncome ? paceDelta(r.spend, r.pace, formatDollars) : '',
        ])}
      />
    </DashCard>
  )
}
