import type { BodyWeightEntry, Profile, Session } from './app-data';
import { HEIGHT_RANGE_CM, WEIGHT_RANGE_KG } from './bmi';
import type { ArchiveRow } from './history/types';
import type { ScheduleEntry } from './schedule-store';
import type { LoggedWorkout, Routine, Workout, WorkoutSet } from './types';

/**
 * Backup file: one JSON document with everything the user has recorded.
 * `version` lets future app versions read older files.
 */
export const BACKUP_APP = 'repwise';
export const BACKUP_VERSION = 1;

export type BackupData = {
  profile: Profile;
  routines: Routine[];
  schedule: ScheduleEntry[];
  sessions: Session[];
  /** Totals of workouts that were archived (their set-by-set details are gone). Absent in older backups. */
  archive?: ArchiveRow[];
  bodyWeights: BodyWeightEntry[];
};

export type BackupFile = {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
};

export function buildBackup(data: BackupData, now: Date = new Date()): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `repwise-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export type ParsedBackup = {
  profile?: Partial<Profile>;
  routines: Routine[];
  schedule: ScheduleEntry[];
  sessions: Session[];
  archive: ArchiveRow[];
  bodyWeights: BodyWeightEntry[];
  /** Entries in the file that looked damaged and were left out. */
  skipped: number;
};

// --- Validation -------------------------------------------------------------------------------
// The file may be old, hand-edited or damaged, so every field is checked and rebuilt rather than trusted.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A finite number that is zero or more (reps, weights, counts, durations). */
const isCount = (v: unknown): v is number => isNum(v) && v >= 0;

function cleanSet(v: unknown): WorkoutSet | null {
  if (!isObj(v) || !isStr(v.id) || !isCount(v.reps) || !isCount(v.weight)) return null;
  return {
    id: v.id,
    reps: v.reps,
    weight: v.weight,
    ...(isCount(v.seconds) ? { seconds: v.seconds } : {}),
    ...(v.warmup === true ? { warmup: true } : {}),
  };
}

function cleanWorkout(v: unknown): Workout | null {
  if (!isObj(v) || !isStr(v.id) || typeof v.name !== 'string' || !isCount(v.restSeconds) || !Array.isArray(v.sets)) {
    return null;
  }
  const sets = v.sets.map(cleanSet).filter((s): s is WorkoutSet => s !== null);
  if (sets.length === 0) return null;
  return {
    id: v.id,
    name: v.name,
    restSeconds: v.restSeconds,
    sets,
    ...(isStr(v.exerciseId) ? { exerciseId: v.exerciseId } : {}),
    ...(typeof v.note === 'string' && v.note ? { note: v.note } : {}),
    ...(v.supersetNext === true ? { supersetNext: true } : {}),
    ...(v.timed === true ? { timed: true } : {}),
  };
}

function cleanRoutine(v: unknown): Routine | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.name) || !Array.isArray(v.workouts)) return null;
  const workouts = v.workouts.map(cleanWorkout).filter((w): w is Workout => w !== null);
  return { id: v.id, name: v.name, workouts, updatedAt: isNum(v.updatedAt) ? v.updatedAt : Date.now() };
}

function cleanLogged(v: unknown): LoggedWorkout | null {
  if (!isObj(v) || !isStr(v.key) || typeof v.name !== 'string' || !Array.isArray(v.sets)) return null;
  const sets = v.sets.flatMap((s) =>
    isObj(s) && isCount(s.reps) && isCount(s.weight)
      ? [
          {
            reps: s.reps,
            weight: s.weight,
            ...(s.warmup === true ? { warmup: true } : {}),
            ...(isCount(s.seconds) ? { seconds: s.seconds } : {}),
          },
        ]
      : [],
  );
  return { key: v.key, name: v.name, sets, ...(isStr(v.exerciseId) ? { exerciseId: v.exerciseId } : {}) };
}

function cleanSession(v: unknown): Session | null {
  if (
    !isObj(v) ||
    !isStr(v.id) ||
    typeof v.routineName !== 'string' ||
    !isNum(v.finishedAt) ||
    v.finishedAt <= 0 ||
    !isCount(v.durationSec) ||
    !isCount(v.sets) ||
    !isCount(v.volume)
  ) {
    return null;
  }
  const workouts = Array.isArray(v.workouts)
    ? v.workouts.map(cleanLogged).filter((w): w is LoggedWorkout => w !== null)
    : undefined;
  return {
    id: v.id,
    routineName: v.routineName,
    finishedAt: v.finishedAt,
    durationSec: v.durationSec,
    sets: v.sets,
    volume: v.volume,
    ...(isStr(v.routineId) ? { routineId: v.routineId } : {}),
    ...(workouts ? { workouts } : {}),
  };
}

function cleanArchive(v: unknown): ArchiveRow | null {
  if (
    !isObj(v) ||
    !isStr(v.key) ||
    typeof v.name !== 'string' ||
    !isCount(v.count) ||
    !isCount(v.bestWeight) ||
    !isCount(v.bestSeconds) ||
    !isCount(v.bestReps) ||
    !isNum(v.lastAt)
  ) {
    return null;
  }
  return {
    key: v.key,
    name: v.name,
    count: v.count,
    bestWeight: v.bestWeight,
    bestSeconds: v.bestSeconds,
    bestReps: v.bestReps,
    lastAt: v.lastAt,
    ...(isStr(v.exerciseId) ? { exerciseId: v.exerciseId } : {}),
  };
}

function cleanEntry(v: unknown): ScheduleEntry | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.routineId) || !isStr(v.from)) return null;
  const hasWeekday = isNum(v.weekday) && v.weekday >= 0 && v.weekday <= 6;
  const hasDate = isStr(v.date);
  if (!hasWeekday && !hasDate) return null;
  return {
    id: v.id,
    routineId: v.routineId,
    from: v.from,
    ...(hasDate ? { date: v.date as string } : { weekday: v.weekday as number }),
  };
}

function cleanBodyWeight(v: unknown): BodyWeightEntry | null {
  if (!isObj(v) || !isStr(v.id) || !isNum(v.at) || !isNum(v.kg) || v.kg <= 0) return null;
  return { id: v.id, at: v.at, kg: v.kg };
}

function cleanProfile(v: unknown): Partial<Profile> | undefined {
  if (!isObj(v)) return undefined;
  const out: Partial<Profile> = {};
  if (isNum(v.stepGoal) && v.stepGoal >= 0 && v.stepGoal <= 200000) out.stepGoal = Math.round(v.stepGoal);
  if (isNum(v.heightCm) && (v.heightCm === 0 || (v.heightCm >= HEIGHT_RANGE_CM.min && v.heightCm <= HEIGHT_RANGE_CM.max))) {
    out.heightCm = v.heightCm;
  }
  if (isNum(v.weightKg) && (v.weightKg === 0 || (v.weightKg >= WEIGHT_RANGE_KG.min && v.weightKg <= WEIGHT_RANGE_KG.max))) {
    out.weightKg = v.weightKg;
  }
  if (v.unit === 'kg' || v.unit === 'lb') out.unit = v.unit;
  if (isNum(v.weeklyGoal)) out.weeklyGoal = Math.min(14, Math.max(1, Math.round(v.weeklyGoal)));
  if (typeof v.reminderOn === 'boolean') out.reminderOn = v.reminderOn;
  if (isNum(v.reminderMinutes)) out.reminderMinutes = Math.min(1439, Math.max(0, Math.round(v.reminderMinutes)));
  return Object.keys(out).length ? out : undefined;
}

function cleanList<T>(value: unknown, clean: (v: unknown) => T | null): { items: T[]; skipped: number } {
  if (!Array.isArray(value)) return { items: [], skipped: 0 };
  const items = value.map(clean).filter((x): x is T => x !== null);
  return { items, skipped: value.length - items.length };
}

/** Reads backup text. Throws an Error with a plain-language message if it isn't a usable Repwise backup. */
export function parseBackup(text: string): ParsedBackup {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (!isObj(json) || json.app !== BACKUP_APP || !isObj(json.data)) {
    throw new Error("That file isn't a Repwise backup.");
  }
  if (isNum(json.version) && json.version > BACKUP_VERSION) {
    throw new Error('That backup is from a newer version of Repwise. Update the app and try again.');
  }

  const data = json.data;
  const routines = cleanList(data.routines, cleanRoutine);
  const schedule = cleanList(data.schedule, cleanEntry);
  const sessions = cleanList(data.sessions, cleanSession);
  const archive = cleanList(data.archive, cleanArchive);
  const bodyWeights = cleanList(data.bodyWeights, cleanBodyWeight);

  return {
    profile: cleanProfile(data.profile),
    routines: routines.items,
    schedule: schedule.items,
    sessions: sessions.items,
    archive: archive.items,
    bodyWeights: bodyWeights.items,
    skipped: routines.skipped + schedule.skipped + sessions.skipped + archive.skipped + bodyWeights.skipped,
  };
}
