import type { Session } from './app-data';
import { getExercise } from './exercises';
import type { Codec } from './persist';
import { workoutKey, type LoggedWorkout } from './types';

/**
 * Compact on-disk form of the workout history.
 *
 * History is the one thing that grows forever, and Android's AsyncStorage has a 6 MB cap for ALL app data,
 * so each session is stored without anything that can be worked out again:
 * - a catalog workout is stored by id only (its name comes from the catalog)
 * - the matching key is derived, not stored
 * - a set is a short array: [reps, weight] or [reps, weight, 1] for a warm-up
 * That is roughly 2.5x smaller than the working form, and faster to read at launch and write on every save.
 *
 * The change is lossless: decode(encode(x)) gives back exactly x. Older data saved as a plain list of sessions
 * is still read as it is.
 */

// A timed set adds its seconds as a 4th item: [0, 0, 0, 45] (the 3rd item is the warm-up flag).
type StoredSet = [number, number] | [number, number, 1] | [number, number, 0 | 1, number];

type StoredWorkout = {
  /** Catalog id. */
  e?: string;
  /** Name, only when it can't be taken from the catalog (custom workouts, or a renamed one). */
  n?: string;
  /** Key, only when it differs from the one derived from the id or name. */
  k?: string;
  s: StoredSet[];
};

type StoredSession = {
  i: string;
  r?: string;
  n: string;
  t: number;
  d: number;
  c: number;
  p: number;
  w?: StoredWorkout[];
};

type StoredHistory = { v: 2; s: StoredSession[] };

// This runs over the whole history at launch and on every save, so it avoids object spreads and
// per-item callbacks, which are noticeably slower than plain loops and assignments in JavaScript engines.

function encodeWorkout(w: LoggedWorkout): StoredWorkout {
  const sets: StoredSet[] = new Array(w.sets.length);
  for (let i = 0; i < w.sets.length; i++) {
    const s = w.sets[i];
    sets[i] =
      s.seconds !== undefined
        ? [s.reps, s.weight, s.warmup ? 1 : 0, s.seconds]
        : s.warmup
          ? [s.reps, s.weight, 1]
          : [s.reps, s.weight];
  }
  const out: StoredWorkout = { s: sets };
  if (w.exerciseId) out.e = w.exerciseId;
  if (w.name !== getExercise(w.exerciseId)?.name) out.n = w.name;
  if (w.key !== workoutKey(w)) out.k = w.key;
  return out;
}

function decodeWorkout(w: StoredWorkout): LoggedWorkout {
  const name = w.n !== undefined ? w.n : (getExercise(w.e)?.name ?? w.e ?? '');
  const sets: LoggedWorkout['sets'] = new Array(w.s.length);
  for (let i = 0; i < w.s.length; i++) {
    const s = w.s[i];
    const set: LoggedWorkout['sets'][number] = { reps: s[0], weight: s[1] };
    if (s.length >= 3 && s[2]) set.warmup = true;
    if (s.length === 4) set.seconds = s[3];
    sets[i] = set;
  }
  const out: LoggedWorkout = { key: '', name, sets };
  if (w.e) out.exerciseId = w.e;
  out.key = w.k !== undefined ? w.k : workoutKey(out);
  return out;
}

function encodeSession(s: Session): StoredSession {
  const out: StoredSession = { i: s.id, n: s.routineName, t: s.finishedAt, d: s.durationSec, c: s.sets, p: s.volume };
  if (s.routineId) out.r = s.routineId;
  if (s.workouts) {
    const w: StoredWorkout[] = new Array(s.workouts.length);
    for (let i = 0; i < s.workouts.length; i++) w[i] = encodeWorkout(s.workouts[i]);
    out.w = w;
  }
  return out;
}

function decodeSession(s: StoredSession): Session {
  // Reject damaged entries here (the caller skips anything that throws) instead of half-decoding them.
  if (
    typeof s.i !== 'string' ||
    typeof s.n !== 'string' ||
    typeof s.t !== 'number' ||
    typeof s.d !== 'number' ||
    typeof s.c !== 'number' ||
    typeof s.p !== 'number' ||
    (s.w !== undefined && !Array.isArray(s.w))
  ) {
    throw new Error('Damaged session');
  }
  const out: Session = {
    id: s.i,
    routineName: s.n,
    finishedAt: s.t,
    durationSec: s.d,
    sets: s.c,
    volume: s.p,
  };
  if (s.r) out.routineId = s.r;
  if (s.w) {
    const w: LoggedWorkout[] = new Array(s.w.length);
    for (let i = 0; i < s.w.length; i++) w[i] = decodeWorkout(s.w[i]);
    out.workouts = w;
  }
  return out;
}

export const SESSIONS_CODEC: Codec<Session[]> = {
  encode: (sessions): StoredHistory => {
    const s: StoredSession[] = new Array(sessions.length);
    for (let i = 0; i < sessions.length; i++) s[i] = encodeSession(sessions[i]);
    return { v: 2, s };
  },

  decode: (raw) => {
    // Saved by an earlier version: already a plain list of sessions.
    if (Array.isArray(raw)) return raw as Session[];
    if (typeof raw !== 'object' || raw === null || (raw as StoredHistory).v !== 2) return null;
    const stored = (raw as StoredHistory).s;
    if (!Array.isArray(stored)) return null;
    const sessions: Session[] = [];
    for (const item of stored) {
      try {
        sessions.push(decodeSession(item));
      } catch {
        // One damaged entry shouldn't hide the rest of the history.
      }
    }
    return sessions;
  },
};
