import type { Session } from '../app-data';
import { topSeconds, topWeight, volumeOf, workSets, type ExerciseEntry } from '../stats';
import { reportStorageProblem } from '../storage-health';
import type { LoggedSet } from '../types';
import type { ArchiveRow, ExerciseChip, ExerciseTotals, HistoryStore, KeyValue } from './types';

/** How the whole history is turned into stored text and back (the compact form from session-codec). */
export type SessionsCodec = {
  encode: (sessions: Session[]) => unknown;
  decode: (raw: unknown) => Session[] | null;
};

export const SESSIONS_KEY = 'gym_hop.sessions.v1';
export const ARCHIVE_KEY = 'gym_hop.archive.v1';

/** Where a memory store keeps its text. The defaults are where the app has always kept its history. */
export type StoreKeys = { sessions: string; archive: string };
const DEFAULT_KEYS: StoreKeys = { sessions: SESSIONS_KEY, archive: ARCHIVE_KEY };

/** The most reps in one working set. */
function bestRepsOf(sets: LoggedSet[]): number {
  return workSets(sets).reduce((best, s) => Math.max(best, s.reps), 0);
}

const withoutDetails = (s: Session): Session => {
  const { workouts: _workouts, ...header } = s;
  void _workouts;
  return header;
};

/**
 * The whole history held in memory and saved as one block of text. This is how the app stored its history before
 * SQLite, so it is what runs on the web and what takes over if the database can't be opened.
 */
export class MemoryHistoryStore implements HistoryStore {
  readonly kind = 'memory' as const;

  private sessions: Session[] = [];
  private archive = new Map<string, ArchiveRow>();
  /** Set when saved data couldn't be read: nothing is written then, so good data is never replaced by an empty list. */
  private readOnly = false;

  constructor(
    private readonly kv: KeyValue,
    private readonly codec: SessionsCodec,
    private readonly keys: StoreKeys = DEFAULT_KEYS,
  ) {}

  /** Reads what was saved. Safe to call once, before anything else. */
  async load(): Promise<void> {
    let rawSessions: string | null = null;
    let rawArchive: string | null = null;
    try {
      rawSessions = await this.kv.getItem(this.keys.sessions);
      rawArchive = await this.kv.getItem(this.keys.archive);
    } catch (error) {
      // Nothing can be saved this session (writing now could replace good data that just couldn't be read), so say so.
      this.readOnly = true;
      reportStorageProblem('history', error);
      return;
    }
    if (rawSessions !== null) {
      try {
        const decoded = this.codec.decode(JSON.parse(rawSessions));
        if (!decoded) throw new Error('Unrecognised data');
        this.sessions = decoded;
      } catch {
        // Keep what was there so it can be recovered, then carry on with an empty history.
        this.kv.setItem(`${this.keys.sessions}.corrupt`, rawSessions).catch(() => {});
      }
    }
    if (rawArchive !== null) {
      try {
        for (const r of JSON.parse(rawArchive) as ArchiveRow[]) this.archive.set(r.key, r);
      } catch {
        this.kv.setItem(`${this.keys.archive}.corrupt`, rawArchive).catch(() => {});
      }
    }
  }

  private async save(): Promise<void> {
    if (this.readOnly) return;
    await this.kv.setItem(this.keys.sessions, JSON.stringify(this.codec.encode(this.sessions)));
    await this.kv.setItem(this.keys.archive, JSON.stringify([...this.archive.values()]));
  }

  async loadHeaders(): Promise<Session[]> {
    return this.sessions.map(withoutDetails);
  }

  async addSession(session: Session): Promise<void> {
    this.sessions = [session, ...this.sessions];
    await this.save();
  }

  async clear(): Promise<void> {
    this.sessions = [];
    this.archive.clear();
    await this.save();
  }

  async importAll(sessions: Session[], archive: ArchiveRow[]): Promise<number> {
    const have = new Set(this.sessions.map((s) => s.id));
    const fresh: Session[] = [];
    for (const s of sessions) {
      if (have.has(s.id)) continue;
      have.add(s.id);
      fresh.push(s);
    }
    if (fresh.length > 0) this.sessions = [...this.sessions, ...fresh].sort((a, b) => b.finishedAt - a.finishedAt);
    for (const r of archive) {
      const mine = this.archive.get(r.key);
      this.archive.set(
        r.key,
        mine
          ? {
              ...mine,
              count: Math.max(mine.count, r.count),
              bestWeight: Math.max(mine.bestWeight, r.bestWeight),
              bestSeconds: Math.max(mine.bestSeconds, r.bestSeconds),
              bestReps: Math.max(mine.bestReps, r.bestReps),
              lastAt: Math.max(mine.lastAt, r.lastAt),
            }
          : r,
      );
    }
    if (fresh.length > 0 || archive.length > 0) await this.save();
    return fresh.length;
  }

