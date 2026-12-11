import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackupCard } from '@/components/BackupCard';
import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { HealthSyncCard } from '@/components/HealthSyncCard';
import { NumberField } from '@/components/NumberField';
import { PreferencesCard } from '@/components/PreferencesCard';
import { RemindersCard } from '@/components/RemindersCard';
import { prefersReducedMotion } from '@/lib/animate';
import { useAppData } from '@/lib/app-data';
import {
  BMI_SCALE,
  BMI_SEGMENTS,
  bmiCategory,
  bmiPosition,
  calculateBmi,
  HEIGHT_RANGE_CM,
  WEIGHT_RANGE_KG,
} from '@/lib/bmi';
import { confirmAction } from '@/lib/confirm';
import { colors, radius, space } from '@/lib/theme';
import { useUnit } from '@/lib/units';

// Labels sit at the category boundaries so they line up with the colored bar.
const SCALE_TICKS = [BMI_SCALE.min, 18.5, 25, 30, BMI_SCALE.max];

export default function UserScreen() {
  const { profile, updateProfile, sessions, clearSessions, healthStatus } = useAppData();
  const { unit, toDisplay, fromDisplay } = useUnit();

  const totalSetsDone = sessions.reduce((n, s) => n + s.sets, 0);
  const totalVolume = sessions.reduce((n, s) => n + s.volume, 0);

  const bmi = calculateBmi(profile.heightCm, profile.weightKg);
  const category = bmi === null ? null : bmiCategory(bmi);
  const entered = profile.heightCm > 0 || profile.weightKg > 0;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <FadeInView style={styles.card}>
        <Text style={styles.label}>Body mass index</Text>
        <View style={styles.inputsRow}>
          <View style={styles.inputCol}>
            <Text style={styles.hint}>Height</Text>
            <View style={styles.inputWithUnit}>
              <NumberField
                decimal
                blankZero
                placeholder="170"
                value={profile.heightCm}
                max={HEIGHT_RANGE_CM.max}
                onChange={(heightCm) => updateProfile({ heightCm })}
                accessibilityLabel="Height in centimetres"
                style={{ flex: 1 }}
              />
              <Text style={styles.unit}>cm</Text>
            </View>
          </View>
          <View style={styles.inputCol}>
            <Text style={styles.hint}>Weight</Text>
            <View style={styles.inputWithUnit}>
              <NumberField
                decimal
                blankZero
                placeholder="70"
                value={toDisplay(profile.weightKg)}
                max={Math.round(toDisplay(WEIGHT_RANGE_KG.max))}
                onChange={(weight) => updateProfile({ weightKg: fromDisplay(weight) })}
                accessibilityLabel={`Weight in ${unit}`}
                style={{ flex: 1 }}
              />
              <Text style={styles.unit}>{unit}</Text>
            </View>
          </View>
        </View>

        {bmi !== null && category ? (
          <FadeInView style={styles.result} scaleFrom={0.92} distance={10}>
            <Text
              style={styles.bmiValue}
              accessibilityLiveRegion="polite"
              accessibilityLabel={`BMI ${bmi.toFixed(1)}, ${category.label}`}
              maxFontSizeMultiplier={1.2}
            >
              {bmi.toFixed(1)}
            </Text>
            <Text style={[styles.bmiCategory, { color: category.color }]}>{category.label}</Text>

            <View style={styles.bar}>
              {BMI_SEGMENTS.map((s) => (
                <View
                  key={s.from}
                  style={{ flex: s.to - s.from, backgroundColor: s.color, opacity: 0.85 }}
                />
              ))}
              <BmiMarker position={bmiPosition(bmi)} />
            </View>
            <View style={styles.scaleRow}>
              {SCALE_TICKS.map((t) => (
                <Text key={t} style={[styles.scaleLabel, { left: `${bmiPosition(t) * 100}%` }]}>
                  {t === BMI_SCALE.max ? `${t}+` : t}
                </Text>
              ))}
            </View>
          </FadeInView>
        ) : (
          // Blank fields explain themselves through their placeholders; only flag values that don't fit.
          entered && <Text style={styles.hint}>Check your height and weight.</Text>
        )}
      </FadeInView>

      <FadeInView delay={100}>
        <PreferencesCard />
      </FadeInView>

      {/* Notifications aren't supported in the browser. */}
      {Platform.OS !== 'web' && (
        <FadeInView delay={125}>
          <RemindersCard />
        </FadeInView>
      )}

      {/* Shown on every Android build (even Expo Go, where it explains why it can't sync); hidden on web and iOS. */}
      {healthStatus !== 'unsupported' && healthStatus !== 'checking' && (
        <FadeInView delay={150}>
          <HealthSyncCard />
        </FadeInView>
      )}

      <FadeInView delay={175}>
        <BackupCard />
      </FadeInView>

      <FadeInView delay={190}>
        <Button label="Privacy policy" variant="ghost" onPress={() => router.push('/privacy')} />
      </FadeInView>

      <FadeInView delay={200} style={styles.card}>
        <Text style={styles.label}>All-time</Text>
        <View style={styles.stats}>
          <Stat label="Workouts" value={String(sessions.length)} />
          <Stat label="Sets" value={String(totalSetsDone)} />
          <Stat label="Volume" value={`${Math.round(toDisplay(totalVolume))} ${unit}`} />
        </View>
        <Button
          label="Clear workout history"
          variant="danger"
          disabled={sessions.length === 0}
          onPress={() =>
            confirmAction(
              'Clear history?',
              'Your finished workouts will be removed. Your routines are kept.',
              'Clear',
              clearSessions,
            )
          }
        />
      </FadeInView>
    </ScrollView>
  );
}

/** The marker on the BMI bar glides to its new spot when height or weight changes. */
function BmiMarker({ position }: { position: number }) {
  const [left] = useState(() => new Animated.Value(position));

  useEffect(() => {
    if (prefersReducedMotion()) {
      left.setValue(position);
      return;
    }
    const anim = Animated.spring(left, {
      toValue: position,
      friction: 7,
      tension: 60,
      useNativeDriver: false, // animates a percentage position
    });
    anim.start();
    return () => anim.stop();
  }, [left, position]);

  return (
    <Animated.View
      style={[styles.marker, { left: left.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
    />
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: 40 },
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
  inputsRow: { flexDirection: 'row', gap: space.md },
  inputCol: { flex: 1, gap: 6 },
  inputWithUnit: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  unit: { color: colors.muted, fontSize: 14, fontWeight: '600', width: 24 },
  result: { alignItems: 'center', gap: 4, paddingVertical: space.sm },
  bmiValue: { color: colors.text, fontSize: 56, fontWeight: '800' },
  bmiCategory: { fontSize: 18, fontWeight: '700', marginBottom: space.md },
  bar: {
    flexDirection: 'row',
    height: 12,
    width: '100%',
    borderRadius: 6,
    overflow: 'visible',
    backgroundColor: colors.cardAlt,
  },
  marker: {
    position: 'absolute',
    top: -4,
    width: 6,
    height: 20,
    marginLeft: -3,
    borderRadius: 3,
    backgroundColor: colors.text,
    borderWidth: 1,
    borderColor: colors.bg,
  },
  scaleRow: { position: 'relative', width: '100%', height: 16, marginTop: 6 },
  scaleLabel: { position: 'absolute', top: 0, width: 32, marginLeft: -16, textAlign: 'center', color: colors.muted, fontSize: 11 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 2 },
  statValue: { color: colors.accent, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 12 },
});
