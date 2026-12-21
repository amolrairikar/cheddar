import { AlertTriangle, Check, Clock, X, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatCents } from '@/lib/format'
import {
  STATUS_LABEL,
  badgeText,
  calendarWeeks,
  formatShortDate,
  monthLabel,
  occurrenceKey,
  ruleSummary,
  signedAmount,
  type Occurrence,
  type Status,
} from '@/lib/recurring'
import { cn } from '@/lib/utils'

const ICON: Record<Status, LucideIcon> = { on_time: Check, late: AlertTriangle, pending: Clock }

const TONE: Record<Status, string> = {
  on_time: 'border-status-on-time-line bg-status-on-time-bg text-status-on-time',
  late: 'border-status-late-line bg-status-late-bg text-status-late',
  pending: 'border-dashed border-status-pending-line bg-status-pending-bg text-status-pending',
}

const WEEKDAY_HEADS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** The status as an icon and words, so it never rests on color alone. */
export function StatusBadge({ occurrence, today }: { occurrence: Occurrence; today: string }) {
  const Icon = ICON[occurrence.status]
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium', TONE[occurrence.status])}
    >
      <Icon aria-hidden className="size-3" />
      {badgeText(occurrence, today)}
    </span>
  )
}

export function SummaryCards({ summary }: { summary: { on_time: number; late: number; pending: number; expected_out: string; expected_in: string } }) {
  const count = (label: string, value: number, status: Status) => {
    const Icon = ICON[status]
    return (
      <Card key={label} size="sm" className="px-4">
        <p className={cn('flex items-center gap-1.5 text-sm font-medium', `text-status-${status.replace('_', '-')}`)}>
          <Icon aria-hidden className="size-4" />
          {label}
        </p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
      </Card>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {count('On time', summary.on_time, 'on_time')}
      {count('Late', summary.late, 'late')}
      {count('Pending', summary.pending, 'pending')}
      <Card size="sm" className="px-4">
        <p className="text-sm font-medium text-muted-foreground">Expected this month</p>
        <p className="text-2xl font-semibold tabular-nums">{formatCents(Number(summary.expected_out))}</p>
        <p className="text-sm text-muted-foreground tabular-nums">{formatCents(Number(summary.expected_in))} in</p>
      </Card>
    </div>
  )
}

export function CalendarView({
  month,
  today,
  occurrences,
  selectedKey,
  onSelect,
}: {
  month: string
  today: string
  occurrences: Occurrence[]
  selectedKey: string | null
  onSelect: (key: string) => void
}) {
  const byDay = new Map<string, Occurrence[]>()
  for (const o of occurrences) byDay.set(o.expected_date, [...(byDay.get(o.expected_date) ?? []), o])
  return (
    <div className="overflow-x-auto">
      <div role="group" aria-label={`Calendar for ${monthLabel(month)}`} className="min-w-[44rem]">
        <div className="grid grid-cols-7 border-b text-xs font-medium text-muted-foreground">
          {WEEKDAY_HEADS.map((d) => (
            <div key={d} className="px-2 py-1.5">
              {d}
            </div>
          ))}
        </div>
        {calendarWeeks(month).map((week) => (
          <div key={week[0]} className="grid grid-cols-7">
            {week.map((day) => {
              const inMonth = day.startsWith(month)
              const isToday = day === today
              return (
                <div
                  key={day}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'flex min-h-24 flex-col gap-1 border-b border-r p-1.5',
                    !inMonth && 'bg-muted/40 text-muted-foreground',
                    isToday && 'bg-cheddar-wash',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center self-start rounded-full text-xs tabular-nums',
                      isToday && 'bg-cheddar font-semibold text-foreground',
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {(byDay.get(day) ?? []).map((o) => {
                    const Icon = ICON[o.status]
                    const key = occurrenceKey(o)
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={selectedKey === key}
                        aria-label={`${o.merchant}, ${longDate(o.expected_date)}, ${STATUS_LABEL[o.status].toLowerCase()}`}
                        onClick={() => onSelect(key)}
                        className={cn(
                          'flex w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                          TONE[o.status],
                          selectedKey === key && 'ring-2 ring-foreground',
                        )}
                      >
                        <Icon aria-hidden className="size-3 shrink-0" />
                        <span className="truncate">{o.merchant}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ListView({
  occurrences,
  today,
  selectedKey,
  onSelect,
}: {
  occurrences: Occurrence[]
  today: string
  selectedKey: string | null
  onSelect: (key: string) => void
}) {
  const sorted = [...occurrences].sort(
    (a, b) => a.expected_date.localeCompare(b.expected_date) || a.merchant.localeCompare(b.merchant),
  )
  if (sorted.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nothing expected this month.</p>
  return (
    <ul className="flex flex-col divide-y">
      {sorted.map((o) => {
        const key = occurrenceKey(o)
        return (
          <li key={key}>
            <button
              type="button"
              aria-pressed={selectedKey === key}
              onClick={() => onSelect(key)}
              className={cn(
                'flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50',
                selectedKey === key ? 'bg-accent' : 'hover:bg-muted/50',
              )}
            >
              <span className="w-14 shrink-0 text-muted-foreground">{formatShortDate(o.expected_date, false)}</span>
              <span className="flex-1 truncate font-medium">{o.merchant}</span>
              <span className={cn('tabular-nums', o.transaction_type === 'Income' ? 'text-gain' : 'text-loss')}>
                {signedAmount(o, formatCents)}
              </span>
              <StatusBadge occurrence={o} today={today} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function DetailCard({
  occurrence: o,
  today,
  onClose,
}: {
  occurrence: Occurrence | null
  today: string
  onClose: () => void
}) {
  if (!o) return null
  const posted = o.posted_date ? formatShortDate(o.posted_date) : o.status === 'late' ? 'Not found' : '—'
  const rows: [string, string][] = [
    ['Expected', formatShortDate(o.expected_date)],
    ['Posted', posted],
    ['Account', o.account],
  ]
  return (
    <Card className="gap-3 px-4" aria-label="Occurrence details" role="region">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{o.merchant}</h2>
          <p className="text-sm text-muted-foreground">{ruleSummary(o.recurrence, o.recurrence.anchor_date)}</p>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <span className={cn('font-semibold tabular-nums', o.transaction_type === 'Income' ? 'text-gain' : 'text-loss')}>
            {signedAmount(o, formatCents)}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
      </div>
      <div>
        <StatusBadge occurrence={o} today={today} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" render={<a href={`#transactions?open=${o.recurring_transaction_id}`} />}>
          Edit recurrence
        </Button>
        {o.matched_transaction_id !== null && (
          <Button variant="outline" size="sm" render={<a href={`#transactions?open=${o.matched_transaction_id}`} />}>
            View transaction
          </Button>
        )}
      </div>
    </Card>
  )
}
