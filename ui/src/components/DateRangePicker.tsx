import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import {
  activePreset,
  applyRangeClick,
  datePresets,
  fromDateString,
  rangeLabel,
  toDateString,
  type DateRange,
} from '@/lib/transactions'

export function DateRangePicker({
  range,
  today,
  onChange,
}: {
  range: DateRange
  today: string
  onChange: (range: DateRange) => void
}) {
  const [open, setOpen] = useState(false)
  // The first day of a custom range, once picked and while the second is awaited.
  const [start, setStart] = useState<string | null>(null)
  const presets = datePresets(today)
  const active = activePreset(range, today)

  const selected =
    start !== null
      ? { from: fromDateString(start), to: fromDateString(start) }
      : range.from !== null && range.to !== null
        ? { from: fromDateString(range.from), to: fromDateString(range.to) }
        : undefined
  const anchor = start ?? range.to ?? today

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setStart(null)
      }}
    >
      <PopoverTrigger
        render={
          <Button variant="outline" className="h-9 gap-2 px-3" aria-label={`Date range: ${rangeLabel(range)}`} />
        }
      >
        <CalendarDays aria-hidden />
        <span>{rangeLabel(range)}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto flex-row gap-0 p-0">
        <ul className="flex w-40 flex-col gap-0.5 border-r p-2" aria-label="Date range presets">
          {presets.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={active === p.id}
                onClick={() => {
                  onChange({ from: p.from, to: p.to })
                  setOpen(false)
                }}
                className={cn(
                  'w-full rounded-md px-2.5 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                  active === p.id && 'bg-accent font-medium',
                )}
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
        <Calendar
          mode="range"
          selected={selected}
          defaultMonth={fromDateString(anchor)}
          onDayClick={(day) => {
            const result = applyRangeClick(start, toDateString(day))
            setStart(result.start)
            if (result.range) {
              onChange(result.range)
              setOpen(false)
            }
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
