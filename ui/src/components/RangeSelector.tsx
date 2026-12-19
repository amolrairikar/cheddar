import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { RANGES, type Range } from '@/lib/positions'

interface Props {
  value: Range
  onChange: (range: Range) => void
}

export function RangeSelector({ value, onChange }: Props) {
  return (
    <ToggleGroup
      aria-label="Time range"
      spacing={1}
      className="rounded-full bg-cheddar-wash p-1"
      value={[value]}
      onValueChange={(next) => {
        // Re-pressing the selected range reports an empty value; keep exactly one selected.
        const picked = next[0] as Range | undefined
        if (picked) onChange(picked)
      }}
    >
      {RANGES.map((r) => (
        <ToggleGroupItem
          key={r}
          value={r}
          className="h-11 rounded-full px-3 font-semibold text-muted-foreground hover:bg-cheddar-tint sm:px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary"
        >
          {r}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
