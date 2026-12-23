import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { HealthCard } from '@/components/HealthCard';
import { MiniChart } from '@/components/MiniChart';
import { NumberField } from '@/components/NumberField';
import { ProgressBar } from '@/components/ProgressBar';
import { healthDataPossible, useAppData } from '@/lib/app-data';
import { dateKey } from '@/lib/dates';
import { weeklyProgress } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { useStepHistory } from '@/lib/use-step-history';
import { useUnit } from '@/lib/units';
import { WEIGHT_RANGE_KG } from '@/lib/bmi';

const WEIGHT_POINTS = 30;
/** The workouts and steps charts both show the last seven days. */
const DAYS = 7;

/** "8.2k" for a step count, so seven values fit above the bars. */
function compact(steps: number): string {
  return steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps));
}

export default function ProgressScreen() {
  const { sessions, profile, bodyWeights, logBodyWeight, healthStatus, healthToday } = useAppData();
  const { unit, toDisplay, fromDisplay, format } = useUnit();
  const [entry, setEntry] = useState(0);

  const today = new Date().toDateString();
  // `today` isn't read inside, it only makes a new day (and so a new week) recompute.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => weeklyProgress(sessions, profile.weeklyGoal), [sessions, profile.weeklyGoal, today]);

  // The last seven days, oldest first, and whether a workout was finished on each.
  const lastDays = useMemo(() => {
    const now = new Date();
    const days = Array.from({ length: DAYS }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i)));
    const since = days[0].getTime();
    const worked = new Set<string>();
    for (const s of sessions) if (s.finishedAt >= since) worked.add(dateKey(new Date(s.finishedAt)));
    return days.map((d) => ({
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      done: worked.has(dateKey(d)),
    }));
    // `today` isn't read inside, it only makes a new day recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, today]);

  const connected = healthStatus === 'connected';
  const stepHistory = useStepHistory(DAYS, connected, healthToday?.steps);
  const stepLabels = useMemo(
    () =>
      Array.from({ length: DAYS }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (DAYS - 1 - i));
        return d.toLocaleDateString(undefined, { weekday: 'short' });
      }),
    // A new day gives new labels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today],
  );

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
      </FadeInView>

      <FadeInView delay={90} style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.kicker} accessibilityRole="header">Workouts</Text>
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
          <Text style={styles.muted}>/ {weekly.goal} this week</Text>
        </View>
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
            <Text style={styles.kicker} accessibilityRole="header">Steps</Text>
            <View style={styles.row}>
              <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
                {(healthToday?.steps ?? 0).toLocaleString()}
              </Text>
              <Text style={styles.muted}>today</Text>
            </View>
            {stepHistory && (
              <MiniChart
                data={stepHistory.map((value, i) => ({
                  label: stepLabels[i],
                  value,
                  highlight: i === stepHistory.length - 1,
                }))}
                height={110}
                formatValue={compact}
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
