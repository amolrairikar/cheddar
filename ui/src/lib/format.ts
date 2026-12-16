const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const cents = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatDollars = (n: number) => dollars.format(n)
export const formatCents = (n: number) => cents.format(n)

/** Axis label: $950, $12k, $1.2M. */
export function formatCompact(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `$${+(n / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `$${+(n / 1_000).toFixed(1)}k`
  return `$${Math.round(n)}`
}

/** Signed change such as "+$1,000 (+10.0%)". */
export function formatChange(diff: number, pct: number): string {
  const sign = diff < 0 ? '−' : '+'
  return `${sign}${formatDollars(Math.abs(diff))} (${sign}${Math.abs(pct).toFixed(1)}%)`
}

export const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`

export function formatDate(t: number): string {
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatMonth(t: number): string {
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatShares(quantity: number): string {
  return quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })
}
