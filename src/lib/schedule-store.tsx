import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';

import { dateKey } from './dates';
import { usePersistentState } from './persist';
import { useRoutines } from './routines-store';
import { uid, type Routine } from './types';

/**
 * A routine planned for the calendar. Either a single day (`date`),
 * or every given weekday starting from `from` (`weekday` uses JS numbering: 0 = Sunday).
 */
export type ScheduleEntry = {
  id: string;
  routineId: string;
  weekday?: number;
  date?: string;
  from: string;
};

export type ScheduleItem = { entry: ScheduleEntry; routine: Routine };

type ScheduleContextValue = {
  loaded: boolean;
  itemsForDate: (d: Date) => ScheduleItem[];
  /** The first day after `after` that has a routine planned, or null if there is none within a year. */
  nextScheduled: (after: Date) => { date: Date; items: ScheduleItem[] } | null;
  addEntry: (routineId: string, d: Date, repeatWeekly: boolean) => void;
  removeEntry: (id: string) => void;
  /** Every plan, for backups. */
  entries: ScheduleEntry[];
  /** Adds plans that aren't here yet (matched by id). Returns how many were added. */
  importEntries: (incoming: ScheduleEntry[]) => number;
};

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

function appliesTo(entry: ScheduleEntry, d: Date, key: string): boolean {
  if (entry.date !== undefined) return entry.date === key;
  return entry.weekday === d.getDay() && key >= entry.from;
}

export function ScheduleProvider({ children }: { children: ReactNode }) {
  const { routines, loaded: routinesLoaded, getRoutine } = useRoutines();
  const [entries, setEntries, loaded] = usePersistentState<ScheduleEntry[]>('gym_hop.schedule.v1', []);

  // Drop plans for routines that were deleted.
  useEffect(() => {
    if (!routinesLoaded || !loaded) return;
    const alive = entries.filter((e) => routines.some((r) => r.id === e.routineId));
    if (alive.length !== entries.length) setEntries(alive);
  }, [routinesLoaded, loaded, routines, entries, setEntries]);

  const itemsForDate = useCallback(
    (d: Date): ScheduleItem[] => {
      const key = dateKey(d);
      const items: ScheduleItem[] = [];
      for (const entry of entries) {
        if (!appliesTo(entry, d, key)) continue;
        const routine = getRoutine(entry.routineId);
        if (routine) items.push({ entry, routine });
      }
      return items;
    },
    [entries, getRoutine],
  );

  const nextScheduled = useCallback(
    (after: Date) => {
      for (let i = 1; i <= 366; i++) {
        const date = new Date(after.getFullYear(), after.getMonth(), after.getDate() + i);
        const items = itemsForDate(date);
        if (items.length > 0) return { date, items };
      }
      return null;
    },
    [itemsForDate],
  );

  const addEntry = useCallback(
    (routineId: string, d: Date, repeatWeekly: boolean) => {
      const key = dateKey(d);
      setEntries((prev) => {
        const duplicate = prev.some((e) =>
          repeatWeekly
            ? e.routineId === routineId && e.weekday === d.getDay()
            : e.routineId === routineId && e.date === key,
        );
        if (duplicate) return prev;
        const entry: ScheduleEntry = repeatWeekly
          ? { id: uid(), routineId, weekday: d.getDay(), from: key }
          : { id: uid(), routineId, date: key, from: key };
        return [...prev, entry];
      });
    },
    [setEntries],
  );

  const removeEntry = useCallback(
    (id: string) => setEntries((prev) => prev.filter((e) => e.id !== id)),
    [setEntries],
  );

  const importEntries = useCallback(
    (incoming: ScheduleEntry[]) => {
      const have = new Set(entries.map((e) => e.id));
      const fresh = incoming.filter((e) => !have.has(e.id));
      if (fresh.length) setEntries((prev) => [...prev, ...fresh]);
      return fresh.length;
    },
    [entries, setEntries],
  );

  const value = useMemo(
    () => ({ loaded, itemsForDate, nextScheduled, addEntry, removeEntry, entries, importEntries }),
    [loaded, itemsForDate, nextScheduled, addEntry, removeEntry, entries, importEntries],
  );

  return <ScheduleContext.Provider value={value}>{children}</ScheduleContext.Provider>;
}

export function useSchedule(): ScheduleContextValue {
  const ctx = useContext(ScheduleContext);
  if (!ctx) throw new Error('useSchedule must be used inside ScheduleProvider');
  return ctx;
}
