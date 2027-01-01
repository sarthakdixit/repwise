import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useAppData } from '@/lib/app-data';
import { confirmAction } from '@/lib/confirm';
import { history } from '@/lib/history';
import { colors, radius, space } from '@/lib/theme';
import { useBackup } from '@/lib/use-backup';

/** Workouts older than this are offered for archiving. */
const ARCHIVE_AFTER_MS = 2 * 365 * 24 * 60 * 60 * 1000;

function plural(n: number): string {
  return `${n} ${n === 1 ? 'workout' : 'workouts'}`;
}

/**
 * Folds the set-by-set details of workouts older than two years into a short total per exercise (how many times,
 * best weight, last date), which shrinks the history a lot. Every workout still counts, and records and charts keep
 * working. Hidden until there is something old enough to archive. A backup is made first.
 */
export function ArchiveCard() {
  const { sessions, refreshSessions } = useAppData();
  const { exportAll } = useBackup();
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    history
      .archivableCount(Date.now() - ARCHIVE_AFTER_MS)
      .then((n) => {
        if (!cancelled) setCount(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessions]);

  const archive = async () => {
    setBusy(true);
    try {
      const archived = await history.archiveBefore(Date.now() - ARCHIVE_AFTER_MS);
      await refreshSessions();
      setCount(0);
      setMessage({ text: `Archived ${plural(archived)}.`, error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Something went wrong.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setBusy(true);
    setMessage(null);
    try {
      // The details can only come back from a backup, so one is made first.
      const result = await exportAll();
      if (result === 'unavailable') {
        setMessage({ text: "A backup can't be made on this device, so nothing was archived.", error: true });
        return;
      }
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'The backup failed, so nothing was archived.', error: true });
      return;
    } finally {
      setBusy(false);
    }
    // The share sheet can be closed without saving anything, and the app can't tell, so it asks.
    confirmAction(
      'Did you save the backup?',
      `Totals stay, but the set-by-set details of ${plural(count)} older than 2 years are removed. They can only come back from the backup file: clear your history, then import it. Only archive if the backup is saved.`,
      'Archive',
      archive,
    );
  };

  if (count === 0 && !message) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Archive</Text>
      {count > 0 && (
        <>
          <Text style={styles.hint}>
            {plural(count)} older than 2 years. Archiving keeps your totals and records and frees up space.
          </Text>
          <Button
            label={busy ? 'Working…' : 'Back up and archive'}
            variant="secondary"
            disabled={busy}
            onPress={start}
          />
        </>
      )}
      {message && (
        <Text style={[styles.message, message.error && { color: colors.danger }]} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  message: { color: colors.success, fontSize: 13, lineHeight: 18 },
});
