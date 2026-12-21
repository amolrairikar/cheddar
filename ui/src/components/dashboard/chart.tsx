import { useId, type ReactNode } from 'react'
import { ResponsiveContainer } from 'recharts'
import { Card } from '@/components/ui/card'
import { CHART_HEIGHT, type TipLine } from '@/components/dashboard/chartProps'

/** A titled card; `action` sits at the top right. */
export function DashCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <Card role="region" aria-labelledby={id} className="min-w-0 gap-3.5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  )
}

/** The big figure and its caption. */
export function Figure({ value, caption }: { value: string; caption: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
      <span className="text-4xl font-bold tracking-tight">{value}</span>
      <span className="text-sm text-muted-foreground">{caption}</span>
    </div>
  )
}

/** Gives a chart its text summary for assistive technology and a responsive size. */
export function ChartFrame({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <div className="w-full touch-pan-y" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        {children}
      </ResponsiveContainer>
    </div>
  )
}

/** The dark tooltip shared by the charts. */
export function TipBox({ lines }: { lines: TipLine[] }) {
  return (
    <div role="tooltip" className="rounded-[10px] bg-foreground px-3 py-2 text-xs whitespace-nowrap text-white">
      {lines.map((line, i) => (
        <div key={i} className={`${line.bold ? 'font-bold' : ''} ${line.muted ? 'text-border' : ''} ${i === 0 ? 'text-[13px]' : ''}`}>
          {line.text}
        </div>
      ))}
    </div>
  )
}

/** The values behind a chart as a table for assistive technology. */
export function ChartTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: string[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
