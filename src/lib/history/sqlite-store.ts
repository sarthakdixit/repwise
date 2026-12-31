import type { Session } from '../app-data';
import { topWeight, topSeconds, volumeOf, type ExerciseEntry } from '../stats';
import type { LoggedSet, LoggedWorkout } from '../types';
import type { ArchiveRow, Db, ExerciseChip, ExerciseTotals, HistoryStore } from './types';

/**
 * The workout history in SQLite. Three tables hold a workout (the workout, its exercises, their sets), so a screen can
 * ask for just what it shows. The set-by-set details are the part that grows; the small workout rows are all
 * the app keeps in memory.
 */

const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  routine_id TEXT,
  routine_name TEXT NOT NULL,
  finished_at INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  sets INTEGER NOT NULL,
  volume REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_finished ON sessions (finished_at);
CREATE TABLE IF NOT EXISTS session_workouts (
  id INTEGER PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  exercise_id TEXT,
  -- Copied from the workout, so "the latest times this exercise was done" is answered from one index.
  finished_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workouts_key_time ON session_workouts (key, finished_at DESC);
CREATE INDEX IF NOT EXISTS idx_workouts_session ON session_workouts (session_id);
-- Running totals per exercise for the workouts that still have details, kept up to date as workouts are added, so
-- "best ever" and "most done" never need to scan the history.
CREATE TABLE IF NOT EXISTS exercise_stats (
  key TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  exercise_id TEXT,
  count INTEGER NOT NULL,
  best_weight REAL NOT NULL,
  best_seconds REAL NOT NULL,
  best_reps REAL NOT NULL,
  last_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_sets (
  workout_id INTEGER NOT NULL REFERENCES session_workouts (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  reps REAL NOT NULL,
  weight REAL NOT NULL,
  seconds REAL,
  warmup INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workout_id, position)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS exercise_archive (
  key TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  exercise_id TEXT,
  count INTEGER NOT NULL,
  best_weight REAL NOT NULL,
  best_seconds REAL NOT NULL,
  best_reps REAL NOT NULL,
  last_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
`;

/** Rows per statement are capped so a statement never has more values than SQLite allows. */
const MAX_VARIABLES = 600;

type SetRow = { workout_id: number; reps: number; weight: number; seconds: number | null; warmup: number };

async function insertRows(db: Db, table: string, columns: string[], rows: unknown[][]): Promise<void> {
  const perStatement = Math.max(1, Math.floor(MAX_VARIABLES / columns.length));
  const group = `(${columns.map(() => '?').join(',')})`;
  for (let i = 0; i < rows.length; i += perStatement) {
    const chunk = rows.slice(i, i + perStatement);
    await db.runAsync(
      `INSERT INTO ${table} (${columns.join(',')}) VALUES ${chunk.map(() => group).join(',')}`,
      chunk.flat(),
    );
  }
}

/**
 * Adds workouts that aren't in the database yet (by id; repeats inside `sessions` count once). Many rows go in
 * per statement, because every call to the database costs a trip across the bridge. Call inside a transaction.
 */
async function insertSessions(db: Db, sessions: Session[]): Promise<number> {
  const unique = new Map<string, Session>();
  for (const s of sessions) if (!unique.has(s.id)) unique.set(s.id, s);

  const ids = [...unique.keys()];
  const existing = new Set<string>();
  for (let i = 0; i < ids.length; i += MAX_VARIABLES) {
    const chunk = ids.slice(i, i + MAX_VARIABLES);
    const rows = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM sessions WHERE id IN (${chunk.map(() => '?').join(',')})`,
      chunk,
    );
    for (const r of rows) existing.add(r.id);
  }
  const fresh = [...unique.values()].filter((s) => !existing.has(s.id));
  if (fresh.length === 0) return 0;

  const last = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(id) AS m FROM session_workouts');
  let nextWorkoutId = (last?.m ?? 0) + 1;

  const sessionRows: unknown[][] = [];
  const workoutRows: unknown[][] = [];
  const setRows: unknown[][] = [];
  const stats = new Map<string, StatsDelta>();
  for (const s of fresh) {
    sessionRows.push([s.id, s.routineId ?? null, s.routineName, s.finishedAt, s.durationSec, s.sets, s.volume]);
    (s.workouts ?? []).forEach((w, wi) => {
      const workoutId = nextWorkoutId++;
      workoutRows.push([workoutId, s.id, wi, w.key, w.name, w.exerciseId ?? null, s.finishedAt]);
      w.sets.forEach((set, si) => {
        setRows.push([workoutId, si, set.reps, set.weight, set.seconds ?? null, set.warmup ? 1 : 0]);
      });

      const prev = stats.get(w.key);
      stats.set(w.key, {
        name: prev && prev.name > w.name ? prev.name : w.name,
        exerciseId: w.exerciseId ?? prev?.exerciseId ?? null,
        count: (prev?.count ?? 0) + 1,
        bestWeight: Math.max(prev?.bestWeight ?? 0, topWeight(w.sets)),
        bestSeconds: Math.max(prev?.bestSeconds ?? 0, topSeconds(w.sets)),
        bestReps: Math.max(prev?.bestReps ?? 0, bestRepsOf(w.sets)),
        lastAt: Math.max(prev?.lastAt ?? 0, s.finishedAt),
      });
    });
  }
  await insertRows(db, 'sessions', ['id', 'routine_id', 'routine_name', 'finished_at', 'duration_sec', 'sets', 'volume'], sessionRows);
  await insertRows(db, 'session_workouts', ['id', 'session_id', 'position', 'key', 'name', 'exercise_id', 'finished_at'], workoutRows);
  await insertRows(db, 'session_sets', ['workout_id', 'position', 'reps', 'weight', 'seconds', 'warmup'], setRows);

  for (const [key, d] of stats) {
    await db.runAsync(
      `INSERT INTO exercise_stats (key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET
         name = MAX(exercise_stats.name, excluded.name),
         exercise_id = COALESCE(excluded.exercise_id, exercise_stats.exercise_id),
         count = exercise_stats.count + excluded.count,
         best_weight = MAX(exercise_stats.best_weight, excluded.best_weight),
         best_seconds = MAX(exercise_stats.best_seconds, excluded.best_seconds),
         best_reps = MAX(exercise_stats.best_reps, excluded.best_reps),
         last_at = MAX(exercise_stats.last_at, excluded.last_at)`,
      [key, d.name, d.exerciseId, d.count, d.bestWeight, d.bestSeconds, d.bestReps, d.lastAt],
    );
  }
  return fresh.length;
}

type StatsDelta = {
  name: string;
  exerciseId: string | null;
  count: number;
  bestWeight: number;
  bestSeconds: number;
  bestReps: number;
  lastAt: number;
};

/** The most reps in one working set. */
function bestRepsOf(sets: LoggedSet[]): number {
  return sets.reduce((best, s) => (s.warmup ? best : Math.max(best, s.reps)), 0);
}

/** Works the running totals out again from the workouts that still have details (after some were archived). */
async function rebuildStats(db: Db): Promise<void> {
  await db.execAsync('DELETE FROM exercise_stats');
  await db.execAsync(`
    INSERT INTO exercise_stats (key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at)
    SELECT w.key, MAX(w.name), MAX(w.exercise_id), COUNT(DISTINCT w.id),
           COALESCE(MAX(CASE WHEN st.warmup = 0 AND st.reps > 0 THEN st.weight END), 0),
           COALESCE(MAX(CASE WHEN st.warmup = 0 THEN st.seconds END), 0),
           COALESCE(MAX(CASE WHEN st.warmup = 0 THEN st.reps END), 0),
           MAX(w.finished_at)
    FROM session_workouts w LEFT JOIN session_sets st ON st.workout_id = w.id
    GROUP BY w.key`);
}

const toLoggedSet = (r: SetRow): LoggedSet => ({
  reps: r.reps,
  weight: r.weight,
  ...(r.warmup ? { warmup: true } : {}),
  ...(r.seconds !== null ? { seconds: r.seconds } : {}),
});

function entryFrom(sessionId: string, at: number, sets: LoggedSet[]): ExerciseEntry {
  return {
    sessionId,
    at,
    sets,
    top: topWeight(sets),
    topTime: topSeconds(sets),
    volume: volumeOf(sets),
  };
}

class SqliteHistoryStore implements HistoryStore {
  readonly kind = 'sqlite' as const;

  constructor(private readonly db: Db) {}

  async loadHeaders(): Promise<Session[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      routine_id: string | null;
      routine_name: string;
      finished_at: number;
      duration_sec: number;
      sets: number;
      volume: number;
    }>('SELECT id, routine_id, routine_name, finished_at, duration_sec, sets, volume FROM sessions ORDER BY finished_at DESC');
    return rows.map((r) => ({
      id: r.id,
      ...(r.routine_id ? { routineId: r.routine_id } : {}),
      routineName: r.routine_name,
      finishedAt: r.finished_at,
      durationSec: r.duration_sec,
      sets: r.sets,
      volume: r.volume,
    }));
  }

  async addSession(session: Session): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await insertSessions(this.db, [session]);
    });
  }

  async clear(): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.execAsync(
        'DELETE FROM session_sets; DELETE FROM session_workouts; DELETE FROM sessions; DELETE FROM exercise_stats; DELETE FROM exercise_archive;',
      );
    });
  }

  async importAll(sessions: Session[], archive: ArchiveRow[]): Promise<number> {
    let added = 0;
    await this.db.withTransactionAsync(async () => {
      added = await insertSessions(this.db, sessions);
      // Importing the same file twice must not count its archived workouts twice, so the larger figure wins.
      for (const r of archive) {
        await this.db.runAsync(
          `INSERT INTO exercise_archive (key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET
             count = MAX(exercise_archive.count, excluded.count),
             best_weight = MAX(exercise_archive.best_weight, excluded.best_weight),
             best_seconds = MAX(exercise_archive.best_seconds, excluded.best_seconds),
             best_reps = MAX(exercise_archive.best_reps, excluded.best_reps),
             last_at = MAX(exercise_archive.last_at, excluded.last_at)`,
          [r.key, r.name, r.exerciseId ?? null, r.count, r.bestWeight, r.bestSeconds, r.bestReps, r.lastAt],
        );
      }
    });
    return added;
  }

  async exportAll(): Promise<{ sessions: Session[]; archive: ArchiveRow[] }> {
    const headers = await this.loadHeaders();
    const workouts = await this.db.getAllAsync<{
      id: number;
      session_id: string;
      key: string;
      name: string;
      exercise_id: string | null;
    }>('SELECT id, session_id, key, name, exercise_id FROM session_workouts ORDER BY session_id, position');
    const sets = await this.db.getAllAsync<SetRow>(
      'SELECT workout_id, reps, weight, seconds, warmup FROM session_sets ORDER BY workout_id, position',
    );

    const setsByWorkout = new Map<number, LoggedSet[]>();
    for (const r of sets) {
      const list = setsByWorkout.get(r.workout_id);
      if (list) list.push(toLoggedSet(r));
      else setsByWorkout.set(r.workout_id, [toLoggedSet(r)]);
    }
    const workoutsBySession = new Map<string, LoggedWorkout[]>();
    for (const w of workouts) {
      const logged: LoggedWorkout = {
        key: w.key,
        name: w.name,
        ...(w.exercise_id ? { exerciseId: w.exercise_id } : {}),
        sets: setsByWorkout.get(w.id) ?? [],
      };
      const list = workoutsBySession.get(w.session_id);
      if (list) list.push(logged);
      else workoutsBySession.set(w.session_id, [logged]);
    }
    const sessions = headers.map((h) => {
      const w = workoutsBySession.get(h.id);
      return w ? { ...h, workouts: w } : h;
    });

    const archiveRows = await this.db.getAllAsync<{
      key: string;
      name: string;
      exercise_id: string | null;
      count: number;
      best_weight: number;
      best_seconds: number;
      best_reps: number;
      last_at: number;
    }>('SELECT key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at FROM exercise_archive ORDER BY key');
    const archive = archiveRows.map((r) => ({
      key: r.key,
      name: r.name,
      ...(r.exercise_id ? { exerciseId: r.exercise_id } : {}),
      count: r.count,
      bestWeight: r.best_weight,
      bestSeconds: r.best_seconds,
      bestReps: r.best_reps,
      lastAt: r.last_at,
    }));
    return { sessions, archive };
  }

  async exerciseSummaries(limit: number): Promise<ExerciseChip[]> {
    const rows = await this.db.getAllAsync<{
      key: string;
      name: string;
      exerciseId: string | null;
      count: number;
      lastAt: number;
    }>(
      // Only exercises that still have details (a chip with nothing to chart is no use); archived work still counts
      // towards how often it was done.
      `SELECT s.key AS key, s.name AS name, s.exercise_id AS exerciseId,
              s.count + COALESCE(a.count, 0) AS count, MAX(s.last_at, COALESCE(a.last_at, 0)) AS lastAt
       FROM exercise_stats s LEFT JOIN exercise_archive a ON a.key = s.key
       ORDER BY count DESC, lastAt DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({
      key: r.key,
      name: r.name,
      ...(r.exerciseId ? { exerciseId: r.exerciseId } : {}),
      count: r.count,
      lastAt: r.lastAt,
    }));
  }

  async exerciseHistory(key: string, limit: number): Promise<ExerciseEntry[]> {
    const rows = await this.db.getAllAsync<{ wid: number; sid: string; at: number }>(
      `SELECT id AS wid, session_id AS sid, finished_at AS at
       FROM session_workouts
       WHERE key = ?
       ORDER BY finished_at DESC, id DESC
       LIMIT ?`,
      [key, limit],
    );
    return this.entriesFor(rows);
  }

  /** Reads the sets of the given workout rows (newest first) and returns their entries, oldest first. */
  private async entriesFor(rows: { wid: number; sid: string; at: number }[]): Promise<ExerciseEntry[]> {
    if (rows.length === 0) return [];
    const sets = await this.db.getAllAsync<SetRow>(
      `SELECT workout_id, reps, weight, seconds, warmup FROM session_sets
       WHERE workout_id IN (${rows.map(() => '?').join(',')}) ORDER BY workout_id, position`,
      rows.map((r) => r.wid),
    );
    const byWorkout = new Map<number, LoggedSet[]>();
    for (const r of sets) {
      const list = byWorkout.get(r.workout_id);
      if (list) list.push(toLoggedSet(r));
      else byWorkout.set(r.workout_id, [toLoggedSet(r)]);
    }
    return rows.map((r) => entryFrom(r.sid, r.at, byWorkout.get(r.wid) ?? [])).reverse();
  }

  /** The totals for these exercises: the running totals of workouts with details plus the archive. One keyed lookup each. */
  private async totalsFor(keys: string[]): Promise<Map<string, ExerciseTotals>> {
    const out = new Map<string, ExerciseTotals>();
    if (keys.length === 0) return out;
    const marks = keys.map(() => '?').join(',');
    type Row = {
      key: string;
      name: string;
      exercise_id: string | null;
      count: number;
      best_weight: number;
      best_seconds: number;
      best_reps: number;
      last_at: number;
    };
    const columns = 'key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at';
    const detail = await this.db.getAllAsync<Row>(`SELECT ${columns} FROM exercise_stats WHERE key IN (${marks})`, keys);
    const archived = await this.db.getAllAsync<Row>(`SELECT ${columns} FROM exercise_archive WHERE key IN (${marks})`, keys);
    const archivedByKey = new Map(archived.map((r) => [r.key, r]));
    const detailByKey = new Map(detail.map((r) => [r.key, r]));
    for (const key of keys) {
      const d = detailByKey.get(key);
      const a = archivedByKey.get(key);
      if (!d && !a) continue;
      const exerciseId = d?.exercise_id ?? a?.exercise_id ?? undefined;
      out.set(key, {
        name: d?.name ?? a?.name ?? key,
        ...(exerciseId ? { exerciseId } : {}),
        count: (d?.count ?? 0) + (a?.count ?? 0),
        bestWeight: Math.max(d?.best_weight ?? 0, a?.best_weight ?? 0),
        bestSeconds: Math.max(d?.best_seconds ?? 0, a?.best_seconds ?? 0),
        bestReps: Math.max(d?.best_reps ?? 0, a?.best_reps ?? 0),
        lastAt: Math.max(d?.last_at ?? 0, a?.last_at ?? 0),
      });
    }
    return out;
  }

  async exerciseTotals(key: string): Promise<ExerciseTotals | null> {
    return (await this.totalsFor([key])).get(key) ?? null;
  }

  async lastPerformances(keys: string[]): Promise<Record<string, ExerciseEntry>> {
    const unique = [...new Set(keys)];
    if (unique.length === 0) return {};
    // The latest workout of each exercise, found with one query (each part reads one index entry).
    const parts = unique.map(
      () =>
        `SELECT * FROM (SELECT key, id AS wid, session_id AS sid, finished_at AS at FROM session_workouts
                        WHERE key = ? ORDER BY finished_at DESC, id DESC LIMIT 1)`,
    );
    const rows = await this.db.getAllAsync<{ key: string; wid: number; sid: string; at: number }>(parts.join(' UNION ALL '), unique);
    const entries = await this.entriesFor(rows);
    // `entriesFor` returns them in reverse order of `rows`.
    const out: Record<string, ExerciseEntry> = {};
    [...rows].reverse().forEach((r, i) => {
      out[r.key] = entries[i];
    });
    return out;
  }

  async priorBests(keys: string[]): Promise<Record<string, number>> {
    const unique = [...new Set(keys)];
    const totals = await this.totalsFor(unique);
    const out: Record<string, number> = {};
    for (const key of unique) out[key] = totals.get(key)?.bestWeight ?? 0;
    return out;
  }

  async archivableCount(cutoff: number): Promise<number> {
    const row = await this.db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions s
       WHERE s.finished_at < ? AND EXISTS (SELECT 1 FROM session_workouts w WHERE w.session_id = s.id)`,
      [cutoff],
    );
    return row?.n ?? 0;
  }

  async archiveBefore(cutoff: number): Promise<number> {
    let archived = 0;
    await this.db.withTransactionAsync(async () => {
      const count = await this.archivableCount(cutoff);
      if (count === 0) return;
      archived = count;
      await this.db.runAsync(
        `INSERT INTO exercise_archive (key, name, exercise_id, count, best_weight, best_seconds, best_reps, last_at)
         SELECT w.key, MAX(w.name), MAX(w.exercise_id), COUNT(*),
                COALESCE(MAX(b.bw), 0), COALESCE(MAX(b.bs), 0), COALESCE(MAX(b.br), 0), MAX(s.finished_at)
         FROM session_workouts w
         JOIN sessions s ON s.id = w.session_id
         LEFT JOIN (
           SELECT workout_id,
                  MAX(CASE WHEN warmup = 0 AND reps > 0 THEN weight END) AS bw,
                  MAX(CASE WHEN warmup = 0 THEN seconds END) AS bs,
                  MAX(CASE WHEN warmup = 0 THEN reps END) AS br
           FROM session_sets GROUP BY workout_id
         ) b ON b.workout_id = w.id
         WHERE w.finished_at < ?
         GROUP BY w.key
         ON CONFLICT (key) DO UPDATE SET
           count = exercise_archive.count + excluded.count,
           best_weight = MAX(exercise_archive.best_weight, excluded.best_weight),
           best_seconds = MAX(exercise_archive.best_seconds, excluded.best_seconds),
           best_reps = MAX(exercise_archive.best_reps, excluded.best_reps),
           last_at = MAX(exercise_archive.last_at, excluded.last_at)`,
        [cutoff],
      );
      await this.db.runAsync(
        `DELETE FROM session_sets WHERE workout_id IN (
           SELECT w.id FROM session_workouts w JOIN sessions s ON s.id = w.session_id WHERE s.finished_at < ?)`,
        [cutoff],
      );
      await this.db.runAsync(
        'DELETE FROM session_workouts WHERE session_id IN (SELECT id FROM sessions WHERE finished_at < ?)',
        [cutoff],
      );
      // Those workouts' numbers now live in the archive, so the running totals are worked out again from what is left.
      await rebuildStats(this.db);
    });
    if (archived > 0) {
      try {
        // Hand the freed space back to the phone.
        await this.db.execAsync('VACUUM');
      } catch {
        // The data is archived either way; the file just stays the same size until the next vacuum.
      }
    }
    return archived;
  }
}

