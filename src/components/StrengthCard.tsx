import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MiniChart } from '@/components/MiniChart';
import { useAppData } from '@/lib/app-data';
import { formatDay } from '@/lib/dates';
import { exerciseHistory, exerciseSummaries, workSets, type ExerciseEntry } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { describeLoggedSet, formatClock } from '@/lib/types';
import { useUnit } from '@/lib/units';

const CHIPS = 8;
/** Eight bars is as many as fit with every date and value readable. */
const SESSIONS_SHOWN = 8;

/** What an exercise is measured by: weight lifted, time held, or (for bodyweight work) the most reps in a set. */
type Metric = 'weight' | 'time' | 'reps';

const topReps = (e: ExerciseEntry) => workSets(e.sets).reduce((best, s) => Math.max(best, s.reps), 0);

/** Pick an exercise, then tap a bar to see that session. The tallest bar is your best. */
export function StrengthCard() {
  const { sessions } = useAppData();
  const { unit, toDisplay } = useUnit();
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [pickedPoint, setPickedPoint] = useState<{ key: string; index: number } | null>(null);

  // The exercises done most often, as chips.
  const chips = useMemo(
    () => exerciseSummaries(sessions).sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, CHIPS),
    [sessions],
  );
  const key = chips.find((c) => c.key === pickedKey)?.key ?? chips[0]?.key;
  const history = useMemo(() => (key ? exerciseHistory(sessions, key) : []), [sessions, key]);

  if (!key || history.length === 0) return null;

  const bestWeight = history.reduce((m, e) => Math.max(m, e.top), 0);
  const bestTime = history.reduce((m, e) => Math.max(m, e.topTime), 0);
  const metric: Metric = bestWeight > 0 ? 'weight' : bestTime > 0 ? 'time' : 'reps';
  const valueOf = (e: ExerciseEntry) => (metric === 'weight' ? e.top : metric === 'time' ? e.topTime : topReps(e));
  const best = history.reduce((m, e) => Math.max(m, valueOf(e)), 0);

  const shown = history.slice(-SESSIONS_SHOWN);
  const selectedIndex = pickedPoint?.key === key && pickedPoint.index < shown.length ? pickedPoint.index : shown.length - 1;
  const selected = shown[selectedIndex];
  const isBest = best > 0 && valueOf(selected) === best;

  const setsText = workSets(selected.sets)
    .map((s) => (metric === 'reps' ? String(s.reps) : describeLoggedSet(s, toDisplay)))
    .join('  ');
  const suffix = metric === 'weight' ? ` ${unit}` : metric === 'reps' ? ' reps' : '';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.kicker} accessibilityRole="header">Strength</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open this workout"
          hitSlop={10}
          onPress={() => router.push({ pathname: '/exercise/[key]', params: { key } })}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {chips.map((c) => {
          const on = c.key === key;
          return (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setPickedKey(c.key)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <MiniChart
        data={shown.map((e, i) => ({
          label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
          value: metric === 'weight' ? toDisplay(valueOf(e)) : valueOf(e),
          highlight: i === selectedIndex,
        }))}
        height={110}
        formatValue={(v) => (metric === 'time' ? formatClock(v) : String(v))}
        onSelect={(index) => setPickedPoint({ key, index })}
      />

      <View style={styles.detail} accessibilityLiveRegion="polite">
        <View style={styles.detailHead}>
          <Text style={styles.detailDay}>{formatDay(selected.at)}</Text>
          {isBest && (
            <View style={styles.bestBadge}>
              <Ionicons name="trophy" size={14} color={colors.accent} />
              <Text style={styles.bestText}>Best</Text>
            </View>
          )}
        </View>
        <Text style={styles.sets} numberOfLines={2}>
          {setsText}
          {suffix}
        </Text>
      </View>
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
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  chips: { gap: space.sm },
  chip: {
    maxWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: colors.accentText, fontWeight: '800' },
  detail: { gap: 2, minHeight: 44 },
  detailHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  detailDay: { color: colors.text, fontSize: 15, fontWeight: '800' },
  bestBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bestText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  sets: { color: colors.muted, fontSize: 14 },
});
