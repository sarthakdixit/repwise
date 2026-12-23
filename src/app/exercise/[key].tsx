import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ExerciseDemo } from '@/components/ExerciseDemo';
import { FadeInView } from '@/components/FadeInView';
import { MiniChart } from '@/components/MiniChart';
import { useAppData } from '@/lib/app-data';
import { formatDay } from '@/lib/dates';
import { getExercise, useHowTo } from '@/lib/exercises';
import { exerciseHistory, workSets } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { describeLoggedSet, formatClock } from '@/lib/types';
import { useUnit } from '@/lib/units';

const CHART_POINTS = 12;
const HISTORY_ROWS = 10;

/** Everything about one workout: how to do it, your history, and your best. */
export default function ExerciseScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { sessions } = useAppData();
  const { toDisplay, format } = useUnit();

  const exercise = getExercise(key);
  const howTo = useHowTo(exercise?.id);
  const history = useMemo(() => exerciseHistory(sessions, key), [sessions, key]);

  // Custom workouts aren't in the catalog, so their name comes from the logged sessions (or the key itself).
  const name =
    exercise?.name ??
    sessions.flatMap((s) => s.workouts ?? []).find((w) => w.key === key)?.name ??
    key.replace(/^name:/, '');

  const bestWeight = history.reduce((m, e) => Math.max(m, e.top), 0);
  const bestTime = history.reduce((m, e) => Math.max(m, e.topTime), 0);
  // A timed workout has no weights to compare, so progress is the longest set instead.
  const timed = bestWeight === 0 && bestTime > 0;
  const best = timed ? bestTime : bestWeight;
  const metric = (e: (typeof history)[number]) => (timed ? e.topTime : e.top);
  const recent = history.slice(-CHART_POINTS);
  const newestFirst = [...history].reverse().slice(0, HISTORY_ROWS);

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

      {history.length > 0 && (
        <FadeInView delay={120} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">Your progress</Text>
          <View style={styles.statsRow}>
            <Stat label="Best" value={best > 0 ? (timed ? formatClock(best) : format(best)) : '—'} />
            <Stat label="Sessions" value={String(history.length)} />
            <Stat
              label="Last"
              value={new Date(history[history.length - 1].at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            />
          </View>
          {best > 0 && (
            <MiniChart
              data={recent.map((e) => ({
                label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
                value: timed ? metric(e) : toDisplay(metric(e)),
                highlight: metric(e) === best,
              }))}
              formatValue={(v) => (timed ? formatClock(v) : String(v))}
            />
          )}
        </FadeInView>
      )}

      {newestFirst.length > 0 && (
        <FadeInView delay={180} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">History</Text>
          {newestFirst.map((e) => (
            <View key={e.sessionId} style={styles.historyRow}>
              <Text style={styles.historyDate}>{formatDay(e.at)}</Text>
              <Text style={styles.historySets} numberOfLines={2}>
                {workSets(e.sets)
                  .map((s) => describeLoggedSet(s, toDisplay))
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
