import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors, radius, space } from '@/lib/theme';
import { useBackup, type ImportSummary } from '@/lib/use-backup';

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function describe(s: ImportSummary): string {
  const parts: string[] = [];
  if (s.routines) parts.push(plural(s.routines, 'routine', 'routines'));
  if (s.plans) parts.push(plural(s.plans, 'plan', 'plans'));
  if (s.workouts) parts.push(plural(s.workouts, 'workout', 'workouts'));
  if (s.weights) parts.push(plural(s.weights, 'weight entry', 'weight entries'));
  const added = parts.length ? `Added ${parts.join(', ')}` : 'Nothing new to add';
  return s.skipped ? `${added}. ${plural(s.skipped, 'damaged item', 'damaged items')} skipped.` : `${added}.`;
}

/** Export all your data to a JSON file, or import one back. Importing adds to what's already here. */
export function BackupCard() {
  const { exportAll, importFromFile } = useBackup();
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const run = async (kind: 'export' | 'import') => {
    setBusy(kind);
    setMessage(null);
    try {
      if (kind === 'export') {
        const result = await exportAll();
        if (result === 'downloaded') setMessage({ text: 'Backup downloaded.', error: false });
        else if (result === 'unavailable') setMessage({ text: "Sharing isn't available on this device.", error: true });
      } else {
        const summary = await importFromFile();
        if (summary) setMessage({ text: describe(summary), error: false });
      }
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Something went wrong.', error: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Backup</Text>
      <View style={styles.row}>
        <Button
          label={busy === 'export' ? 'Exporting…' : 'Export data'}
          variant="secondary"
          disabled={busy !== null}
          onPress={() => run('export')}
          style={{ flex: 1 }}
        />
        <Button
          label={busy === 'import' ? 'Importing…' : 'Import data'}
          variant="secondary"
          disabled={busy !== null}
          onPress={() => run('import')}
          style={{ flex: 1 }}
        />
      </View>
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
  row: { flexDirection: 'row', gap: space.md },
  message: { color: colors.success, fontSize: 13, lineHeight: 18 },
});
