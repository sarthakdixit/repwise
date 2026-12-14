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
import { AppState } from 'react-native';

import { getAvailability, readToday, requestAccess, type HealthSnapshot } from './health';
import { showHealthDisclosure } from './health-disclosure';
import { usePersistentState } from './persist';
import { SESSIONS_CODEC } from './session-codec';
import { uid, type LoggedWorkout } from './types';

/** heightCm and weightKg are 0 until the user enters them. */
export type Profile = {
  stepGoal: number;
  heightCm: number;
  weightKg: number;
  /** Weights are stored in kg and shown in this unit. */
  unit: 'kg' | 'lb';
  /** Workouts per week to aim for. */
  weeklyGoal: number;
  reminderOn: boolean;
  /** Reminder time as minutes after midnight (480 = 8:00 AM). */
  reminderMinutes: number;
};

export type Session = {
  id: string;
  /** Missing on workouts saved by older versions of the app. */
  routineId?: string;
  routineName: string;
  finishedAt: number;
  durationSec: number;
  sets: number;
  volume: number;
  /** What was done for each workout. Missing on sessions saved by older versions. */
  workouts?: LoggedWorkout[];
};

export type BodyWeightEntry = { id: string; at: number; kg: number };

/** Everything a backup file carries that lives in this provider. */
export type ImportableAppData = {
  profile?: Partial<Profile>;
  sessions?: Session[];
  bodyWeights?: BodyWeightEntry[];
};

export type HealthStatus =
  | 'checking'
  | 'connected'
  | 'needs-permission'
  | 'update-required'
  | 'unavailable'
  | 'unsupported'
  | 'needs-dev-build'
  | 'error';

/** False on devices that can never have step data (web, iOS, or an app build without Health Connect). */
export function healthDataPossible(status: HealthStatus): boolean {
  return status !== 'unsupported' && status !== 'needs-dev-build' && status !== 'checking';
}

export const DEFAULT_PROFILE: Profile = {
  stepGoal: 8000,
  heightCm: 0,
  weightKg: 0,
  unit: 'kg',
  weeklyGoal: 3,
  reminderOn: false,
  reminderMinutes: 8 * 60,
};
const HEALTH_REFRESH_MS = 60_000;

type AppDataValue = {
  loaded: boolean;
  profile: Profile;
  updateProfile: (patch: Partial<Profile>) => void;
  sessions: Session[];
  addSession: (session: Session) => void;
  clearSessions: () => void;
  bodyWeights: BodyWeightEntry[];
  /** Adds a body-weight entry (kg) and makes it the weight used for BMI. */
  logBodyWeight: (kg: number) => void;
  removeBodyWeight: (id: string) => void;
  /** Merges backup data into what's here (existing items are kept; matching ids are skipped). */
  importAppData: (data: ImportableAppData) => { sessions: number; bodyWeights: number };
  healthStatus: HealthStatus;
  healthToday: HealthSnapshot | null;
  /** When Health Connect was last read successfully (ms since epoch), or null if it hasn't been. */
  healthSyncedAt: number | null;
  connectHealth: () => Promise<void>;
  refreshHealth: () => Promise<void>;
};

