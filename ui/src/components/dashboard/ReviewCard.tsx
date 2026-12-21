import { ArrowRight } from 'lucide-react'
import { DashCard } from '@/components/dashboard/chart'
import { UNCATEGORIZED_LABEL } from '@/lib/dashboard'
import { accountName, direction, formatDay, formatSigned, type Transaction } from '@/lib/transactions'
import { cn } from '@/lib/utils'

/** The most recent unreviewed transactions; activating one opens it for editing. */
export function ReviewCard({
  rows,
  count,
  onOpen,
}: {
  rows: Transaction[]
  /** All unreviewed transactions, not just the rows shown. */
  count: number
  onOpen: (id: number) => void
}) {
  return (
    <DashCard
      title="Transactions to review"
      action={
        <a
          href="#transactions?tab=review"
          className="-mt-2 -mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold underline decoration-cheddar decoration-2 underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          View all
          <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
        </a>
      }
    >
      <p className="-mt-2.5 text-sm text-muted-foreground">{count} not yet reviewed</p>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">Every transaction has been reviewed.</p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((t) => (
            <li key={t.id} className="border-t">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpen(t.id)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span aria-hidden className="size-3.5 shrink-0 rounded-full border-2 border-cheddar-line bg-white" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{t.merchant}</span>
                    <span className="shrink-0 rounded-full bg-status-pending-bg px-2 text-[11px] font-semibold text-status-pending">
                      Review
                    </span>
                  </span>
                  <span className="truncate text-[13px] text-muted-foreground">
                    {formatDay(t.transaction_date, false)} · {accountName(t)} · {t.category ?? UNCATEGORIZED_LABEL}
                  </span>
                </span>
                <span className={cn('shrink-0 font-semibold tabular-nums', direction(t) === 'income' && 'text-gain')}>
                  {formatSigned(t)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DashCard>
  )
}
