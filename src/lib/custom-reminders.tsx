import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { usePersistentState } from './persist';
import { uid } from './types';

/**
 * A reminder the user makes themselves, e.g. "Drink water": it repeats every `everyMinutes` between a start and an
 * end time, every day.
 */
export type CustomReminder = {
  id: string;
  title: string;
  enabled: boolean;
  everyMinutes: number;
  /** Minutes after midnight. */
  startMinutes: number;
  endMinutes: number;
};

export const REMINDER_STEP = 30;
export const MIN_EVERY = 30;
export const MAX_EVERY = 12 * 60;
const MAX_START = 23 * 60;
const MAX_END = 23 * 60 + 30;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps a reminder's numbers sensible: the end is always after the start, and the repeat is 30 minutes to 12 hours. */
function tidy(r: CustomReminder): CustomReminder {
  const startMinutes = clamp(r.startMinutes, 0, MAX_START);
  return {
    ...r,
    startMinutes,
    endMinutes: clamp(r.endMinutes, startMinutes + REMINDER_STEP, MAX_END),
    everyMinutes: clamp(r.everyMinutes, MIN_EVERY, MAX_EVERY),
  };
}

export function newReminder(): CustomReminder {
  return tidy({ id: uid(), title: 'Drink water', enabled: true, everyMinutes: 120, startMinutes: 8 * 60, endMinutes: 20 * 60 });
}

/** Every time of day (minutes after midnight) a reminder goes off: the start, then each repeat up to the end. */
export function reminderSlots(r: Pick<CustomReminder, 'everyMinutes' | 'startMinutes' | 'endMinutes'>): number[] {
  const every = Math.max(MIN_EVERY, r.everyMinutes);
  const slots: number[] = [];
  for (let t = r.startMinutes; t <= r.endMinutes && slots.length < 48; t += every) slots.push(t);
  return slots;
}

/** "30 min", "2 h", "1.5 h". */
export function formatEvery(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${minutes / 60} h`;
}

type Value = {
  loaded: boolean;
  reminders: CustomReminder[];
  addReminder: () => void;
  updateReminder: (id: string, patch: Partial<Omit<CustomReminder, 'id'>>) => void;
  removeReminder: (id: string) => void;
};

const Ctx = createContext<Value | null>(null);

export function CustomRemindersProvider({ children }: { children: ReactNode }) {
  const [reminders, setReminders, loaded] = usePersistentState<CustomReminder[]>('gym_hop.customReminders.v1', []);

  const addReminder = useCallback(() => setReminders((list) => [...list, newReminder()]), [setReminders]);
  const updateReminder = useCallback(
    (id: string, patch: Partial<Omit<CustomReminder, 'id'>>) =>
      setReminders((list) => list.map((r) => (r.id === id ? tidy({ ...r, ...patch }) : r))),
    [setReminders],
  );
  const removeReminder = useCallback(
    (id: string) => setReminders((list) => list.filter((r) => r.id !== id)),
    [setReminders],
  );

  const value = useMemo(
    () => ({ loaded, reminders, addReminder, updateReminder, removeReminder }),
    [loaded, reminders, addReminder, updateReminder, removeReminder],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCustomReminders(): Value {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCustomReminders must be used inside CustomRemindersProvider');
  return ctx;
}
