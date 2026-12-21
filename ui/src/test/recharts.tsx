import { cloneElement, type ReactElement } from 'react'

/** jsdom has no layout, so `ResponsiveContainer` renders nothing; give its chart a fixed size instead. */
export function withFixedSize<T extends Record<string, unknown>>(actual: T): T {
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
      cloneElement(children, { width: 560, height: 276 }),
  }
}
