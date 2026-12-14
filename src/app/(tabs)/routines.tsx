import { router } from 'expo-router';
import { memo, useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { animateNextLayout } from '@/lib/animate';
import { confirmAction } from '@/lib/confirm';
import { useRoutines } from '@/lib/routines-store';
import { colors, radius, space } from '@/lib/theme';
import { totalSets, type Routine } from '@/lib/types';

/** Memoized: a card only re-renders when its own routine changes, not when another is edited or deleted. */
const RoutineCard = memo(function RoutineCard({
  routine,
  index,
  onDelete,
}: {
  routine: Routine;
  index: number;
  onDelete: (routine: Routine) => void;
}) {
  const sets = totalSets(routine);
  const edit = () => router.push({ pathname: '/routine/[id]', params: { id: routine.id } });
  return (
    <FadeInView delay={Math.min(index, 6) * 70} style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${routine.name}`} onPress={edit} style={styles.cardBody}>
        <Text style={styles.cardTitle}>{routine.name}</Text>
        <Text style={styles.cardMeta}>
          {routine.workouts.length} workout{routine.workouts.length === 1 ? '' : 's'} · {sets} set
          {sets === 1 ? '' : 's'}
        </Text>
        <Text style={styles.cardPreview} numberOfLines={1}>
          {routine.workouts.map((w) => w.name).join(' · ')}
        </Text>
      </Pressable>
      <View style={styles.cardActions}>
        <Button label="Delete" variant="danger" onPress={() => onDelete(routine)} style={{ flex: 1 }} />
        <Button label="Edit" variant="secondary" onPress={edit} style={{ flex: 1 }} />
        <Button
          label="Start"
          disabled={sets === 0}
          onPress={() => router.push({ pathname: '/play/[id]', params: { id: routine.id } })}
          style={{ flex: 1 }}
        />
      </View>
    </FadeInView>
  );
});

function Separator() {
  return <View style={{ height: space.md }} />;
}

const keyOf = (r: Routine) => r.id;

export default function RoutinesScreen() {
  const { routines, loaded, deleteRoutine } = useRoutines();

  const confirmDelete = useCallback(
    (routine: Routine) =>
      confirmAction('Delete routine?', `"${routine.name}" will be removed permanently.`, 'Delete', () => {
        animateNextLayout(); // the remaining cards slide up into the gap
        deleteRoutine(routine.id);
      }),
    [deleteRoutine],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: Routine; index: number }) => (
      <RoutineCard routine={item} index={index} onDelete={confirmDelete} />
    ),
    [confirmDelete],
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={routines}
        keyExtractor={keyOf}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={
          loaded ? (
            <FadeInView style={styles.empty} scaleFrom={0.95}>
              <Text style={styles.emptyTitle}>No routines yet</Text>
            </FadeInView>
          ) : undefined
        }
      />
      <View style={styles.footer}>
        <Button
          label="+ New routine"
          size="lg"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/routine/[id]', params: { id: 'new' } })}
        />
        <Button label="Starters" size="lg" variant="secondary" onPress={() => router.push('/templates')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: space.lg, flexGrow: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  cardBody: { gap: 4 },
  cardTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  cardMeta: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  cardPreview: { color: colors.muted, fontSize: 13 },
  cardActions: { flexDirection: 'row', gap: space.sm },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.sm },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
