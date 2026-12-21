import { useState } from 'react'

/** Shared logic of the transaction panels' inputs. */

export const validDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** A text input with a local draft that follows the stored value and saves on blur or Enter. */
export function useDraft(stored: string) {
  const [text, setText] = useState(stored)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(stored)
  if (seen !== stored) {
    setSeen(stored)
    setText(stored)
    setError(null)
  }
  return { text, setText, error, setError }
}

