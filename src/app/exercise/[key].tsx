import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ExerciseDemo } from '@/components/ExerciseDemo';
import { FadeInView } from '@/components/FadeInView';
import { MiniChart } from '@/components/MiniChart';
import { formatDay } from '@/lib/dates';
import { getExercise, useHowTo } from '@/lib/exercises';
import { workSets, type ExerciseEntry } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { describeLoggedSet, formatClock } from '@/lib/types';
import { useExerciseHistory, useExerciseTotals, metricOf, type Metric } from '@/lib/use-history';
import { useUnit } from '@/lib/units';

const CHART_POINTS = 12;
const HISTORY_ROWS = 10;

const topReps = (e: ExerciseEntry) => workSets(e.sets).reduce((best, s) => Math.max(best, s.reps), 0);
const valueFor = (metric: Metric, e: ExerciseEntry) => (metric === 'weight' ? e.top : metric === 'time' ? e.topTime : topReps(e));

/** Everything about one workout: how to do it, your history, and your best. */
export default function ExerciseScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { toDisplay, format } = useUnit();

  const exercise = getExercise(key);
  const howTo = useHowTo(exercise?.id);
  // The last few times it was done, plus the all-time numbers (which include archived workouts).
  const recent = useExerciseHistory(key, CHART_POINTS) ?? [];
  const totals = useExerciseTotals(key);

  // Custom workouts aren't in the catalog, so their name comes from the logged sessions (or the key itself).
  const name = exercise?.name ?? totals?.name ?? key.replace(/^name:/, '');

  // A timed workout has no weights to compare, so progress is the longest set; bodyweight work uses the most reps.
  const metric = totals ? metricOf(totals) : 'weight';
  const best = totals ? (metric === 'weight' ? totals.bestWeight : metric === 'time' ? totals.bestSeconds : totals.bestReps) : 0;
  const bestText = best <= 0 ? '—' : metric === 'weight' ? format(best) : metric === 'time' ? formatClock(best) : `${best} reps`;
  const newestFirst = [...recent].reverse().slice(0, HISTORY_ROWS);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Stack.Screen options={{ title: name }} />

      {exercise && exercise.images > 0 && (
        <FadeInView>
          <ExerciseDemo exercise={exercise} style={styles.demo} />
        </FadeInView>
      )}

      {exercise && (
        <FadeInView delay={60}>
          <Text style={styles.meta}>
            {exercise.muscle} · {exercise.equipment}
            {howTo && howTo.also.length > 0 ? `  +  ${howTo.also.join(', ')}` : ''}
          </Text>
        </FadeInView>
      )}

      {totals && recent.length > 0 && (
        <FadeInView delay={120} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">Your progress</Text>
          <View style={styles.statsRow}>
            <Stat label="Best" value={bestText} />
            <Stat label="Sessions" value={String(totals.count)} />
            <Stat
              label="Last"
              value={new Date(totals.lastAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            />
          </View>
          {best > 0 && (
            <MiniChart
              data={recent.map((e) => ({
                label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
                value: metric === 'weight' ? toDisplay(valueFor(metric, e)) : valueFor(metric, e),
                highlight: valueFor(metric, e) === best,
              }))}
              formatValue={(v) => (metric === 'time' ? formatClock(v) : String(v))}
            />
          )}
        </FadeInView>
      )}

      {newestFirst.length > 0 && (
        <FadeInView delay={180} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">History</Text>
          {newestFirst.map((e, i) => (
            <View key={`${e.sessionId}-${i}`} style={styles.historyRow}>
              <Text style={styles.historyDate}>{formatDay(e.at)}</Text>
              <Text style={styles.historySets} numberOfLines={2}>
                {workSets(e.sets)
                  .map((s) => (metric === 'reps' ? String(s.reps) : describeLoggedSet(s, toDisplay)))
                  .join('  ')}
              </Text>
            </View>
          ))}
        </FadeInView>
      )}

      {howTo && howTo.how.length > 0 && (
        <FadeInView delay={240} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">How to</Text>
          {howTo.how.map((step, i) => (
            <View key={i} style={styles.stepRow}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </FadeInView>
      )}
    </ScrollView>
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
  demo: { height: 230, width: '100%' },
  meta: { color: colors.muted, fontSize: 14 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  statsRow: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: 17, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 12 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  historyDate: { color: colors.muted, fontSize: 14, minWidth: 96 },
  historySets: { flex: 1, color: colors.text, fontSize: 14, textAlign: 'right' },
  stepRow: { flexDirection: 'row', gap: space.md },
  stepNum: { color: colors.accent, fontWeight: '800', fontSize: 15, width: 18 },
  stepText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 22 },
});
