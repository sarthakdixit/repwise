import { useAppData } from './app-data';
import { backupFileName, buildBackup, parseBackup } from './backup';
import { exportBackupFile, pickBackupText, type ExportResult } from './backup-io';
import { useRoutines } from './routines-store';
import { useSchedule } from './schedule-store';

export type ImportSummary = {
  routines: number;
  plans: number;
  workouts: number;
  weights: number;
  /** Entries in the file that were damaged and left out. */
  skipped: number;
};

/** Export everything the user has recorded to one JSON file, and merge such a file back in. */
export function useBackup() {
  const app = useAppData();
  const { routines, importRoutines } = useRoutines();
  const schedule = useSchedule();

  const exportAll = (): Promise<ExportResult> => {
    const backup = buildBackup({
      profile: app.profile,
      routines,
      schedule: schedule.entries,
      sessions: app.sessions,
      bodyWeights: app.bodyWeights,
    });
    return exportBackupFile(JSON.stringify(backup, null, 2), backupFileName());
  };

  /**
   * Merges backup text in: anything already here is kept, and items with the same id are skipped.
   * Throws an Error with a readable message if the text isn't a usable Repwise backup.
   */
  const importFromText = (text: string): ImportSummary => {
    const parsed = parseBackup(text);

    const routinesAdded = importRoutines(parsed.routines);
    const plansAdded = schedule.importEntries(parsed.schedule);
    const added = app.importAppData({
      profile: parsed.profile,
      sessions: parsed.sessions,
      bodyWeights: parsed.bodyWeights,
    });
    return {
      routines: routinesAdded,
      plans: plansAdded,
      workouts: added.sessions,
      weights: added.bodyWeights,
      skipped: parsed.skipped,
    };
  };

  /** Lets the user pick a backup file and imports it. Returns null if the picker was cancelled. */
  const importFromFile = async (): Promise<ImportSummary | null> => {
    const text = await pickBackupText();
    return text === null ? null : importFromText(text);
  };

  return { exportAll, importFromFile, importFromText };
}
