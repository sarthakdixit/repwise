import type { Session } from './app-data';
import { startOfWeek } from './dates';
import type { LoggedSet, LoggedWorkout } from './types';

/** Sets that count toward progress: everything except warm-ups. */
export function workSets(sets: LoggedSet[]): LoggedSet[] {
  return sets.filter((s) => !s.warmup);
}

/** Heaviest weight lifted in a list of sets (0 if none). */
export function topWeight(sets: LoggedSet[]): number {
  return workSets(sets).reduce((best, s) => (s.reps > 0 && s.weight > best ? s.weight : best), 0);
}

export function volumeOf(sets: LoggedSet[]): number {
  return workSets(sets).reduce((sum, s) => sum + s.reps * s.weight, 0);
}

/** Longest time held or worked in a list of sets (0 if none are timed). */
export function topSeconds(sets: LoggedSet[]): number {
  return workSets(sets).reduce((best, s) => ((s.seconds ?? 0) > best ? (s.seconds ?? 0) : best), 0);
}

export type ExerciseEntry = {
  sessionId: string;
  at: number;
  sets: LoggedSet[];
  top: number;
  /** Longest single set, for timed workouts. */
  topTime: number;
  volume: number;
};

/** Every time a workout was done, oldest first. Only sessions saved with per-set details are included. */
export function exerciseHistory(sessions: Session[], key: string): ExerciseEntry[] {
  const out: ExerciseEntry[] = [];
  for (const s of sessions) {
    const w = s.workouts?.find((x) => x.key === key);
    if (!w) continue;
    out.push({
      sessionId: s.id,
      at: s.finishedAt,
      sets: w.sets,
      top: topWeight(w.sets),
      topTime: topSeconds(w.sets),
      volume: volumeOf(w.sets),
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The most recent time this workout was done, or undefined. */
export function lastPerformance(sessions: Session[], key: string): ExerciseEntry | undefined {
  // One pass, no sorting: the history can be thousands of sessions long.
  let latest: Session | undefined;
  let latestWorkout: LoggedWorkout | undefined;
  for (const s of sessions) {
    if (latest && s.finishedAt <= latest.finishedAt) continue;
    const w = s.workouts?.find((x) => x.key === key);
    if (!w) continue;
    latest = s;
    latestWorkout = w;
  }
  if (!latest || !latestWorkout) return undefined;
  return {
    sessionId: latest.id,
    at: latest.finishedAt,
    sets: latestWorkout.sets,
    top: topWeight(latestWorkout.sets),
    topTime: topSeconds(latestWorkout.sets),
    volume: volumeOf(latestWorkout.sets),
  };
}

/**
 * Average change in body weight per week (kg; negative is loss), from a straight line fitted through all the
 * entries, so one odd reading doesn't swing it. Null until the entries cover at least three days.
 */
export function weeklyWeightChange(entries: { at: number; kg: number }[]): number | null {
  if (entries.length < 2) return null;
  const DAY = 86_400_000;
  const t0 = entries.reduce((min, e) => Math.min(min, e.at), Infinity);
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  let maxX = 0;
  for (const e of entries) {
    const x = (e.at - t0) / DAY;
    sx += x;
    sy += e.kg;
    sxx += x * x;
    sxy += x * e.kg;
    if (x > maxX) maxX = x;
  }
  if (maxX < 3) return null;
  const n = entries.length;
  const denominator = n * sxx - sx * sx;
  if (denominator === 0) return null;
  return ((n * sxy - sx * sy) / denominator) * 7;
}

export type RecordHit = { key: string; name: string; weight: number; previous: number };

/**
 * Workouts in `logged` where the top weight beats everything done before.
 * A first-ever session sets a baseline, it isn't called a record.
 */
export function findRecords(logged: LoggedWorkout[], priorSessions: Session[]): RecordHit[] {
  const hits: RecordHit[] = [];
  for (const w of logged) {
    const weight = topWeight(w.sets);
    if (weight <= 0) continue;
    const previous = exerciseHistory(priorSessions, w.key).reduce((best, e) => Math.max(best, e.top), 0);
    if (previous > 0 && weight > previous) hits.push({ key: w.key, name: w.name, weight, previous });
  }
  return hits;
}

export type ExerciseSummary = { key: string; name: string; exerciseId?: string; count: number; best: number; lastAt: number };

/** One row per workout ever logged, most recently done first. */
export function exerciseSummaries(sessions: Session[]): ExerciseSummary[] {
  const map = new Map<string, ExerciseSummary>();
  for (const s of sessions) {
    for (const w of s.workouts ?? []) {
      const prev = map.get(w.key);
      const top = topWeight(w.sets);
      map.set(w.key, {
        key: w.key,
        name: w.name,
        exerciseId: w.exerciseId ?? prev?.exerciseId,
        count: (prev?.count ?? 0) + 1,
        best: Math.max(prev?.best ?? 0, top),
        lastAt: Math.max(prev?.lastAt ?? 0, s.finishedAt),
      });
    }
  }
  return [...map.values()].sort((a, b) => b.lastAt - a.lastAt);
}

export type WeeklyProgress = {
  /** Workouts finished since Monday. */
  done: number;
  goal: number;
  /** Consecutive weeks in which the goal was met (this week counts once it's met). */
  streak: number;
};

export function weeklyProgress(sessions: Session[], goal: number, now: Date = new Date()): WeeklyProgress {
  const thisWeek = startOfWeek(now);
  const counts = new Map<number, number>();
  for (const s of sessions) {
    const wk = startOfWeek(new Date(s.finishedAt));
    counts.set(wk, (counts.get(wk) ?? 0) + 1);
  }
  const done = counts.get(thisWeek) ?? 0;
  const target = Math.max(1, goal);

  // A week still in progress doesn't break the streak; it just hasn't added to it yet.
  let streak = done >= target ? 1 : 0;
  // Step back by calendar weeks (not by ms, so daylight-saving shifts can't skip a week).
  let cursor = new Date(thisWeek);
  for (;;) {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 7);
    if ((counts.get(cursor.getTime()) ?? 0) >= target) streak += 1;
    else break;
  }
  return { done, goal: target, streak };
}
