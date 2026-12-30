import type { Session } from '../app-data';
import type { ExerciseEntry } from '../stats';

/**
 * What was folded away when old workouts were archived: one row per exercise, kept forever so counts, bests and
 * records still include them. The set-by-set details of those workouts are gone (a backup file still has them).
 */
export type ArchiveRow = {
  key: string;
  name: string;
  exerciseId?: string;
  /** How many times the exercise was done in the archived workouts. */
  count: number;
  bestWeight: number;
  bestSeconds: number;
  bestReps: number;
  lastAt: number;
};

/** One of the most-done exercises (for the chips on Home). */
export type ExerciseChip = {
  key: string;
  name: string;
  exerciseId?: string;
  /** How many times it was done, archived workouts included. */
  count: number;
  lastAt: number;
};

/** Everything known about one exercise over all time, archived workouts included. */
export type ExerciseTotals = {
  name: string;
  exerciseId?: string;
  count: number;
  bestWeight: number;
  bestSeconds: number;
  bestReps: number;
  lastAt: number;
};

/**
 * Where the workout history lives. Screens keep only the light "headers" of every workout in memory (date, routine,
 * sets, duration) and ask the store for the heavy set-by-set details of just the exercise on screen.
 *
 * On a phone this is a SQLite database; on the web (and as a fallback) it is the whole history in memory, saved as
 * one block. Both answer every question the same way.
 */
export interface HistoryStore {
  readonly kind: 'sqlite' | 'memory';
  /** Every workout without its details, newest first. */
  loadHeaders(): Promise<Session[]>;
  addSession(session: Session): Promise<void>;
  /** Removes all workouts and the archive. */
  clear(): Promise<void>;
  /** Adds workouts (and archive rows) that aren't here yet, matched by id. Returns how many workouts were new. */
  importAll(sessions: Session[], archive: ArchiveRow[]): Promise<number>;
  /** Everything, for a backup file. Archived workouts come back without details; their totals are in `archive`. */
  exportAll(): Promise<{ sessions: Session[]; archive: ArchiveRow[] }>;
  /** The most-done exercises, most done first. */
  exerciseSummaries(limit: number): Promise<ExerciseChip[]>;
  /** The latest `limit` times an exercise was done (with sets), oldest first. */
  exerciseHistory(key: string, limit: number): Promise<ExerciseEntry[]>;
  exerciseTotals(key: string): Promise<ExerciseTotals | null>;
  /** The most recent time each exercise was done, for "last time" and prefilling weights. */
  lastPerformances(keys: string[]): Promise<Record<string, ExerciseEntry>>;
  /** The heaviest weight ever lifted for each exercise (0 if never), to tell whether a new one is a record. */
  priorBests(keys: string[]): Promise<Record<string, number>>;
  /** How many workouts with details finished before `cutoff` (ms). */
  archivableCount(cutoff: number): Promise<number>;
  /** Folds those workouts' details into the archive. Returns how many workouts were archived. */
  archiveBefore(cutoff: number): Promise<number>;
}

/** The little bit of a database that the store needs. expo-sqlite's database fits it as it is. */
export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: unknown[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

/** The little bit of AsyncStorage the in-memory store needs. */
export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