const AppDataContext = createContext<AppDataValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [storedProfile, setProfile, profileLoaded] = usePersistentState<Profile>(
    'gym_hop.profile.v1',
    DEFAULT_PROFILE,
  );
  // Older saved profiles lack newer fields (and may carry removed ones like `name`), so fill in defaults.
  const { stepGoal, heightCm, weightKg, unit, weeklyGoal, reminderOn, reminderMinutes } = {
    ...DEFAULT_PROFILE,
    ...storedProfile,
  };
  const profile = useMemo<Profile>(
    () => ({ stepGoal, heightCm, weightKg, unit, weeklyGoal, reminderOn, reminderMinutes }),
    [stepGoal, heightCm, weightKg, unit, weeklyGoal, reminderOn, reminderMinutes],
  );

  const [sessions, setSessions, sessionsLoaded] = usePersistentState<Session[]>(
    'gym_hop.sessions.v1',
    [],
    SESSIONS_CODEC,
  );
  const [bodyWeights, setBodyWeights, bodyWeightsLoaded] = usePersistentState<BodyWeightEntry[]>(
    'gym_hop.bodyweight.v1',
    [],
  );
  const [healthStatus, setHealthStatus] = useState<HealthStatus>('checking');
  const [healthToday, setHealthToday] = useState<HealthSnapshot | null>(null);
  const [healthSyncedAt, setHealthSyncedAt] = useState<number | null>(null);
  const lastSnapshot = useRef<HealthSnapshot | null>(null);

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })),
    [setProfile],
  );

  // Newest first. Nothing is dropped: the full history is what makes progress charts and exports complete.
  const addSession = useCallback((session: Session) => setSessions((prev) => [session, ...prev]), [setSessions]);

  const clearSessions = useCallback(() => setSessions([]), [setSessions]);

  const logBodyWeight = useCallback(
    (kg: number) => {
      setBodyWeights((prev) => [...prev, { id: uid(), at: Date.now(), kg }]);
      setProfile((p) => ({ ...p, weightKg: kg }));
    },
    [setBodyWeights, setProfile],
  );

  const removeBodyWeight = useCallback(
    (id: string) => setBodyWeights((prev) => prev.filter((e) => e.id !== id)),
    [setBodyWeights],
  );

  const importAppData = useCallback(
    (data: ImportableAppData) => {
      // Work out what's new from the data as it is now, so the counts can be returned straight away.
      const haveSessions = new Set(sessions.map((s) => s.id));
      const newSessions = (data.sessions ?? []).filter((s) => !haveSessions.has(s.id));
      const haveWeights = new Set(bodyWeights.map((e) => e.id));
      const newWeights = (data.bodyWeights ?? []).filter((e) => !haveWeights.has(e.id));

      if (data.profile) setProfile((p) => ({ ...p, ...data.profile }));
      if (newSessions.length) {
        setSessions((prev) => [...prev, ...newSessions].sort((a, b) => b.finishedAt - a.finishedAt));
      }
      if (newWeights.length) {
        setBodyWeights((prev) => [...prev, ...newWeights].sort((a, b) => a.at - b.at));
      }
      return { sessions: newSessions.length, bodyWeights: newWeights.length };
    },
    [sessions, bodyWeights, setProfile, setSessions, setBodyWeights],
  );

  // `manual` is true when the user asked for the read. A routine background read that finds nothing new
  // changes no state, so the whole app doesn't re-render once a minute for nothing.
  const readHealth = useCallback(async (manual: boolean) => {
    try {
      const availability = await getAvailability();
      if (availability !== 'ready') {
        lastSnapshot.current = null;
        setHealthToday(null);
        setHealthStatus(availability);
        return;
      }
      const snapshot = await readToday();
      if (!snapshot) {
        lastSnapshot.current = null;
        setHealthToday(null);
        setHealthStatus('needs-permission');
        return;
      }
      const last = lastSnapshot.current;
      const changed =
        !last ||
        last.steps !== snapshot.steps ||
        last.activeKcal !== snapshot.activeKcal ||
        last.totalKcal !== snapshot.totalKcal;
      lastSnapshot.current = snapshot;
      if (changed) setHealthToday(snapshot);
      if (manual || changed) setHealthSyncedAt(Date.now());
      setHealthStatus('connected');
    } catch {
      setHealthStatus('error');
    }
  }, []);

  // Also used directly as a button handler, so it ignores any argument it is given.
  const refreshHealth = useCallback(() => readHealth(true), [readHealth]);

  const connectHealth = useCallback(async () => {
    // Every request for access goes through here, so the explanation is always shown first.
    if (!(await showHealthDisclosure())) return;
    try {
      await requestAccess();
    } catch {
      // The user may have dismissed the screen; refreshHealth reports the real state.
    }
    await readHealth(true);
  }, [readHealth]);

  // Read on launch, whenever the app returns to the foreground, and every minute while open.
  // Devices that can never have step data (web, iOS, no Health Connect in the build) aren't polled.
  const polling = healthStatus === 'checking' || healthDataPossible(healthStatus);
  useEffect(() => {
    if (!polling) return;
    const poll = () => {
      readHealth(false);
    };
    poll();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') poll();
    });
    const timer = setInterval(poll, HEALTH_REFRESH_MS);
    return () => {
      appState.remove();
      clearInterval(timer);
    };
  }, [readHealth, polling]);

  const loaded = profileLoaded && sessionsLoaded && bodyWeightsLoaded;
  const value = useMemo<AppDataValue>(
    () => ({
      loaded,
      profile,
      updateProfile,
      sessions,
      addSession,
      clearSessions,
      bodyWeights,
      logBodyWeight,
      removeBodyWeight,
      importAppData,
      healthStatus,
      healthToday,
      healthSyncedAt,
      connectHealth,
      refreshHealth,
    }),
    [
      loaded,
      profile,
      updateProfile,
      sessions,
      addSession,
      clearSessions,
      bodyWeights,
      logBodyWeight,
      removeBodyWeight,
      importAppData,
      healthStatus,
      healthToday,
      healthSyncedAt,
      connectHealth,
      refreshHealth,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
