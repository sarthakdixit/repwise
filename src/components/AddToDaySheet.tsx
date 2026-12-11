import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { formatLongDay, WEEKDAY_NAMES } from '@/lib/dates';
import { useRoutines } from '@/lib/routines-store';
import { useSchedule } from '@/lib/schedule-store';
import { colors, radius, space } from '@/lib/theme';

type Props = {
  visible: boolean;
  date: Date;
  onClose: () => void;
};

/** Bottom sheet for planning a routine on a day, either once or every week. */
export function AddToDaySheet({ visible, date, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SheetBody date={date} onClose={onClose} />
    </Modal>
  );
}

// A modal only mounts its contents while open, so this starts fresh (first routine, no repeat) on every open.
function SheetBody({ date, onClose }: Omit<Props, 'visible'>) {
  const { routines } = useRoutines();
  const { addEntry } = useSchedule();
  const insets = useSafeAreaInsets();
  const [routineId, setRoutineId] = useState<string | null>(() => routines[0]?.id ?? null);
  const [weekly, setWeekly] = useState(false);

  const weekdayName = WEEKDAY_NAMES[date.getDay()];

  const handleAdd = () => {
    if (!routineId) return;
    addEntry(routineId, date, weekly);
    onClose();
  };

  return (
    <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <FadeInView distance={40} duration={320} style={[styles.sheet, { paddingBottom: space.lg + insets.bottom }]}>
          <Text style={styles.title}>Add a routine</Text>
          <Text style={styles.subtitle}>{formatLongDay(date)}</Text>

          {routines.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No routines yet</Text>
              <Button
                label="Create routine"
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/routine/[id]', params: { id: 'new' } });
                }}
              />
            </View>
          ) : (
            <>
              <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
                {routines.map((r) => {
                  const selected = r.id === routineId;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={r.name}
                      onPress={() => setRoutineId(r.id)}
                      style={[styles.row, selected && styles.rowSelected]}
                    >
                      <View style={[styles.radio, selected && styles.radioOn]}>
                        {selected && <View style={styles.radioDot} />}
                      </View>
                      <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                        {r.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.repeatRow}>
                <Text style={[styles.repeatTitle, { flex: 1 }]}>Repeat every {weekdayName}</Text>
                <Switch
                  value={weekly}
                  onValueChange={setWeekly}
                  accessibilityLabel={`Repeat every ${weekdayName}`}
                  trackColor={{ false: colors.border, true: colors.accent }}
                  thumbColor={colors.text}
                />
              </View>

              <View style={styles.actions}>
                <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
                <Button label="Add" disabled={!routineId} onPress={handleAdd} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </FadeInView>
      </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
    maxHeight: '85%',
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: colors.accent, fontSize: 14, fontWeight: '600', marginTop: -6 },
  list: { flexGrow: 0, maxHeight: 260 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowSelected: { backgroundColor: colors.cardAlt, borderColor: colors.accent },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  repeatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: space.md,
  },
  repeatTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: space.md },
  emptyBox: { gap: space.md },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
