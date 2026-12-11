import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useAppData } from '@/lib/app-data';
import { dateKey, formatDay } from '@/lib/dates';
import { useRoutines } from '@/lib/routines-store';
import { useSchedule } from '@/lib/schedule-store';
import { colors, radius, space } from '@/lib/theme';
import { setsLabel, totalSets, type Routine } from '@/lib/types';

/**
 * The main card on Home:
 * - no routines yet: invite the user to create one
 * - today's planned routine, until it is finished
 * - once today's is finished (or nothing is planned today): the next planned day's routine, locked until that day
 */
export function QuickStartCard() {
  const { sessions } = useAppData();
  const { routines } = useRoutines();
  const { itemsForDate, nextScheduled } = useSchedule();

  if (routines.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Build your first routine</Text>
        <Button
          label="Create routine"
          size="lg"
          onPress={() => router.push({ pathname: '/routine/[id]', params: { id: 'new' } })}
        />
        <Button label="Starter routines" variant="secondary" onPress={() => router.push('/templates')} />
      </View>
    );
  }

  const now = new Date();
  const todayKey = dateKey(now);
  const plannedToday = itemsForDate(now);

  const finishedToday = sessions.filter((s) => dateKey(new Date(s.finishedAt)) === todayKey);
  // Older saved workouts have no routine id, so fall back to matching by name.
  const isDoneToday = (r: Routine) =>
    finishedToday.some((s) => (s.routineId ? s.routineId === r.id : s.routineName === r.name));

  const pendingToday = plannedToday.filter((item) => !isDoneToday(item.routine));

  // 1. Something planned for today that isn't finished yet.
  if (pendingToday.length > 0) {
    const [first, ...rest] = pendingToday;
    return (
      <RoutineCard
        kicker="Today"
        routine={first.routine}
        extra={rest.length > 0 ? `+${rest.length} more today` : undefined}
      />
    );
  }

  // 2. Today is finished, or nothing is planned today: look ahead. The routine stays locked until its day.
  const upcoming = nextScheduled(now);
  if (upcoming) {
    const [first, ...rest] = upcoming.items;
    return (
      <RoutineCard
        kicker={`Next · ${formatDay(upcoming.date.getTime())}`}
        routine={first.routine}
        success={plannedToday.length > 0 ? 'Done today' : undefined}
        extra={rest.length > 0 ? `+${rest.length} more` : undefined}
        locked
      />
    );
  }

  // 3. Today's plan is finished and nothing else is planned.
  if (plannedToday.length > 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.success}>✓ All done today</Text>
        <Button label="Plan next workout" variant="secondary" onPress={() => router.navigate('/calendar')} />
      </View>
    );
  }

  // 4. Nothing has been planned at all: offer the routine edited most recently.
  const latest = routines.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
  return <RoutineCard kicker="Quick start" routine={latest} />;
}

function RoutineCard({
  kicker,
  routine,
  extra,
  success,
  locked,
}: {
  kicker: string;
  routine: Routine;
  extra?: string;
  /** A positive note shown above the routine, like "Done today". */
  success?: string;
  /** The routine can't be started yet; the kicker already says which day it unlocks. */
  locked?: boolean;
}) {
  const sets = totalSets(routine);
  return (
    <View style={styles.card}>
      <Text style={styles.kicker} accessibilityRole="header">{kicker}</Text>
      {success && <Text style={styles.success}>✓ {success}</Text>}
      <Text style={styles.title}>{routine.name}</Text>
      <Text style={styles.muted}>
        {setsLabel(sets)}
        {extra ? ` · ${extra}` : ''}
      </Text>
      <Button
        label="Start workout"
        size="lg"
        disabled={locked || sets === 0}
        onPress={() => router.push({ pathname: '/play/[id]', params: { id: routine.id } })}
      />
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
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  success: { color: colors.success, fontSize: 14, fontWeight: '700' },
});
