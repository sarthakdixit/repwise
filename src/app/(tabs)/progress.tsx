import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ExerciseImage } from '@/components/ExerciseImage';
import { FadeInView } from '@/components/FadeInView';
import { MiniChart } from '@/components/MiniChart';
import { NumberField } from '@/components/NumberField';
import { ProgressBar } from '@/components/ProgressBar';
import { useAppData } from '@/lib/app-data';
import { formatDay } from '@/lib/dates';
import { getExercise } from '@/lib/exercises';
import { exerciseSummaries, weeklyProgress } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { useUnit } from '@/lib/units';
import { WEIGHT_RANGE_KG } from '@/lib/bmi';

const WEIGHT_POINTS = 30;
const LISTED_WEIGHTS = 5;

export default function ProgressScreen() {
  const { sessions, profile, bodyWeights, logBodyWeight, removeBodyWeight } = useAppData();
  const { unit, toDisplay, fromDisplay, format } = useUnit();
  const [entry, setEntry] = useState(0);

  const today = new Date().toDateString();
  // `today` isn't read inside, it only makes a new day (and so a new week) recompute.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => weeklyProgress(sessions, profile.weeklyGoal), [sessions, profile.weeklyGoal, today]);
  const summaries = useMemo(() => exerciseSummaries(sessions), [sessions]);

  const entryKg = fromDisplay(entry);
  const entryValid = entryKg >= WEIGHT_RANGE_KG.min && entryKg <= WEIGHT_RANGE_KG.max;
  const latest = bodyWeights[bodyWeights.length - 1];
  const previous = bodyWeights[bodyWeights.length - 2];
  const change = latest && previous ? latest.kg - previous.kg : null;

  const logWeight = () => {
    if (!entryValid) return;
    logBodyWeight(entryKg);
    setEntry(0);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <FadeInView style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.kicker} accessibilityRole="header">This week</Text>
          {weekly.streak > 0 && (
            <View style={styles.streak} accessibilityLabel={`${weekly.streak} week streak`}>
              <Ionicons name="flame" size={16} color={colors.accent} />
              <Text style={styles.streakText}>{weekly.streak}</Text>
            </View>
          )}
        </View>
        <View style={styles.row}>
          <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
            {weekly.done}
          </Text>
          <Text style={styles.muted}>/ {weekly.goal} workouts</Text>
        </View>
        <ProgressBar progress={weekly.done / weekly.goal} />
      </FadeInView>

      <FadeInView delay={90} style={styles.card}>
        <Text style={styles.kicker} accessibilityRole="header">Body weight</Text>
        {latest ? (
          <View style={styles.row}>
            <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
              {format(latest.kg)}
            </Text>
            {change !== null && change !== 0 && (
              <Text style={[styles.muted, { color: change < 0 ? colors.success : colors.muted }]}>
                {change > 0 ? '+' : ''}
                {toDisplay(change)} {unit}
              </Text>
            )}
          </View>
        ) : null}

        {bodyWeights.length > 1 && (
          <MiniChart
            data={bodyWeights.slice(-WEIGHT_POINTS).map((e, i, all) => ({
              label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
              value: toDisplay(e.kg),
              highlight: i === all.length - 1,
            }))}
            height={100}
            formatValue={(v) => String(v)}
          />
        )}

        <View style={styles.logRow}>
          <NumberField
            decimal
            blankZero
            placeholder={unit === 'kg' ? '70' : '154'}
            value={entry}
            max={1100}
            onChange={setEntry}
            accessibilityLabel={`Body weight in ${unit}`}
            style={{ flex: 1 }}
          />
          <Text style={styles.unitLabel}>{unit}</Text>
          <Button label="Log" disabled={!entryValid} onPress={logWeight} />
        </View>

        {bodyWeights
          .slice(-LISTED_WEIGHTS)
          .reverse()
          .map((e) => (
            <View key={e.id} style={styles.weightRow}>
              <Text style={styles.weightDate}>{formatDay(e.at)}</Text>
              <Text style={styles.weightValue}>{format(e.kg)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove entry from ${formatDay(e.at)}`}
                onPress={() => removeBodyWeight(e.id)}
                hitSlop={10}
              >
                <Text style={styles.remove}>✕</Text>
              </Pressable>
            </View>
          ))}
      </FadeInView>

      {summaries.length > 0 && (
        <FadeInView delay={180} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">Your workouts</Text>
          {summaries.map((s) => (
            <Pressable
              key={s.key}
              accessibilityRole="button"
              accessibilityLabel={s.name}
              onPress={() => router.push({ pathname: '/exercise/[key]', params: { key: s.key } })}
              style={({ pressed }) => [styles.workoutRow, pressed && { opacity: 0.7 }]}
            >
              <ExerciseImage exercise={getExercise(s.exerciseId)} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.workoutName} numberOfLines={1}>
                  {s.name}
                </Text>
                <Text style={styles.muted}>
                  {s.best > 0 ? `Best ${format(s.best)} · ` : ''}
                  {s.count}×
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}
        </FadeInView>
      )}
    </ScrollView>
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
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cardAlt,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  streakText: { color: colors.accent, fontWeight: '800', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  bigNumber: { color: colors.text, fontSize: 40, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  unitLabel: { color: colors.muted, fontSize: 14, fontWeight: '600', width: 22 },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  weightDate: { flex: 1, color: colors.muted, fontSize: 14 },
  weightValue: { color: colors.text, fontSize: 15, fontWeight: '700' },
  remove: { color: colors.muted, fontSize: 14, paddingHorizontal: 4 },
  workoutRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: { width: 48, height: 48, borderRadius: radius.sm },
  workoutName: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
