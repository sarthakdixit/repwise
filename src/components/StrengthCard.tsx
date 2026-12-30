import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MiniChart } from '@/components/MiniChart';
import { formatDay } from '@/lib/dates';
import { workSets, type ExerciseEntry } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { describeLoggedSet, formatClock } from '@/lib/types';
import { useExerciseChips, useExerciseHistory, useExerciseTotals, metricOf, type Metric } from '@/lib/use-history';
import { useUnit } from '@/lib/units';

const CHIPS = 8;
/** Eight bars is as many as fit with every date and value readable. */
const SESSIONS_SHOWN = 8;

const topReps = (e: ExerciseEntry) => workSets(e.sets).reduce((best, s) => Math.max(best, s.reps), 0);
const valueFor = (metric: Metric, e: ExerciseEntry) => (metric === 'weight' ? e.top : metric === 'time' ? e.topTime : topReps(e));

const formatTime = (v: number) => formatClock(v);
const formatPlain = (v: number) => String(v);

/** Pick an exercise, then tap a bar to see that session. The tallest bar is your best. */
export function StrengthCard() {
  const { unit, toDisplay } = useUnit();
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [pickedPoint, setPickedPoint] = useState<{ key: string; index: number } | null>(null);

  // The exercises done most often, as chips.
  const chips = useExerciseChips(CHIPS);
  const key = chips?.find((c) => c.key === pickedKey)?.key ?? chips?.[0]?.key;

  // The last few times of the picked exercise, and its all-time numbers (archived workouts included).
  const entries = useExerciseHistory(key, SESSIONS_SHOWN);
  const totals = useExerciseTotals(key);

  const metric: Metric | undefined = totals ? metricOf(totals) : undefined;
  const best = totals && metric ? (metric === 'weight' ? totals.bestWeight : metric === 'time' ? totals.bestSeconds : totals.bestReps) : 0;

  const selectedIndex = entries
    ? pickedPoint !== null && pickedPoint.key === key && pickedPoint.index < entries.length
      ? pickedPoint.index
      : entries.length - 1
    : 0;

  const data = useMemo(
    () =>
      entries && metric
        ? entries.map((e, i) => ({
            label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
            value: metric === 'weight' ? toDisplay(valueFor(metric, e)) : valueFor(metric, e),
            highlight: i === selectedIndex,
          }))
        : [],
    // `toDisplay` is a new function every render but only changes meaning with the unit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, metric, selectedIndex, unit],
  );
  const onSelect = useCallback((index: number) => key && setPickedPoint({ key, index }), [key]);

  if (!chips || chips.length === 0 || !key || !entries || entries.length === 0 || !metric) return null;

  const selected = entries[selectedIndex];
  const isBest = best > 0 && valueFor(metric, selected) === best;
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

      <Chips chips={chips} selectedKey={key} onPick={setPickedKey} />

      <MiniChart
        data={data}
        height={110}
        formatValue={metric === 'time' ? formatTime : formatPlain}
        onSelect={onSelect}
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

const Chips = memo(function Chips({
  chips,
  selectedKey,
  onPick,
}: {
  chips: { key: string; name: string }[];
  selectedKey: string;
  onPick: (key: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {chips.map((c) => {
        const on = c.key === selectedKey;
        return (
          <Pressable
            key={c.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(c.key)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
              {c.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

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
