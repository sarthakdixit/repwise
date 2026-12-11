import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { ProgressBar } from '@/components/ProgressBar';
import { useAppData } from '@/lib/app-data';
import { openHealthConnectInStore, openHealthSettings } from '@/lib/health';
import { colors, radius, space } from '@/lib/theme';

function kcal(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : Math.round(value).toLocaleString();
}

/**
 * Today's steps and calories burned, from Google Health Connect.
 * Home only shows this card where that data can exist (see `showHealth` there).
 */
export function HealthCard() {
  const { healthStatus, healthToday, profile, connectHealth, refreshHealth } = useAppData();
  const steps = healthToday?.steps ?? 0;
  const goal = profile.stepGoal;

  return (
    <View style={styles.card}>
      {/* Re-keyed on status so the content fades in whenever the state changes. */}
      <FadeInView key={healthStatus} distance={8} duration={350} style={styles.body}>
        {healthStatus === 'connected' && (
          <>
            <View style={styles.row}>
              <Text style={styles.bigNumber} accessibilityLabel={`${steps} steps today`} maxFontSizeMultiplier={1.2}>
                {healthToday?.steps === null ? '—' : steps.toLocaleString()}
              </Text>
              <Text style={styles.muted}>steps{goal > 0 ? ` / ${goal.toLocaleString()}` : ''}</Text>
            </View>
            {goal > 0 && <ProgressBar progress={steps / goal} />}
            <View style={styles.tiles}>
              <Tile label="Active" value={`${kcal(healthToday?.activeKcal)} kcal`} />
              <Tile label="Total" value={`${kcal(healthToday?.totalKcal)} kcal`} />
            </View>
          </>
        )}

        {healthStatus === 'needs-permission' && (
          <>
            <Text style={styles.message}>
              Repwise reads your steps and calories burned from Health Connect to show your daily activity. This data
              stays on your phone.
            </Text>
            <Button label="Allow access" onPress={connectHealth} />
            <Button label="Settings" variant="ghost" onPress={openHealthSettings} />
            <Button label="Privacy policy" variant="ghost" onPress={() => router.push('/privacy')} />
          </>
        )}

        {(healthStatus === 'update-required' || healthStatus === 'unavailable') && (
          <>
            <Text style={styles.message}>
              {healthStatus === 'update-required' ? 'Health Connect needs an update.' : 'Health Connect is missing.'}
            </Text>
            <Button label="Get Health Connect" onPress={openHealthConnectInStore} />
          </>
        )}

        {healthStatus === 'error' && (
          <>
            <Text style={styles.message}>Couldn&apos;t load your data.</Text>
            <Button label="Retry" variant="secondary" onPress={refreshHealth} />
          </>
        )}
      </FadeInView>
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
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
  },
  body: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  bigNumber: { color: colors.text, fontSize: 44, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  message: { color: colors.text, fontSize: 14, lineHeight: 20 },
  tiles: { flexDirection: 'row', gap: space.md },
  tile: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 2 },
  tileValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  tileLabel: { color: colors.muted, fontSize: 12 },
});
