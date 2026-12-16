import { useState, type PointerEvent } from 'react'
import { formatCompact, formatDate, formatDollars, formatMonth } from '../lib/format'
import type { Point } from '../lib/positions'

const W = 800
const H = 260
const X0 = 56
const X1 = 792
const Y0 = 12
const Y1 = 226
const TIP_W = 126
const TIP_H = 48

/** A round step that gives about four gridlines. */
function niceStep(span: number): number {
  const raw = span / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag
}

interface Props {
  points: Point[]
  label: string
}

export function GrowthChart({ points, label }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return null

  const values = points.map((p) => p.v)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = max === min ? Math.max(min * 0.1, 1) : niceStep(max - min)
  const lo = Math.floor(min / step) * step
  const hi = Math.max(Math.ceil(max / step) * step, lo + step)

  const px = (i: number) =>
    points.length === 1 ? (X0 + X1) / 2 : X0 + ((X1 - X0) * i) / (points.length - 1)
  const py = (v: number) => Y1 - ((Y1 - Y0) * (v - lo)) / (hi - lo)
  const coords = points.map((p, i) => [px(i), py(p.v)] as const)
  const line = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L${coords[coords.length - 1][0]} ${Y1} L${coords[0][0]} ${Y1} Z`

  const yTicks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) yTicks.push(v)

  const spanDays = (points[points.length - 1].t - points[0].t) / 86_400_000
  const xLabel = (t: number) =>
    spanDays <= 120
      ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
      : formatMonth(t)
  const xTicks =
    points.length < 4
      ? points.map((_, i) => i)
      : [0, 1, 2, 3].map((k) => Math.round(((points.length - 1) * k) / 3))

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    const i = Math.round(((x - X0) / (X1 - X0)) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }

  const active = hover !== null && hover < points.length ? hover : null
  const [hx, hy] = active !== null ? coords[active] : [0, 0]
  const flip = hx + 14 + TIP_W > X1
  const tipX = flip ? hx - 14 - TIP_W : hx + 14
  const tipY = Math.max(4, Math.min(hy - TIP_H / 2, Y1 - TIP_H - 4))
  const last = coords[coords.length - 1]

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
    >
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={X0} x2={X1} y1={py(v)} y2={py(v)} stroke="#F0E6CC" />
          <text x={X0 - 8} y={py(v) + 4} textAnchor="end">
            {formatCompact(v)}
          </text>
        </g>
      ))}
      {xTicks.map((i, k) => (
        <text
          key={i}
          x={px(i)}
          y={H - 6}
          textAnchor={k === 0 ? 'start' : k === xTicks.length - 1 ? 'end' : 'middle'}
        >
          {xLabel(points[i].t)}
        </text>
      ))}
      <path d={area} fill="#F4B400" fillOpacity="0.16" />
      <path d={line} fill="none" stroke="#C77700" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {active === null ? (
        <circle cx={last[0]} cy={last[1]} r="5" fill="#C77700" />
      ) : (
        <g>
          <line x1={hx} x2={hx} y1={Y0} y2={Y1} stroke="#2B2113" strokeOpacity="0.35" strokeDasharray="3 3" />
          <circle cx={hx} cy={hy} r="6" fill="#fff" stroke="#C77700" strokeWidth="3" />
          <rect x={tipX} y={tipY} width={TIP_W} height={TIP_H} rx="10" fill="#2B2113" />
          <text className="chart__tip-date" x={tipX + 12} y={tipY + 19}>
            {formatDate(points[active].t)}
          </text>
          <text className="chart__tip-value" x={tipX + 12} y={tipY + 38}>
            {formatDollars(points[active].v)}
          </text>
        </g>
      )}
    </svg>
  )
}
