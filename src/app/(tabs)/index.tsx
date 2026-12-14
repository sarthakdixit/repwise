import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { FadeInView } from '@/components/FadeInView';
import { HealthCard } from '@/components/HealthCard';
import { ProgressBar } from '@/components/ProgressBar';
import { QuickStartCard } from '@/components/QuickStartCard';
import { healthDataPossible, useAppData } from '@/lib/app-data';
import { formatDay, startOfWeek } from '@/lib/dates';
import { weeklyProgress } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import { formatClock, setsLabel } from '@/lib/types';
import { useUnit } from '@/lib/units';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
  const { sessions, healthStatus, profile } = useAppData();
  const { unit, toDisplay } = useUnit();
  const showHealth = healthDataPossible(healthStatus);
  // Recomputed when the history, the goal or the day changes, not on every render.
  const today = new Date().toDateString();
  const { weekly, weekSets, weekVolume } = useMemo(() => {
    const weekStart = startOfWeek();
    let sets = 0;
    let volume = 0;
    for (const s of sessions) {
      if (s.finishedAt < weekStart) continue;
      sets += s.sets;
      volume += s.volume;
    }
    return { weekly: weeklyProgress(sessions, profile.weeklyGoal), weekSets: sets, weekVolume: volume };
    // `today` isn't read inside, it only makes a new day (and so a new week) recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, profile.weeklyGoal, today]);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <FadeInView>
        <Text style={styles.name} accessibilityRole="header">{greeting()}</Text>
      </FadeInView>

      <FadeInView delay={90}>
        <QuickStartCard />
      </FadeInView>

      {/* Nothing to show (and no explanation needed) when this device has no step data. */}
      {showHealth && (
        <FadeInView delay={180}>
          <HealthCard />
        </FadeInView>
      )}

      <FadeInView delay={270} style={styles.card}>
        <Text style={styles.kicker} accessibilityRole="header">This week</Text>
        <View style={styles.stats}>
          <Stat label="Workouts" value={`${weekly.done}/${weekly.goal}`} />
          <Stat label="Sets" value={String(weekSets)} />
          <Stat label="Volume" value={`${Math.round(toDisplay(weekVolume))} ${unit}`} />
        </View>
        <ProgressBar progress={weekly.done / weekly.goal} />
      </FadeInView>

      {sessions.length > 0 && (
        <FadeInView delay={360} style={styles.card}>
          <Text style={styles.kicker} accessibilityRole="header">Recent</Text>
          {sessions.slice(0, 4).map((s) => (
            <View key={s.id} style={styles.sessionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionName} numberOfLines={1}>
                  {s.routineName}
                </Text>
                <Text style={styles.muted}>{formatDay(s.finishedAt)}</Text>
              </View>
              <Text style={styles.sessionMeta}>
                {setsLabel(s.sets)} · {formatClock(s.durationSec)}
              </Text>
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
  name: { color: colors.text, fontSize: 30, fontWeight: '800' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  cardTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  bigNumber: { color: colors.text, fontSize: 40, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 12 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sessionName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sessionMeta: { color: colors.muted, fontSize: 13 },
});
