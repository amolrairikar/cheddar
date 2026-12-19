import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCompact, formatDate, formatDollars, formatMonth } from '../lib/format'
import type { Point } from '../lib/positions'

const DAY = 86_400_000

const formatDay = (t: number) =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function TipContent({ active, payload }: { active?: boolean; payload?: readonly { payload?: Point }[] }) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="rounded-[10px] bg-foreground px-3 py-2 text-white">
      <div className="text-xs">{formatDate(point.t)}</div>
      <div className="text-base font-bold">{formatDollars(point.v)}</div>
    </div>
  )
}

interface Props {
  points: Point[]
  label: string
}

export function GrowthChart({ points, label }: Props) {
  const [hovering, setHovering] = useState(false)
  if (points.length === 0) return null

  const last = points[points.length - 1]
  const spanDays = (last.t - points[0].t) / DAY

  return (
    <div className="chart w-full touch-pan-y" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart
          data={points}
          margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
          onMouseMove={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickCount={4}
            tickFormatter={spanDays <= 120 ? formatDay : formatMonth}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={['auto', 'auto']}
            tickCount={5}
            tickFormatter={formatCompact}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip
            content={<TipContent />}
            cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.35, strokeDasharray: '3 3' }}
            isAnimationActive={false}
          />
          <Area
            dataKey="v"
            stroke="var(--cheddar-line)"
            strokeWidth={2.5}
            fill="var(--cheddar)"
            fillOpacity={0.16}
            dot={false}
            activeDot={{ r: 6, fill: '#fff', stroke: 'var(--cheddar-line)', strokeWidth: 3 }}
            isAnimationActive={false}
          />
          {!hovering && (
            <ReferenceDot x={last.t} y={last.v} r={5} fill="var(--cheddar-line)" stroke="none" ifOverflow="extendDomain" />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
