import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { Routine } from './types';

const STORAGE_KEY = 'gym_hop.routines.v1';

type RoutinesContextValue = {
  routines: Routine[];
  loaded: boolean;
  getRoutine: (id: string) => Routine | undefined;
  saveRoutine: (routine: Routine) => void;
  deleteRoutine: (id: string) => void;
  /** Adds routines that aren't here yet (matched by id). Returns how many were added. */
  importRoutines: (incoming: Routine[]) => number;
};

const RoutinesContext = createContext<RoutinesContextValue | null>(null);

export function RoutinesProvider({ children }: { children: ReactNode }) {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setRoutines(parsed as Routine[]);
      })
      .catch(() => {
        // Corrupt or unavailable storage: start empty rather than crash.
      })
      .finally(() => {
        if (cancelled) return;
        hydrated.current = true;
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist after the initial load only, so we never overwrite saved data with [].
  useEffect(() => {
    if (!hydrated.current) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(routines)).catch(() => {});
  }, [routines]);

  const getRoutine = useCallback(
    (id: string) => routines.find((r) => r.id === id),
    [routines],
  );

  const saveRoutine = useCallback((routine: Routine) => {
    const next = { ...routine, updatedAt: Date.now() };
    setRoutines((prev) =>
      prev.some((r) => r.id === next.id)
        ? prev.map((r) => (r.id === next.id ? next : r))
        : [next, ...prev],
    );
  }, []);

  const deleteRoutine = useCallback((id: string) => {
    setRoutines((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const importRoutines = useCallback(
    (incoming: Routine[]) => {
      const have = new Set(routines.map((r) => r.id));
      const fresh = incoming.filter((r) => !have.has(r.id));
      if (fresh.length) setRoutines((prev) => [...fresh, ...prev]);
      return fresh.length;
    },
    [routines],
  );

  const value = useMemo(
    () => ({ routines, loaded, getRoutine, saveRoutine, deleteRoutine, importRoutines }),
    [routines, loaded, getRoutine, saveRoutine, deleteRoutine, importRoutines],
  );

  return <RoutinesContext.Provider value={value}>{children}</RoutinesContext.Provider>;
}

export function useRoutines(): RoutinesContextValue {
  const ctx = useContext(RoutinesContext);
  if (!ctx) throw new Error('useRoutines must be used inside RoutinesProvider');
  return ctx;
}
