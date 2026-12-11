import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { ExerciseImage } from '@/components/ExerciseImage';
import { MUSCLES, searchExercises, type Exercise } from '@/lib/exercises';
import { colors, radius, space } from '@/lib/theme';
import { deliverPickedWorkout, type PickedWorkout } from '@/lib/workout-picker';

const ROW_HEIGHT = 72;

const ExerciseRow = memo(function ExerciseRow({
  exercise,
  onPress,
}: {
  exercise: Exercise;
  onPress: (exercise: Exercise) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={exercise.name}
      onPress={() => onPress(exercise)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.cardAlt }]}
    >
      <ExerciseImage exercise={exercise} style={styles.thumb} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {exercise.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {exercise.muscle} · {exercise.equipment}
        </Text>
      </View>
    </Pressable>
  );
});

export default function WorkoutPickerScreen() {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);

  const results = useMemo(() => searchExercises(query, muscle), [query, muscle]);
  const typed = query.trim();

  const choose = useCallback((picked: PickedWorkout) => {
    deliverPickedWorkout(picked);
    router.back();
  }, []);

  const chooseExercise = useCallback(
    (exercise: Exercise) => choose({ name: exercise.name, exerciseId: exercise.id }),
    [choose],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search workouts"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search workouts"
          style={styles.search}
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {[null, ...MUSCLES].map((m) => {
            const selected = m === muscle;
            return (
              <Pressable
                key={m ?? 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setMuscle(m)}
                style={[styles.chip, selected && styles.chipOn]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextOn]}>{m ?? 'All'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <ExerciseRow exercise={item} onPress={chooseExercise} />}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No workouts found</Text>
            {typed.length > 0 && (
              <Button label={`Use "${typed}"`} variant="secondary" onPress={() => choose({ name: typed })} />
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  search: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 12 },
  chips: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: colors.accentText, fontWeight: '800' },
  list: { paddingBottom: 40, flexGrow: 1 },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  thumb: { width: 56, height: 56 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  rowMeta: { color: colors.muted, fontSize: 13 },
  empty: { alignItems: 'center', gap: space.md, padding: space.xl },
  emptyTitle: { color: colors.muted, fontSize: 16, fontWeight: '600' },
});
