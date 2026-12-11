import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useAppData } from '@/lib/app-data';
import { colors, radius, space } from '@/lib/theme';

const MIN_SPINNER_MS = 600;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Manual "read Health Connect now" control. Lives on the User tab. */
export function HealthSyncCard() {
  const { healthStatus, healthSyncedAt, connectHealth, refreshHealth } = useAppData();
  const [syncing, setSyncing] = useState(false);

  const sync = async () => {
    setSyncing(true);
    try {
      // If access was never granted, syncing asks for it; otherwise it just re-reads the data.
      const work = healthStatus === 'needs-permission' ? connectHealth() : refreshHealth();
      // Hold the "Syncing…" label briefly so a fast read still gives visible feedback.
      await Promise.all([work, wait(MIN_SPINNER_MS)]);
    } finally {
      setSyncing(false);
    }
  };

  // Expo Go never includes the Health Connect module, so syncing can't work there (a real build can).
  const cannotSync = healthStatus === 'needs-dev-build';

  let status: string;
  if (cannotSync) {
    status = 'Needs a development build';
  } else if (healthStatus === 'connected' && healthSyncedAt) {
    status = `Synced ${new Date(healthSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  } else if (healthStatus === 'needs-permission') {
    status = 'Not connected';
  } else if (healthStatus === 'error') {
    status = 'Sync failed';
  } else {
    status = 'Unavailable';
  }

  return (
    <View style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.title}>Health Connect</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {syncing ? 'Syncing…' : status}
        </Text>
      </View>
      <Button
        label={syncing ? 'Syncing…' : 'Sync now'}
        variant="secondary"
        disabled={syncing || cannotSync}
        onPress={sync}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  text: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  status: { color: colors.muted, fontSize: 13 },
});
