import { useEffect, useState } from 'react'
import { todayIso } from '../../../format'

/**
 * Today's calendar date `YYYY-MM-DD` in THIS browser (the API never decides it), kept right if the
 * page is left open past midnight: a deadline that passed overnight turns red without a reload.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIso())

  useEffect(() => {
    const timer = setInterval(() => setToday((previous) => {
      const now = todayIso()
      return now === previous ? previous : now
    }), 60_000)
    return () => clearInterval(timer)
  }, [])

  return today
}
