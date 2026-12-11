export type WorkoutSet = {
  id: string;
  reps: number;
  weight: number; // always stored in kg; shown in the user's chosen unit
  /** Warm-up sets are done but don't count toward volume, records or "last time". */
  warmup?: boolean;
};

export type Workout = {
  id: string;
  name: string;
  /** Set when chosen from the workout catalog; used to show its photos and instructions. */
  exerciseId?: string;
  note?: string;
  /** Linked with the next workout as a superset: sets alternate with no rest in between. */
  supersetNext?: boolean;
  /** Rest after each set of this workout, in seconds. */
  restSeconds: number;
  sets: WorkoutSet[];
};

export type Routine = {
  id: string;
  name: string;
  workouts: Workout[];
  updatedAt: number;
};

/** What was actually done for one set of a finished workout. */
export type LoggedSet = { reps: number; weight: number; warmup?: boolean };

/** One workout as it was performed in a finished session. */
export type LoggedWorkout = {
  /** Identity used to find the same workout across sessions (see `workoutKey`). */
  key: string;
  name: string;
  exerciseId?: string;
  sets: LoggedSet[];
};

export const DEFAULT_REPS = 10;
export const DEFAULT_WEIGHT = 0;
export const DEFAULT_REST_SECONDS = 60;

export function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

/** Same workout = same catalog exercise, or the same typed name for custom ones. */
export function workoutKey(w: { exerciseId?: string; name: string }): string {
  return w.exerciseId ?? `name:${w.name.trim().toLowerCase()}`;
}

export function newSet(from?: WorkoutSet): WorkoutSet {
  return {
    id: uid(),
    reps: from?.reps ?? DEFAULT_REPS,
    weight: from?.weight ?? DEFAULT_WEIGHT,
  };
}

/** A new workout always starts with exactly one set. */
export function newWorkout(): Workout {
  return {
    id: uid(),
    name: '',
    restSeconds: DEFAULT_REST_SECONDS,
    sets: [newSet()],
  };
}

export function newRoutine(): Routine {
  return { id: uid(), name: '', workouts: [newWorkout()], updatedAt: Date.now() };
}

/** A copy of a routine with fresh ids, so editing it never touches the original. */
export function duplicateRoutine(routine: Routine): Routine {
  return {
    ...routine,
    id: uid(),
    name: `${routine.name} copy`,
    updatedAt: Date.now(),
    workouts: routine.workouts.map((w) => ({
      ...w,
      id: uid(),
      sets: w.sets.map((s) => ({ ...s, id: uid() })),
    })),
  };
}

export function totalSets(routine: Pick<Routine, 'workouts'>): number {
  return routine.workouts.reduce((n, w) => n + w.sets.length, 0);
}

export function setsLabel(count: number): string {
  return `${count} ${count === 1 ? 'set' : 'sets'}`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
