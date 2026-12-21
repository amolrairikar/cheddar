import { useState } from 'react'
import { DashCard } from '@/components/dashboard/chart'
import { longMonth, type CategorySpend } from '@/lib/dashboard'
import { formatDollars, formatPercent } from '@/lib/format'
import type { Category } from '@/lib/transactions'

const NEUTRAL = 'var(--chart-muted)'

/** The categories with the most spend this month as horizontal bars. */
export function TopCategoriesCard({
  rows,
  month,
  categories,
}: {
  rows: CategorySpend[]
  month: string
  categories: Category[]
}) {
  const [hover, setHover] = useState<string | null>(null)
  const colorOf = (name: string) => categories.find((c) => c.name === name)?.color ?? NEUTRAL
  const largest = rows[0]?.amount ?? 1

  return (
    <DashCard title="Top spending categories">
      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No spending yet this month</p>
      ) : (
        <ul aria-label="Top spending categories this month" className="flex flex-1 flex-col justify-around gap-1.5">
          {rows.map((r) => {
            const width = (r.amount / largest) * 92
            const dim = hover !== null && hover !== r.name
            return (
              <li
                key={r.name}
                onMouseEnter={() => setHover(r.name)}
                onMouseLeave={() => setHover(null)}
                className="flex min-h-11 items-center gap-3 py-1"
              >
                <span className="w-28 shrink-0 truncate text-sm font-medium">{r.name}</span>
                <span className="relative flex h-6 min-w-0 flex-1 items-center border-l border-border">
                  <span
                    aria-hidden
                    data-testid="bar"
                    className="block h-5 rounded-r-[4px] transition-opacity"
                    style={{ width: `${width}%`, background: colorOf(r.name), opacity: dim ? 0.5 : 1 }}
                  />
                  {hover === r.name && (
                    <span
                      role="tooltip"
                      style={{ left: `${width}%` }}
                      className="pointer-events-none absolute bottom-full z-10 mb-0.5 -translate-x-1/2 rounded-[10px] bg-foreground px-3 py-2 text-[13px] whitespace-nowrap text-white"
                    >
                      <strong>
                        {r.name}: {formatDollars(r.amount)}
                      </strong>
                      <br />
                      <span className="text-border">
                        {formatPercent(r.share)} of {longMonth(month)} spend
                      </span>
                    </span>
                  )}
                </span>
                <span className="w-[4.5rem] shrink-0 text-right text-sm font-semibold tabular-nums">
                  {formatDollars(r.amount)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </DashCard>
  )
}
