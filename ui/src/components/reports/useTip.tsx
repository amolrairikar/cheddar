import { useState, type FocusEvent, type MouseEvent } from 'react'
import { TipBox } from '@/components/dashboard/chart'
import type { TipLine } from '@/components/dashboard/chartProps'

/**
 * A tooltip for chart shapes that follows the pointer, or sits on the shape that has focus.
 * Spread `bind(lines)` on the shape and render `tip` beside the chart.
 */
export function useTip() {
  const [at, setAt] = useState<{ x: number; y: number; lines: TipLine[] } | null>(null)
  const hide = () => setAt(null)
  const bind = (lines: TipLine[]) => ({
    onMouseMove: (e: MouseEvent) => setAt({ x: e.clientX, y: e.clientY, lines }),
    onMouseLeave: hide,
    onFocus: (e: FocusEvent) => {
      const box = e.currentTarget.getBoundingClientRect()
      setAt({ x: box.left + box.width / 2, y: box.top + box.height / 2, lines })
    },
    onBlur: hide,
  })
  const tip = at && (
    <div
      className="pointer-events-none fixed z-50"
      style={{ left: Math.max(8, Math.min(at.x + 14, window.innerWidth - 220)), top: at.y + 14 }}
    >
      <TipBox lines={at.lines} />
    </div>
  )
  return { bind, tip }
}
