import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { HealthCard } from '@/components/HealthCard';
import { MiniChart } from '@/components/MiniChart';
import { NumberField } from '@/components/NumberField';
import { ProgressBar } from '@/components/ProgressBar';
import { healthDataPossible, useAppData } from '@/lib/app-data';
import { confirmAction } from '@/lib/confirm';
import { dateKey } from '@/lib/dates';
import { usePersistentState } from '@/lib/persist';
import { weeklyProgress, weeklyWeightChange } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { useStepHistory } from '@/lib/use-step-history';
import { useUnit } from '@/lib/units';
import { WEIGHT_RANGE_KG } from '@/lib/bmi';

const WEIGHT_POINTS = 30;
/** The workouts and steps charts both show the last seven days. */
const DAYS = 7;

/**
 * Where each chart starts over. A reset hides everything before it and deletes nothing, so history, records,
 * "last time" and backups are unaffected. Steps keep today's count at the moment of the reset, so today starts at 0.
 */
type ChartResets = {
  weight?: number;
  workouts?: number;
  steps?: { at: number; base: number };
};

/** "8.2k" for a step count, so seven values fit above the bars. */
function compact(steps: number): string {
  return steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps));
}

/** The small reset icon in a chart's header. */
function ResetButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.resetBtn, disabled && { opacity: 0.35 }, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name="refresh" size={18} color={colors.muted} />
    </Pressable>
  );
}

