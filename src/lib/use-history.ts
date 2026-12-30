import { useEffect, useState } from 'react';

import { useAppData } from './app-data';
import { history, type ExerciseChip, type ExerciseTotals } from './history';
import type { ExerciseEntry } from './stats';

/**
 * Reads of the history store for the screens. Each one reads again when the workout list changes (a workout was
 * added, imported, cleared or archived), and shows nothing until the first answer arrives.
 * Results are keyed by what they were asked for, so a stale answer never shows under another exercise.
 */

type Keyed<T> = { key: string; value: T };

/** The most-done exercises, for the chips on Home. */
export function useExerciseChips(limit: number): ExerciseChip[] | undefined {
  const { sessions } = useAppData();
  const [chips, setChips] = useState<ExerciseChip[]>();
  useEffect(() => {
    let cancelled = false;
    history
      .exerciseSummaries(limit)
      .then((result) => {
        if (!cancelled) setChips(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessions, limit]);
  return chips;
}

/** The latest `limit` times an exercise was done (with sets), oldest first. */
export function useExerciseHistory(key: string | undefined, limit: number): ExerciseEntry[] | undefined {
  const { sessions } = useAppData();
  const [state, setState] = useState<Keyed<ExerciseEntry[]>>();
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    history
      .exerciseHistory(key, limit)
      .then((value) => {
        if (!cancelled) setState({ key, value });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessions, key, limit]);
  return state && state.key === key ? state.value : undefined;
}

/** All-time numbers for one exercise (null if it was never done), archived workouts included. */
export function useExerciseTotals(key: string | undefined): ExerciseTotals | null | undefined {
  const { sessions } = useAppData();
  const [state, setState] = useState<Keyed<ExerciseTotals | null>>();
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    history
      .exerciseTotals(key)
      .then((value) => {
        if (!cancelled) setState({ key, value });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessions, key]);
  return state && state.key === key ? state.value : undefined;
}

/** How a workout should be measured on a chart: by weight, by time held, or (bodyweight work) by reps. */
export type Metric = 'weight' | 'time' | 'reps';

export function metricOf(totals: Pick<ExerciseTotals, 'bestWeight' | 'bestSeconds'>): Metric {
  return totals.bestWeight > 0 ? 'weight' : totals.bestSeconds > 0 ? 'time' : 'reps';
}
