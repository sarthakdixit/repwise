import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppData, type Session } from '@/lib/app-data';
import { dateKey, formatDay, startOfWeek } from '@/lib/dates';
import { colors, radius, space } from '@/lib/theme';
import { formatClock, setsLabel } from '@/lib/types';

const WEEKS = 12;
/** How solid a day's square is, from a light workout (1) to the busiest day (4). */
const LEVEL_OPACITY = [0, 0.3, 0.55, 0.8, 1];

type Cell = {
  date: Date;
  key: string;
  sets: number;
  sessions: Session[];
  future: boolean;
};

/** Squares for the last 12 weeks (a column per week, Monday at the top), darker the more sets were done that day. */
export function ActivityHeatmap() {
  const { sessions } = useAppData();
  const today = new Date().toDateString();
  const todayKey = dateKey(new Date(today));
  const [picked, setPicked] = useState<string | null>(null);
  // Today is shown until another day is tapped.
  const selectedKey = picked ?? todayKey;

  const { weeks, byDay, maxSets, total, monthLabels } = useMemo(() => {
    const now = new Date(today);
    const first = new Date(startOfWeek(now));
    first.setDate(first.getDate() - 7 * (WEEKS - 1));

    const byDay = new Map<string, Session[]>();
    let total = 0;
    for (const s of sessions) {
      if (s.finishedAt < first.getTime()) continue;
      const key = dateKey(new Date(s.finishedAt));
      const list = byDay.get(key);
      if (list) list.push(s);
      else byDay.set(key, [s]);
      total += 1;
    }

    let maxSets = 0;
    const weeks: Cell[][] = [];
    for (let w = 0; w < WEEKS; w++) {
      const column: Cell[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7 + d);
        const key = dateKey(date);
        const day = byDay.get(key) ?? [];
        const sets = day.reduce((n, s) => n + s.sets, 0);
        if (sets > maxSets) maxSets = sets;
        column.push({ date, key, sets, sessions: day, future: date.getTime() > now.getTime() });
      }
      weeks.push(column);
    }

    // A month name above the first week of each month.
    const monthLabels = weeks.map((column, w) => {
      const month = column[0].date.getMonth();
      const previous = w > 0 ? weeks[w - 1][0].date.getMonth() : -1;
      return month !== previous ? column[0].date.toLocaleDateString(undefined, { month: 'short' }) : '';
    });
    return { weeks, byDay, maxSets, total, monthLabels };
  }, [sessions, today]);

  const level = (sets: number) => (sets <= 0 || maxSets <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((sets / maxSets) * 4))));

  const selected = byDay.get(selectedKey) ?? [];
  const selectedDate = weeks.flat().find((c) => c.key === selectedKey)?.date;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.kicker} accessibilityRole="header">Activity</Text>
        <Text style={styles.muted}>
          {total} {total === 1 ? 'workout' : 'workouts'}
        </Text>
      </View>

      <View style={styles.months}>
        {monthLabels.map((label, i) => (
          <Text key={i} style={styles.month} numberOfLines={1}>
            {label}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {weeks.map((column, w) => (
          <View key={w} style={styles.column}>
            {column.map((cell) => {
              const isSelected = cell.key === selectedKey;
              return (
                <Pressable
                  key={cell.key}
                  disabled={cell.future}
                  onPress={() => setPicked(cell.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDay(cell.date.getTime())}: ${cell.sets > 0 ? setsLabel(cell.sets) : 'no workout'}`}
                  accessibilityState={{ selected: isSelected }}
                  style={[styles.cell, cell.future && styles.cellFuture, isSelected && styles.cellSelected]}
                >
                  {level(cell.sets) > 0 && (
                    <View style={[styles.fill, { opacity: LEVEL_OPACITY[level(cell.sets)] }]} />
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.detail} accessibilityLiveRegion="polite">
        {selectedDate && (
          <Text style={styles.detailDay}>{selectedKey === todayKey ? 'Today' : formatDay(selectedDate.getTime())}</Text>
        )}
        {selected.length === 0 ? (
          <Text style={styles.muted}>No workout</Text>
        ) : (
          selected.map((s) => (
            <View key={s.id} style={styles.detailRow}>
              <Text style={styles.detailName} numberOfLines={1}>
                {s.routineName}
              </Text>
              <Text style={styles.muted}>
                {setsLabel(s.sets)} · {formatClock(s.durationSec)}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const GAP = 4;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  muted: { color: colors.muted, fontSize: 14 },
  months: { flexDirection: 'row', gap: GAP },
  month: { flex: 1, color: colors.muted, fontSize: 9 },
  grid: { flexDirection: 'row', gap: GAP },
  column: { flex: 1, gap: GAP },
  cell: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 5,
    backgroundColor: colors.cardAlt,
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  cellFuture: { backgroundColor: 'transparent' },
  cellSelected: { borderColor: colors.text },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.accent },
  detail: { gap: 2, marginTop: space.sm, minHeight: 44 },
  detailDay: { color: colors.text, fontSize: 15, fontWeight: '800' },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  detailName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
});