export type OpenResult = { store: HistoryStore; migrated: number };

/**
 * Sets the database up (creating the tables the first time) and, once, moves the history saved by earlier versions
 * of the app into it. The move is a single all-or-nothing step that checks the counts before it is recorded; if
 * anything is off it is undone and the next launch tries again. The old copy is never touched here.
 *
 * `readLegacy` returns the old history, null if there is none, and throws if it can't be read.
 */
export async function openSqliteStore(db: Db, readLegacy: () => Promise<Session[] | null>): Promise<OpenResult> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
    });
    await db.execAsync('PRAGMA user_version = 1');
  }

  let migrated = 0;
  const done = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'legacy_migrated'");
  if (!done) {
    const legacy = await readLegacy();
    await db.withTransactionAsync(async () => {
      if (legacy && legacy.length > 0) {
        const expectedSessions = new Set(legacy.map((s) => s.id)).size;
        const expectedWorkouts = legacy.reduce((n, s, i, all) => {
          // Repeated ids are inserted once, the first time they appear.
          if (all.findIndex((x) => x.id === s.id) !== i) return n;
          return n + (s.workouts?.length ?? 0);
        }, 0);
        migrated = await insertSessions(db, legacy);
        const sessionCount = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM sessions'))?.n ?? 0;
        const workoutCount = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM session_workouts'))?.n ?? 0;
        if (migrated !== expectedSessions || sessionCount !== expectedSessions || workoutCount !== expectedWorkouts) {
          throw new Error(
            `History move check failed: ${sessionCount}/${expectedSessions} workouts, ${workoutCount}/${expectedWorkouts} exercises`,
          );
        }
      }
      await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_migrated', ?)", [String(Date.now())]);
    });
  }
  return { store: new SqliteHistoryStore(db), migrated };
}

/** When the old copy of the history was moved (ms), or null if it hasn't been. */
export async function legacyMigratedAt(db: Db): Promise<number | null> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'legacy_migrated'");
  return row ? Number(row.value) : null;
}
