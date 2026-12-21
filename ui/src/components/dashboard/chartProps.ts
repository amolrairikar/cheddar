import { formatCompact } from '@/lib/format'
import type { Axis, PaceStatus } from '@/lib/dashboard'

export const CHART_HEIGHT = 276
export const CHART_MARGIN = { top: 16, right: 8, bottom: 0, left: 0 }

/** Quiet axes that match the app's other charts. */
const QUIET = { axisLine: false, tickLine: false, tick: { fontSize: 11, fill: 'var(--muted-foreground)' } } as const

export const xAxisProps = QUIET

export function yAxisProps(axis: Axis) {
  return { ...QUIET, domain: [axis.min, axis.max] as [number, number], ticks: axis.ticks, tickFormatter: (v: number) => (v < 0 ? `-${formatCompact(-v)}` : formatCompact(v)), width: 56 }
}

export const gridProps = { vertical: false, stroke: 'var(--border)' } as const
export const cursorProps = { stroke: 'var(--foreground)', strokeOpacity: 0.3, strokeDasharray: '3 3' } as const

export interface TipLine {
  text: string
  bold?: boolean
  muted?: boolean
}

/** The row a recharts tooltip is showing, or null while it is inactive. */
export function activeRow<T>(active: boolean | undefined, payload: readonly { payload?: T }[] | undefined): T | null {
  return active && payload?.[0]?.payload ? payload[0].payload : null
}

export const STATUS_COLOR: Record<PaceStatus, string> = {
  ok: 'var(--gain)',
  warn: 'var(--status-pending-line)',
  over: 'var(--loss)',
}
