import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { Session } from '../app-data';
import { reportError } from '../crash-reporting';
import { SESSIONS_CODEC } from '../session-codec';
import type { ExerciseEntry } from '../stats';
import { reportStorageProblem } from '../storage-health';
import { ARCHIVE_KEY, MemoryHistoryStore, SESSIONS_KEY, type StoreKeys } from './memory-store';
import { legacyMigratedAt, openSqliteStore } from './sqlite-store';
import type { ArchiveRow, Db, ExerciseChip, ExerciseTotals, HistoryStore } from './types';

export type { ArchiveRow, ExerciseChip, ExerciseTotals, HistoryStore } from './types';

const DATABASE_NAME = 'repwise.db';
/** The old copy of the history is kept for a month after it was moved, in case something went wrong. */
const KEEP_OLD_COPY_MS = 30 * 24 * 60 * 60 * 1000;
/** Set once the database has opened, which means the history now lives there and the old copy is out of date. */
const READY_FLAG = 'gym_hop.history.sqliteReady';
/** Where workouts are kept if the database stops opening after the move, until it opens again. */
const PENDING_KEYS: StoreKeys = { sessions: 'gym_hop.pending.sessions.v1', archive: 'gym_hop.pending.archive.v1' };

/** The history saved by earlier versions: null if none, and an error if it exists but can't be read. */
async function readLegacySessions(): Promise<Session[] | null> {
  const raw = await AsyncStorage.getItem(SESSIONS_KEY);
  if (raw === null) return null;
  const decoded = SESSIONS_CODEC.decode(JSON.parse(raw));
  if (decoded === null) throw new Error('The saved history was not recognised');
  return decoded;
}

async function createMemoryStore(keys?: StoreKeys): Promise<HistoryStore> {
  const store = new MemoryHistoryStore(AsyncStorage, SESSIONS_CODEC, keys);
  await store.load();
  return store;
}

/** Moves workouts saved while the database wouldn't open into it, then forgets them. */
async function movePendingInto(store: HistoryStore): Promise<void> {
  const pending = await createMemoryStore(PENDING_KEYS);
  const { sessions, archive } = await pending.exportAll();
  if (sessions.length === 0 && archive.length === 0) return;
  await store.importAll(sessions, archive);
  await AsyncStorage.removeItem(PENDING_KEYS.sessions);
  await AsyncStorage.removeItem(PENDING_KEYS.archive);
}

async function createStore(): Promise<HistoryStore> {
  if (Platform.OS !== 'web') {
    try {
      const SQLite = await import('expo-sqlite');
      const db = (await SQLite.openDatabaseAsync(DATABASE_NAME)) as unknown as Db;
      const { store } = await openSqliteStore(db, readLegacySessions);
      await AsyncStorage.setItem(READY_FLAG, '1').catch(() => {});
      await movePendingInto(store).catch((error) => reportError(error)); // tried again next launch if it fails

      // Drop the old copy once it has been safe for a while.
      legacyMigratedAt(db)
        .then((at) => {
          if (at && Date.now() - at > KEEP_OLD_COPY_MS) AsyncStorage.removeItem(SESSIONS_KEY).catch(() => {});
        })
        .catch(() => {});
      return store;
    } catch (error) {
      reportError(error);
      const moved = await AsyncStorage.getItem(READY_FLAG).catch(() => null);
      if (moved) {
        // The history is in the database, which won't open right now. The old copy is out of date, so it is not
        // shown. Workouts finished in the meantime are kept apart and added to the database when it opens again.
        reportStorageProblem('history database', error);
        return createMemoryStore(PENDING_KEYS);
      }
      // Nothing has been moved yet, so the old copy is the real history: carry on with it. The next launch tries again.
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

/**
 * Changes run one at a time. A second change that began while another was still going would start its own
 * transaction inside the first one (SQLite transactions from expo-sqlite are not exclusive) and could undo it.
 */
let writeChain: Promise<unknown> = Promise.resolve();
function write<T>(task: (store: HistoryStore) => Promise<T>): Promise<T> {
  const run = writeChain.then(() => getHistoryStore().then(task));
  writeChain = run.catch(() => {});
  return run;
}

/** The store's questions, usable from anywhere without waiting for it to open first. */
export const history = {
  loadHeaders: () => getHistoryStore().then((s) => s.loadHeaders()),
  addSession: (session: Session) => write((s) => s.addSession(session)),
  clear: () =>
    write(async (s) => {
      await s.clear();
      // "Clear history" must really clear it: the old copy kept after the move (and any workouts waiting to be added
      // to the database) would otherwise survive for up to a month and could come back.
      for (const key of [SESSIONS_KEY, ARCHIVE_KEY, PENDING_KEYS.sessions, PENDING_KEYS.archive]) {
        await AsyncStorage.removeItem(key).catch(() => {});
      }
    }),
  importAll: (sessions: Session[], archive: ArchiveRow[]) => write((s) => s.importAll(sessions, archive)),
  exportAll: () => getHistoryStore().then((s) => s.exportAll()),
  exerciseSummaries: (limit: number): Promise<ExerciseChip[]> => getHistoryStore().then((s) => s.exerciseSummaries(limit)),
  exerciseHistory: (key: string, limit: number): Promise<ExerciseEntry[]> =>
    getHistoryStore().then((s) => s.exerciseHistory(key, limit)),
  exerciseTotals: (key: string): Promise<ExerciseTotals | null> => getHistoryStore().then((s) => s.exerciseTotals(key)),
  lastPerformances: (keys: string[]): Promise<Record<string, ExerciseEntry>> =>
    getHistoryStore().then((s) => s.lastPerformances(keys)),
  priorBests: (keys: string[]): Promise<Record<string, number>> => getHistoryStore().then((s) => s.priorBests(keys)),
  archivableCount: (cutoff: number) => getHistoryStore().then((s) => s.archivableCount(cutoff)),
  archiveBefore: (cutoff: number) => write((s) => s.archiveBefore(cutoff)),
};
