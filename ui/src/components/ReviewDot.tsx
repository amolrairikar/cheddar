import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Toggles a transaction between reviewed (solid green with a check) and needing review (yellow outline). */
export function ReviewDot({
  reviewed,
  merchant,
  pending,
  onToggle,
}: {
  reviewed: boolean
  merchant: string
  pending?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-label={reviewed ? `Mark ${merchant} as needing review` : `Mark ${merchant} as reviewed`}
      aria-busy={pending || undefined}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        'relative inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors outline-none after:absolute after:-inset-2 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
        reviewed ? 'bg-gain text-white' : 'border-2 border-cheddar-line bg-transparent hover:bg-cheddar-tint',
      )}
    >
      {reviewed && <Check aria-hidden className="size-3.5" strokeWidth={3} />}
    </button>
  )
}
