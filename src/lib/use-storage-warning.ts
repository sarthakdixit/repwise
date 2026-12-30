import { Paths } from 'expo-file-system';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { confirmAction } from './confirm';
import { reportStorageProblem, subscribeToStorageProblems, type StorageProblem } from './storage-health';
import { useBackup } from './use-backup';

/** Below this much free space (or this share of the phone's storage), saving is at risk. */
const LOW_BYTES = 200 * 1024 * 1024;
const LOW_SHARE = 0.05;

const MESSAGES: Record<StorageProblem['kind'], { title: string; message: string }> = {
  failed: {
    title: "Couldn't save your data",
    message: "Your phone's storage may be full. Export a backup now so nothing is lost, then free up some space.",
  },
  low: {
    title: 'Storage is almost full',
    message: 'Your phone is running low on space, so new workouts may fail to save. Export a backup now to be safe.',
  },
};

/**
 * Tells the user when saving fails or the phone is nearly out of space, and offers to export a backup.
 * Each kind of message is shown at most once per launch. Used once, at the top of the app.
 */
export function useStorageWarning() {
  const { exportAll } = useBackup();
  // `exportAll` is a new function each render; the listener below must always call the latest one.
  const exportRef = useRef(exportAll);
  useEffect(() => {
    exportRef.current = exportAll;
  });

  useEffect(() => {
    const shown = new Set<StorageProblem['kind']>();
    const unsubscribe = subscribeToStorageProblems((problem) => {
      if (shown.has(problem.kind)) return;
      shown.add(problem.kind);
      const { title, message } = MESSAGES[problem.kind];
      confirmAction(
        title,
        message,
        'Export backup',
        () => {
          exportRef.current().catch(() => {});
        },
        false,
      );
    });

    // Checked once at launch. A phone that is nearly full may still save today, but it's the moment to back up.
    if (Platform.OS !== 'web') {
      try {
        const free = Paths.availableDiskSpace;
        const total = Paths.totalDiskSpace;
        if (free < LOW_BYTES || (total > 0 && free / total < LOW_SHARE)) reportStorageProblem('disk space', undefined, 'low');
      } catch {
        // Free space can't be read on this device; saving failures are still reported when they happen.
      }
    }
    return unsubscribe;
  }, []);
}
