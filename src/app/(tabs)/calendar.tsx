import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddToDaySheet } from '@/components/AddToDaySheet';
import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { animateNextLayout } from '@/lib/animate';
import { useAppData } from '@/lib/app-data';
import { confirmAction } from '@/lib/confirm';
import { dateKey, formatLongDay, monthGrid, monthLabel, WEEK_HEADER, WEEKDAY_NAMES } from '@/lib/dates';
import { useSchedule, type ScheduleItem } from '@/lib/schedule-store';
import { colors, radius, space } from '@/lib/theme';
import { formatClock, setsLabel, totalSets } from '@/lib/types';

export default function CalendarScreen() {
  const { sessions } = useAppData();
  const { itemsForDate, removeEntry } = useSchedule();

  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState<Date>(today);
  const [sheetOpen, setSheetOpen] = useState(false);

  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const todayKey = dateKey(today);
  const selectedKey = dateKey(selected);
  const isCurrentMonth = cursor.year === today.getFullYear() && cursor.month === today.getMonth();

  // Days on which a workout was finished, shown as a green dot.
  const doneDays = useMemo(() => new Set(sessions.map((s) => dateKey(new Date(s.finishedAt)))), [sessions]);

  const changeMonth = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    // Land on a sensible day: today if we're back in this month, otherwise the 1st.
    const backToNow = next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth();
    setSelected(backToNow ? today : next);
  };

  const goToToday = () => {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelected(today);
  };

  const items = itemsForDate(selected);
  const finishedOnSelected = sessions.filter((s) => dateKey(new Date(s.finishedAt)) === selectedKey);

  const confirmRemove = (item: ScheduleItem) => {
    const remove = () => {
      animateNextLayout();
      removeEntry(item.entry.id);
    };
    if (item.entry.weekday === undefined) return remove();
    const day = WEEKDAY_NAMES[item.entry.weekday];
    confirmAction(
      `Remove from every ${day}?`,
      `"${item.routine.name}" will no longer be planned on ${day}s.`,
      'Remove',
      remove,
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <FadeInView style={styles.card}>
        <View style={styles.monthRow}>
          <NavButton label="Previous month" icon="chevron-back" onPress={() => changeMonth(-1)} />
          <View style={styles.monthCenter}>
            <Text style={styles.monthTitle} accessibilityLiveRegion="polite">
              {monthLabel(cursor.year, cursor.month)}
            </Text>
            {!isCurrentMonth && (
              <Pressable accessibilityRole="button" accessibilityLabel="Go to today" onPress={goToToday} hitSlop={8}>
                <Text style={styles.todayLink}>Today</Text>
              </Pressable>
            )}
          </View>
          <NavButton label="Next month" icon="chevron-forward" onPress={() => changeMonth(1)} />
        </View>

        <View style={styles.weekRow}>
          {WEEK_HEADER.map((d) => (
            <Text key={d} style={styles.weekHead}>
              {d}
            </Text>
          ))}
        </View>

        {/* Re-keyed per month so the grid fades in when you flip months. */}
        <FadeInView key={`${cursor.year}-${cursor.month}`} distance={8} duration={300} style={{ gap: 4 }}>
          {weeks.map((week, wi) => (
            <View key={wi} style={styles.weekRow}>
              {week.map((day, di) => {
                if (!day) return <View key={di} style={styles.cell} />;
                const key = dateKey(day);
                const isSelected = key === selectedKey;
                const isToday = key === todayKey;
                const planned = itemsForDate(day).length > 0;
                const done = doneDays.has(key);
                return (
                  <Pressable
                    key={di}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatLongDay(day)}${planned ? ', has a routine planned' : ''}${
                      done ? ', workout completed' : ''
                    }`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setSelected(day)}
                    style={styles.cell}
                  >
                    <View style={[styles.dayCircle, isToday && styles.dayToday, isSelected && styles.daySelected]}>
                      <Text style={[styles.dayNum, isSelected && styles.dayNumSelected]}>{day.getDate()}</Text>
                    </View>
                    <View style={styles.dots}>
                      {planned && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
                      {done && <View style={[styles.dot, { backgroundColor: colors.success }]} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </FadeInView>

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            <Text style={styles.legendText}>Planned</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.success }]} />
            <Text style={styles.legendText}>Completed</Text>
          </View>
        </View>
      </FadeInView>

      <FadeInView delay={90} style={styles.card}>
        <Text style={styles.kicker} accessibilityRole="header">{formatLongDay(selected)}</Text>

        {items.map((item) => (
          <FadeInView key={item.entry.id} distance={10} duration={300} style={styles.planRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.planName} numberOfLines={1}>
                {item.routine.name}
              </Text>
              <Text style={styles.planMeta}>
                {item.entry.weekday === undefined ? 'Just this day' : `Every ${WEEKDAY_NAMES[item.entry.weekday]}`}
              </Text>
            </View>
            <View style={styles.planActions}>
              <Button label="Remove" variant="danger" onPress={() => confirmRemove(item)} />
              <Button
                label="Start"
                disabled={totalSets(item.routine) === 0}
                onPress={() => router.push({ pathname: '/play/[id]', params: { id: item.routine.id } })}
              />
            </View>
          </FadeInView>
        ))}

        {finishedOnSelected.map((s) => (
          <View key={s.id} style={styles.doneRow}>
            <View style={[styles.dot, { backgroundColor: colors.success }]} />
            <Text style={styles.doneText} numberOfLines={1}>
              {s.routineName} · {setsLabel(s.sets)} · {formatClock(s.durationSec)}
            </Text>
          </View>
        ))}

        <Button label="+ Add routine to this day" variant="secondary" onPress={() => setSheetOpen(true)} />
      </FadeInView>

      <AddToDaySheet visible={sheetOpen} date={selected} onClose={() => setSheetOpen(false)} />
    </ScrollView>
  );
}

function NavButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: 'chevron-back' | 'chevron-forward';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.navBtn, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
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
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthCenter: { alignItems: 'center', gap: 2 },
  monthTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  todayLink: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardAlt,
  },
  weekRow: { flexDirection: 'row' },
  weekHead: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '600' },
  cell: { flex: 1, height: 50, alignItems: 'center', justifyContent: 'flex-start', gap: 2 },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dayToday: { borderColor: colors.accent },
  daySelected: { backgroundColor: colors.accent },
  dayNum: { color: colors.text, fontSize: 15, fontWeight: '600' },
  dayNumSelected: { color: colors.accentText, fontWeight: '800' },
  dots: { flexDirection: 'row', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', gap: space.lg, justifyContent: 'center', paddingTop: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: colors.muted, fontSize: 12 },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  muted: { color: colors.muted, fontSize: 14 },
  planRow: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.md,
  },
  planName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  planMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },
  planActions: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  doneText: { color: colors.muted, fontSize: 14, flex: 1 },
});