export default function ProgressScreen() {
  const { sessions, profile, bodyWeights, logBodyWeight, healthStatus, healthToday } = useAppData();
  const { unit, toDisplay, fromDisplay, format } = useUnit();
  const [entry, setEntry] = useState(0);
  const [resets, setResets] = usePersistentState<ChartResets>('gym_hop.chartResets.v1', {});

  const today = new Date().toDateString();

  // Everything the charts use starts from its chart's last reset.
  const weights = useMemo(
    () => (resets.weight ? bodyWeights.filter((e) => e.at >= (resets.weight ?? 0)) : bodyWeights),
    [bodyWeights, resets.weight],
  );
  const workoutSessions = useMemo(
    () => (resets.workouts ? sessions.filter((s) => s.finishedAt >= (resets.workouts ?? 0)) : sessions),
    [sessions, resets.workouts],
  );

  const weekly = useMemo(
    () => weeklyProgress(workoutSessions, profile.weeklyGoal, new Date(today)),
    [workoutSessions, profile.weeklyGoal, today],
  );

  // The last seven days, oldest first, and whether a workout was finished on each.
  const lastDays = useMemo(() => {
    const now = new Date(today);
    const days = Array.from({ length: DAYS }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i)));
    const since = days[0].getTime();
    const worked = new Set<string>();
    for (const s of workoutSessions) if (s.finishedAt >= since) worked.add(dateKey(new Date(s.finishedAt)));
    return days.map((d) => ({
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      done: worked.has(dateKey(d)),
    }));
  }, [workoutSessions, today]);

  const connected = healthStatus === 'connected';
  // Tabs stay mounted after they are first opened, so only read the week of steps while this one is showing
  // (the new count is picked up when it is opened again).
  const focused = useIsFocused();
  const rawStepHistory = useStepHistory(DAYS, connected, healthToday?.steps, !focused);
  const stepDays = useMemo(() => {
    if (!rawStepHistory) return null;
    const now = new Date(today);
    const resetDay = resets.steps ? new Date(resets.steps.at).setHours(0, 0, 0, 0) : 0;
    return rawStepHistory.map((value, i) => {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i));
      const adjusted =
        day.getTime() < resetDay ? 0 : day.getTime() === resetDay ? Math.max(0, value - (resets.steps?.base ?? 0)) : value;
      return { label: day.toLocaleDateString(undefined, { weekday: 'short' }), value: adjusted };
    });
  }, [rawStepHistory, resets.steps, today]);
  const stepsToday = stepDays ? stepDays[stepDays.length - 1].value : 0;

  const entryKg = fromDisplay(entry);
  const entryValid = entryKg >= WEIGHT_RANGE_KG.min && entryKg <= WEIGHT_RANGE_KG.max;
  const latest = weights[weights.length - 1];
  const previous = weights[weights.length - 2];
  // The change since the last entry, rounded the way it is shown: 79.2 to 79.24 is "no change", not "+0".
  const changeShown = latest && previous ? toDisplay(latest.kg - previous.kg) : null;
  const perWeek = useMemo(() => weeklyWeightChange(weights), [weights]);
  // Rounded the way it's shown, so a change too small to see doesn't read as "+0".
  const perWeekShown = perWeek === null ? null : toDisplay(perWeek);

  const logWeight = () => {
    if (!entryValid) return;
    logBodyWeight(entryKg);
    setEntry(0);
  };

  const askReset = (name: string, apply: (r: ChartResets) => ChartResets) =>
    confirmAction(`Reset ${name}?`, 'The chart starts over from now. Nothing is deleted.', 'Reset', () =>
      setResets(apply),
    );

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <FadeInView style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.kicker} accessibilityRole="header">Body weight</Text>
          <ResetButton
            label="Reset body weight chart"
            disabled={weights.length === 0}
            onPress={() => askReset('body weight chart', (r) => ({ ...r, weight: Date.now() }))}
          />
        </View>
        {latest ? (
          <View style={styles.row}>
            <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
              {format(latest.kg)}
            </Text>
            {changeShown !== null && changeShown !== 0 && (
              <Text style={[styles.muted, { color: changeShown < 0 ? colors.success : colors.muted }]}>
                {changeShown > 0 ? '+' : ''}
                {changeShown} {unit}
              </Text>
            )}
          </View>
        ) : null}

        {perWeekShown !== null && (
          <View
            style={styles.trend}
            accessible
            accessibilityLabel={`Average ${perWeekShown < 0 ? 'loss' : perWeekShown > 0 ? 'gain' : 'change'} of ${Math.abs(perWeekShown)} ${unit} per week`}
          >
            <Ionicons
              name={perWeekShown < 0 ? 'trending-down' : perWeekShown > 0 ? 'trending-up' : 'remove'}
              size={18}
              color={perWeekShown < 0 ? colors.success : colors.muted}
            />
            <Text style={[styles.trendText, { color: perWeekShown < 0 ? colors.success : colors.text }]}>
              {perWeekShown > 0 ? '+' : ''}
              {perWeekShown} {unit}
            </Text>
            <Text style={styles.muted}>/ week</Text>
          </View>
        )}

        {weights.length > 1 && (
          <MiniChart
            data={weights.slice(-WEIGHT_POINTS).map((e, i, all) => ({
              label: new Date(e.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
              value: toDisplay(e.kg),
              highlight: i === all.length - 1,
            }))}
            height={100}            formatValue={(v) => String(v)}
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
      </FadeInView>

      <FadeInView delay={90} style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.kicker} accessibilityRole="header">Workouts</Text>
          <View style={styles.headerActions}>
            {weekly.streak > 0 && (
              <View style={styles.streak} accessibilityLabel={`${weekly.streak} week streak`}>
                <Ionicons name="flame" size={16} color={colors.accent} />
                <Text style={styles.streakText}>{weekly.streak}</Text>
              </View>
            )}
            <ResetButton
              label="Reset workouts chart"
              disabled={workoutSessions.length === 0}
              onPress={() => askReset('workouts chart', (r) => ({ ...r, workouts: Date.now() }))}
            />
          </View>
        </View>
        <Text
          style={styles.bigNumber}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel={`${weekly.done} of ${weekly.goal} workouts this week`}
        >
          {weekly.done}/{weekly.goal}
        </Text>
        <ProgressBar progress={weekly.done / weekly.goal} />
        <View style={styles.dayRow}>
          {lastDays.map((d, i) => (
            <View
              key={i}
              style={styles.dayCol}
              accessible
              accessibilityLabel={`${d.label}: ${d.done ? 'workout done' : 'no workout'}`}
            >
              <View style={[styles.dayDot, d.done && styles.dayDotDone]}>
                {d.done && <Ionicons name="checkmark" size={18} color={colors.accentText} />}
              </View>
              <Text style={styles.dayLabel}>{d.label}</Text>
            </View>
          ))}
        </View>
      </FadeInView>

      {/* Steps only exist where Health Connect can provide them (see Home). */}
      {healthDataPossible(healthStatus) &&
        (connected ? (
          <FadeInView delay={180} style={styles.card}>
            <View style={styles.headerRow}>
              <Text style={styles.kicker} accessibilityRole="header">Steps</Text>
              <ResetButton
                label="Reset steps chart"
                onPress={() =>
                  askReset('steps chart', (r) => ({ ...r, steps: { at: Date.now(), base: healthToday?.steps ?? 0 } }))
                }
              />
            </View>
            <View style={styles.row}>
              <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
                {stepsToday.toLocaleString()}
              </Text>
              <Text style={styles.muted}>
                today{profile.stepGoal > 0 ? ` · goal ${profile.stepGoal.toLocaleString()}` : ''}
              </Text>
            </View>
            {stepDays && (
              <MiniChart
                data={stepDays.map((d, i) => ({
                  label: d.label,
                  value: d.value,
                  highlight: i === stepDays.length - 1,
                }))}
                height={110}
                formatValue={compact}
                goal={profile.stepGoal}
                fromZero
              />
            )}
          </FadeInView>
        ) : (
          <FadeInView delay={180}>
            <HealthCard />
          </FadeInView>
        ))}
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
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  resetBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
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
  trend: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  trendText: { fontSize: 16, fontWeight: '800' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  unitLabel: { color: colors.muted, fontSize: 14, fontWeight: '600', width: 22 },
  dayRow: { flexDirection: 'row', gap: 4, marginTop: space.sm },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dayDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayLabel: { color: colors.muted, fontSize: 11 },
});
