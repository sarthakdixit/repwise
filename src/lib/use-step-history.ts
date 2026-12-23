import { useEffect, useState } from 'react';

import { readStepHistory } from './health';

/**
 * Daily steps for the last `days` days (oldest first), or null until they're read or when they can't be.
 * Read again when `todaySteps` changes, which is how it follows the app's periodic Health Connect refresh.
 */
export function useStepHistory(days: number, enabled: boolean, todaySteps: number | null | undefined): number[] | null {
  const [steps, setSteps] = useState<number[] | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    readStepHistory(days)
      .then((result) => {
        if (!cancelled) setSteps(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [days, enabled, todaySteps]);

  return enabled ? steps : null;
}
