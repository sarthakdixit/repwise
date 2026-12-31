import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { reportStorageProblem } from './storage-health';

/**
 * Optional translation between the in-memory value and what is written to storage, so the saved form can be
 * much smaller than the working form. `decode` returns null for data it doesn't recognise.
 */
export type Codec<T> = {
  encode: (value: T) => unknown;
  decode: (raw: unknown) => T | null;
};

/**
 * useState that loads from and saves to AsyncStorage.
 *
 * Safety rules:
 * - It never writes before the first load has finished.
 * - If storage can't be READ at all, it doesn't write for the rest of the session. Otherwise the next save would
 *   replace data we simply failed to load with a nearly empty value.
 * - If something is stored but isn't understood, a copy is kept under `<key>.corrupt` before starting fresh.
 * - The value that was just loaded isn't written straight back (a wasted write of the whole history on every launch).
 */
export function usePersistentState<T>(key: string, initial: T, codec?: Codec<T>) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const writable = useRef(false);
  // The last value known to match storage, so only real changes are written.
  const persisted = useRef<T>(initial);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (cancelled) return;
        if (raw === null) {
          writable.current = true; // nothing saved yet: the first change will create it
          return;
        }
        try {
          const parsed: unknown = JSON.parse(raw);
          const decoded = codec ? codec.decode(parsed) : (parsed as T);
          if (decoded === null || decoded === undefined) throw new Error('Unrecognised data');
          persisted.current = decoded;
          setValue(decoded);
        } catch {
          // Keep what was there so it can be recovered, then carry on with a fresh value.
          AsyncStorage.setItem(`${key}.corrupt`, raw).catch(() => {});
        }
        writable.current = true;
      })
      .catch((error) => {
        // Storage couldn't be read. Stay read-only this session rather than risk overwriting good data, and say so,
        // because nothing changed in this session will be saved.
        reportStorageProblem(key, error);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [key, codec]);

  useEffect(() => {
    if (!writable.current || value === persisted.current) return;
    persisted.current = value;
    AsyncStorage.setItem(key, JSON.stringify(codec ? codec.encode(value) : value)).catch((error) => {
      // Most likely the phone's storage is full. Tell the user, so they can export a backup, instead of losing data quietly.
      reportStorageProblem(key, error);
    });
  }, [key, value, codec]);

  return [value, setValue, loaded] as const;
}
