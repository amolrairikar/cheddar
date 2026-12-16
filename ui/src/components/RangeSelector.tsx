import { RANGES, type Range } from '../lib/positions'

interface Props {
  value: Range
  onChange: (range: Range) => void
}

export function RangeSelector({ value, onChange }: Props) {
  return (
    <div className="ranges" role="group" aria-label="Time range">
      {RANGES.map((r) => (
        <button key={r} type="button" aria-pressed={r === value} onClick={() => onChange(r)}>
          {r}
        </button>
      ))}
    </div>
  )
}
