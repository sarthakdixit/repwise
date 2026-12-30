import { reportError } from './crash-reporting';

/**
 * Saving to the phone can fail (most often because its storage is full) and the app used to swallow that silently,
 * so new data could be lost without anyone knowing. Failed saves are reported here instead, and the app shows a
 * message with an offer to export a backup.
 */
export type StorageProblem = {
  /** 'failed': a save didn't work. 'low': the phone is nearly out of space. */
  kind: 'failed' | 'low';
  /** What was being saved, for crash reports. */
  where: string;
};

type Listener = (problem: StorageProblem) => void;

const listeners = new Set<Listener>();
let pending: StorageProblem | null = null;

export function reportStorageProblem(where: string, error?: unknown, kind: StorageProblem['kind'] = 'failed'): void {
  if (error !== undefined) reportError(error);
  const problem: StorageProblem = { kind, where };
  if (listeners.size === 0) {
    // Nobody is listening yet (the app is still starting): keep it for the first listener.
    pending = problem;
    return;
  }
  listeners.forEach((l) => l(problem));
}

/** Calls `listener` for every problem, including one that happened before it subscribed. */
export function subscribeToStorageProblems(listener: Listener): () => void {
  listeners.add(listener);
  if (pending) {
    const problem = pending;
    pending = null;
    listener(problem);
  }
  return () => {
    listeners.delete(listener);
  };
}