  async exportAll(): Promise<{ sessions: Session[]; archive: ArchiveRow[] }> {
    return {
      sessions: this.sessions,
      archive: [...this.archive.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
    };
  }

  /** The most-done exercises that still have set-by-set details to show (archived work counts towards the ranking). */
  async exerciseSummaries(limit: number): Promise<ExerciseChip[]> {
    const detailed = new Map<string, ExerciseChip>();
    // Every time an exercise was done counts, even twice in one workout (the database counts it that way too).
    for (const s of this.sessions) {
      for (const w of s.workouts ?? []) {
        const prev = detailed.get(w.key);
        const id = w.exerciseId ?? prev?.exerciseId;
        detailed.set(w.key, {
          key: w.key,
          name: prev && prev.name > w.name ? prev.name : w.name,
          ...(id ? { exerciseId: id } : {}),
          count: (prev?.count ?? 0) + 1,
          lastAt: Math.max(prev?.lastAt ?? 0, s.finishedAt),
        });
      }
    }
    const chips = [...detailed.values()].map((c) => {
      const archived = this.archive.get(c.key);
      return archived ? { ...c, count: c.count + archived.count, lastAt: Math.max(c.lastAt, archived.lastAt) } : c;
    });
    return chips.sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, limit);
  }

  /** Every time an exercise was done, oldest first (one entry per block, so doing it twice in a workout gives two). */
  private entriesFor(key: string): ExerciseEntry[] {
    const out: ExerciseEntry[] = [];
    for (let i = this.sessions.length - 1; i >= 0; i--) {
      const s = this.sessions[i];
      for (const w of s.workouts ?? []) {
        if (w.key !== key) continue;
        out.push({
          sessionId: s.id,
          at: s.finishedAt,
          sets: w.sets,
          top: topWeight(w.sets),
          topTime: topSeconds(w.sets),
          volume: volumeOf(w.sets),
        });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }

  async exerciseHistory(key: string, limit: number): Promise<ExerciseEntry[]> {
    return this.entriesFor(key).slice(-limit);
  }

  async exerciseTotals(key: string): Promise<ExerciseTotals | null> {
    let count = 0;
    let lastAt = 0;
    let bestWeight = 0;
    let bestSeconds = 0;
    let bestReps = 0;
    let name: string | undefined;
    let exerciseId: string | undefined;
    for (const s of this.sessions) {
      for (const w of s.workouts ?? []) {
        if (w.key !== key) continue;
        count += 1;
        lastAt = Math.max(lastAt, s.finishedAt);
        bestWeight = Math.max(bestWeight, topWeight(w.sets));
        bestSeconds = Math.max(bestSeconds, topSeconds(w.sets));
        bestReps = Math.max(bestReps, bestRepsOf(w.sets));
        name = name === undefined || w.name > name ? w.name : name;
        exerciseId = w.exerciseId ?? exerciseId;
      }
    }
    const archived = this.archive.get(key);
    if (count === 0 && !archived) return null;
    return {
      name: name ?? archived?.name ?? key,
      ...((exerciseId ?? archived?.exerciseId) ? { exerciseId: exerciseId ?? archived?.exerciseId } : {}),
      count: count + (archived?.count ?? 0),
      bestWeight: Math.max(bestWeight, archived?.bestWeight ?? 0),
      bestSeconds: Math.max(bestSeconds, archived?.bestSeconds ?? 0),
      bestReps: Math.max(bestReps, archived?.bestReps ?? 0),
      lastAt: Math.max(lastAt, archived?.lastAt ?? 0),
    };
  }

  async lastPerformances(keys: string[]): Promise<Record<string, ExerciseEntry>> {
    const out: Record<string, ExerciseEntry> = {};
    for (const key of new Set(keys)) {
      const last = this.entriesFor(key).at(-1);
      if (last) out[key] = last;
    }
    return out;
  }

  async priorBests(keys: string[]): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const key of new Set(keys)) out[key] = (await this.exerciseTotals(key))?.bestWeight ?? 0;
    return out;
  }

  async archivableCount(cutoff: number): Promise<number> {
    return this.sessions.filter((s) => s.finishedAt < cutoff && (s.workouts?.length ?? 0) > 0).length;
  }

  async archiveBefore(cutoff: number): Promise<number> {
    let archived = 0;
    this.sessions = this.sessions.map((s) => {
      if (s.finishedAt >= cutoff || !s.workouts || s.workouts.length === 0) return s;
      archived += 1;
      for (const w of s.workouts) {
        const mine = this.archive.get(w.key);
        this.archive.set(w.key, {
          key: w.key,
          name: mine?.name ?? w.name,
          ...((w.exerciseId ?? mine?.exerciseId) ? { exerciseId: w.exerciseId ?? mine?.exerciseId } : {}),
          count: (mine?.count ?? 0) + 1,
          bestWeight: Math.max(mine?.bestWeight ?? 0, topWeight(w.sets)),
          bestSeconds: Math.max(mine?.bestSeconds ?? 0, topSeconds(w.sets)),
          bestReps: Math.max(mine?.bestReps ?? 0, bestRepsOf(w.sets)),
          lastAt: Math.max(mine?.lastAt ?? 0, s.finishedAt),
        });
      }
      return withoutDetails(s);
    });
    if (archived > 0) await this.save();
    return archived;
  }
}
