import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { Session } from '../app-data';
import { reportError } from '../crash-reporting';
import { SESSIONS_CODEC } from '../session-codec';
import type { ExerciseEntry } from '../stats';
import { MemoryHistoryStore, SESSIONS_KEY } from './memory-store';
import { legacyMigratedAt, openSqliteStore } from './sqlite-store';
import type { ArchiveRow, Db, ExerciseChip, ExerciseTotals, HistoryStore } from './types';

export type { ArchiveRow, ExerciseChip, ExerciseTotals, HistoryStore } from './types';

const DATABASE_NAME = 'repwise.db';
/** The old copy of the history is kept for a month after it was moved, in case something went wrong. */
const KEEP_OLD_COPY_MS = 30 * 24 * 60 * 60 * 1000;

/** The history saved by earlier versions: null if none, and an error if it exists but can't be read. */
async function readLegacySessions(): Promise<Session[] | null> {
  const raw = await AsyncStorage.getItem(SESSIONS_KEY);
  if (raw === null) return null;
  const decoded = SESSIONS_CODEC.decode(JSON.parse(raw));
  if (decoded === null) throw new Error('The saved history was not recognised');
  return decoded;
}

async function createMemoryStore(): Promise<HistoryStore> {
  const store = new MemoryHistoryStore(AsyncStorage, SESSIONS_CODEC);
  await store.load();
  return store;
}

async function createStore(): Promise<HistoryStore> {
  if (Platform.OS !== 'web') {
    try {
      const SQLite = await import('expo-sqlite');
      const db = (await SQLite.openDatabaseAsync(DATABASE_NAME)) as unknown as Db;
      const { store } = await openSqliteStore(db, readLegacySessions);

      // Drop the old copy once it has been safe for a while.
      legacyMigratedAt(db)
        .then((at) => {
          if (at && Date.now() - at > KEEP_OLD_COPY_MS) AsyncStorage.removeItem(SESSIONS_KEY).catch(() => {});
        })
        .catch(() => {});
      return store;
    } catch (error) {
      // No database (an app build without the module, or something went wrong): carry on with the old way of storing,
      // which still has all the data. Nothing has been marked as moved, so the next launch tries again.
      reportError(error);
    }
  }
  return createMemoryStore();
}

let storePromise: Promise<HistoryStore> | null = null;

/** The one history store for the app, opened on first use. */
export function getHistoryStore(): Promise<HistoryStore> {
  if (!storePromise) storePromise = createStore();
  return storePromise;
}

/** The store's questions, usable from anywhere without waiting for it to open first. */
export const history = {
  loadHeaders: () => getHistoryStore().then((s) => s.loadHeaders()),
  addSession: (session: Session) => getHistoryStore().then((s) => s.addSession(session)),
  clear: () => getHistoryStore().then((s) => s.clear()),
  importAll: (sessions: Session[], archive: ArchiveRow[]) => getHistoryStore().then((s) => s.importAll(sessions, archive)),
  exportAll: () => getHistoryStore().then((s) => s.exportAll()),
  exerciseSummaries: (limit: number): Promise<ExerciseChip[]> => getHistoryStore().then((s) => s.exerciseSummaries(limit)),
  exerciseHistory: (key: string, limit: number): Promise<ExerciseEntry[]> =>
    getHistoryStore().then((s) => s.exerciseHistory(key, limit)),
  exerciseTotals: (key: string): Promise<ExerciseTotals | null> => getHistoryStore().then((s) => s.exerciseTotals(key)),
  lastPerformances: (keys: string[]): Promise<Record<string, ExerciseEntry>> =>
    getHistoryStore().then((s) => s.lastPerformances(keys)),
  priorBests: (keys: string[]): Promise<Record<string, number>> => getHistoryStore().then((s) => s.priorBests(keys)),
  archivableCount: (cutoff: number) => getHistoryStore().then((s) => s.archivableCount(cutoff)),
  archiveBefore: (cutoff: number) => getHistoryStore().then((s) => s.archiveBefore(cutoff)),
};
