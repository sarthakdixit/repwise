import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ExerciseImage } from '@/components/ExerciseImage';
import { FadeInView } from '@/components/FadeInView';
import { NumberField } from '@/components/NumberField';
import { animateNextLayout } from '@/lib/animate';
import { confirmAction } from '@/lib/confirm';
import { getExercise } from '@/lib/exercises';
import { useRoutines } from '@/lib/routines-store';
import { colors, radius, space } from '@/lib/theme';
import {
  duplicateRoutine,
  newRoutine,
  newSet,
  newWorkout,
  setSeconds,
  type Routine,
  type Workout,
  type WorkoutSet,
} from '@/lib/types';
import { useUnit } from '@/lib/units';
import { pickWorkout } from '@/lib/workout-picker';

export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { loaded, getRoutine } = useRoutines();
  // Created once so re-renders don't mint a new id (which would remount the editor).
  const [fresh] = useState(newRoutine);

  if (!loaded) return <View style={styles.screen} />;

  const initial = id === 'new' ? fresh : getRoutine(id);
  if (!initial) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.muted}>This routine no longer exists.</Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} style={{ marginTop: space.lg }} />
      </View>
    );
  }
  return <Editor key={initial.id} initial={initial} isNew={id === 'new'} />;
}

/**
 * "Superset with next" means nothing on the last workout (the switch is hidden there), but a flag left over from when
 * that workout was not last would silently link it to whatever is added after it. So the last one never keeps it.
 */
function withoutTrailingSuperset(workouts: Workout[]): Workout[] {
  const last = workouts[workouts.length - 1];
  if (!last?.supersetNext) return workouts;
  return workouts.map((w) => (w === last ? { ...w, supersetNext: false } : w));
}

function Editor({ initial, isNew }: { initial: Routine; isNew: boolean }) {
  const { saveRoutine, deleteRoutine } = useRoutines();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Routine>(() => ({ ...initial, workouts: withoutTrailingSuperset(initial.workouts) }));
  const [error, setError] = useState<string | null>(null);

  // Stable callbacks (they only use state setters), so memoized workout cards skip re-rendering
  // when a different workout is edited.
  const patchWorkout = useCallback(
    (workoutId: string, patch: Partial<Workout>) =>
      setDraft((d) => ({
        ...d,
        workouts: d.workouts.map((w) => (w.id === workoutId ? { ...w, ...patch } : w)),
      })),
    [],
  );

  const patchSet = useCallback(
    (workoutId: string, setId: string, patch: Partial<WorkoutSet>) =>
      setDraft((d) => ({
        ...d,
        workouts: d.workouts.map((w) =>
          w.id === workoutId
            ? { ...w, sets: w.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
            : w,
        ),
      })),
    [],
  );

  const addSet = useCallback((workoutId: string) => {
    animateNextLayout();
    setDraft((d) => ({
      ...d,
      workouts: d.workouts.map((w) =>
        w.id === workoutId ? { ...w, sets: [...w.sets, newSet(w.sets[w.sets.length - 1])] } : w,
      ),
    }));
  }, []);

  const removeSet = useCallback((workoutId: string, setId: string) => {
    animateNextLayout();
    setDraft((d) => ({
      ...d,
      workouts: d.workouts.map((w) =>
        w.id === workoutId && w.sets.length > 1
          ? { ...w, sets: w.sets.filter((s) => s.id !== setId) }
          : w,
      ),
    }));
  }, []);

  const addWorkout = () => {
    animateNextLayout();
    setDraft((d) => ({ ...d, workouts: [...d.workouts, newWorkout()] }));
  };

  const moveWorkout = useCallback((index: number, dir: -1 | 1) => {
    animateNextLayout();
    setDraft((d) => {
      const target = index + dir;
      if (target < 0 || target >= d.workouts.length) return d;
      const workouts = [...d.workouts];
      [workouts[index], workouts[target]] = [workouts[target], workouts[index]];
      return { ...d, workouts: withoutTrailingSuperset(workouts) };
    });
  }, []);

  const removeWorkout = useCallback((workoutId: string) => {
    animateNextLayout();
    setDraft((d) => ({ ...d, workouts: withoutTrailingSuperset(d.workouts.filter((w) => w.id !== workoutId)) }));
  }, []);

  const choosePicked = useCallback(
    (workoutId: string) =>
      pickWorkout((picked) => {
        setError(null);
        patchWorkout(workoutId, { name: picked.name, exerciseId: picked.exerciseId });
      }),
    [patchWorkout],
  );

  const handleSave = () => {
    if (!draft.name.trim()) return setError('Give your routine a name.');
    if (draft.workouts.length === 0) return setError('Add at least one workout.');
    if (draft.workouts.some((w) => !w.name.trim())) return setError('Choose a workout for each one.');
    saveRoutine({
      ...draft,
      name: draft.name.trim(),
      workouts: withoutTrailingSuperset(draft.workouts.map((w) => ({ ...w, name: w.name.trim() }))),
    });
    router.back();
  };

  const handleDuplicate = () => {
    saveRoutine(duplicateRoutine(initial));
    router.back();
  };

  const handleDelete = () =>
    confirmAction('Delete routine?', `"${initial.name}" will be removed permanently.`, 'Delete', () => {
      deleteRoutine(initial.id);
      router.back();
    });

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Stack.Screen options={{ title: isNew ? 'New Routine' : 'Edit Routine' }} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextInput
          value={draft.name}
          onChangeText={(name) => {
            setError(null);
            setDraft((d) => ({ ...d, name }));
          }}
          placeholder="e.g. Push day"
          placeholderTextColor={colors.muted}
          style={styles.nameInput}
          accessibilityLabel="Routine name"
        />

        {draft.workouts.map((w, index) => (
          <WorkoutCard
            key={w.id}
            workout={w}
            index={index}
            isLast={index === draft.workouts.length - 1}
            onPatchWorkout={patchWorkout}
            onPatchSet={patchSet}
            onAddSet={addSet}
            onRemoveSet={removeSet}
            onMove={moveWorkout}
            onRemove={removeWorkout}
            onChoose={choosePicked}
          />
        ))}

        <Button
          label="+ Add workout"
          variant="secondary"
          onPress={addWorkout}
        />

        {!isNew && <Button label="Duplicate routine" variant="secondary" onPress={handleDuplicate} />}
        {!isNew && <Button label="Delete routine" variant="danger" onPress={handleDelete} />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: space.lg + insets.bottom }]}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Save routine" size="lg" onPress={handleSave} />
      </View>
    </KeyboardAvoidingView>
  );
}

type WorkoutCardProps = {
  workout: Workout;
  index: number;
  isLast: boolean;
  onPatchWorkout: (workoutId: string, patch: Partial<Workout>) => void;
  onPatchSet: (workoutId: string, setId: string, patch: Partial<WorkoutSet>) => void;
  onAddSet: (workoutId: string) => void;
  onRemoveSet: (workoutId: string, setId: string) => void;
  onMove: (index: number, dir: -1 | 1) => void;
  onRemove: (workoutId: string) => void;
  onChoose: (workoutId: string) => void;
};

/** One workout in the editor. Memoized: typing in one workout doesn't re-render the others. */
const WorkoutCard = memo(function WorkoutCard({
  workout: w,
  index,
  isLast,
  onPatchWorkout,
  onPatchSet,
  onAddSet,
  onRemoveSet,
  onMove,
  onRemove,
  onChoose,
}: WorkoutCardProps) {
  const { unit, toDisplay, fromDisplay } = useUnit();
  return (
      <FadeInView key={w.id} style={styles.card} distance={14} duration={350}>
        <View style={styles.cardHeader}>
          <Text style={styles.workoutIndex}>Workout {index + 1}</Text>
          <View style={styles.iconRow}>
            <IconButton label="Move up" glyph="↑" disabled={index === 0} onPress={() => onMove(index, -1)} />
            <IconButton
              label="Move down"
              glyph="↓"
              disabled={isLast}
              onPress={() => onMove(index, 1)}
            />
            <IconButton label="Remove workout" glyph="✕" danger onPress={() => onRemove(w.id)} />
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={w.name ? `Workout ${index + 1}: ${w.name}. Change` : `Choose workout ${index + 1}`}
          onPress={() => onChoose(w.id)}
          style={({ pressed }) => [styles.workoutPicker, pressed && { opacity: 0.8 }]}
        >
          <ExerciseImage exercise={getExercise(w.exerciseId)} style={styles.pickerThumb} />
          <Text style={[styles.pickerName, !w.name && styles.pickerPlaceholder]} numberOfLines={1}>
            {w.name || 'Choose workout'}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>

        <TextInput
          value={w.note ?? ''}
          onChangeText={(note) => onPatchWorkout(w.id, { note })}
          placeholder="Note (grip, tempo, seat height…)"
          placeholderTextColor={colors.muted}
          style={styles.noteInput}
          accessibilityLabel={`Note for workout ${index + 1}`}
        />

        {!isLast && (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: !!w.supersetNext }}
            accessibilityLabel={`Superset workout ${index + 1} with workout ${index + 2}`}
            hitSlop={6}
            onPress={() => onPatchWorkout(w.id, { supersetNext: !w.supersetNext })}
            style={[styles.supersetChip, w.supersetNext && styles.supersetChipOn]}
          >
            <Text style={[styles.supersetText, w.supersetNext && styles.supersetTextOn]}>
              {w.supersetNext ? '⇅ Superset with next' : 'Superset with next'}
            </Text>
          </Pressable>
        )}

        <View style={styles.restRow}>
          <Text style={styles.restLabel}>Rest (sec)</Text>
          <NumberField
            value={w.restSeconds}
            max={3600}
            onChange={(restSeconds) => onPatchWorkout(w.id, { restSeconds })}
            accessibilityLabel={`Rest seconds for workout ${index + 1}`}
          />
        </View>

        <View style={styles.modeRow} accessibilityRole="radiogroup">
          {([false, true] as const).map((timed) => {
            const on = !!w.timed === timed;
            return (
              <Pressable
                key={String(timed)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Workout ${index + 1} counted in ${timed ? 'time' : 'reps'}`}
                onPress={() => onPatchWorkout(w.id, { timed })}
                style={[styles.modeChip, on && styles.modeChipOn]}
              >
                <Text style={[styles.modeText, on && styles.modeTextOn]}>{timed ? 'Time' : 'Reps'}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.setHeader}>
          <Text style={[styles.colHead, { width: 36 }]}>Set</Text>
          {w.timed ? (
            <Text style={[styles.colHead, { flex: 1 }]}>Time (sec)</Text>
          ) : (
            <>
              <Text style={[styles.colHead, { flex: 1 }]}>Reps</Text>
              <Text style={[styles.colHead, { flex: 1 }]}>Weight ({unit})</Text>
            </>
          )}
          <View style={{ width: 36 }} />
        </View>

        {w.sets.map((s, si) => (
          <FadeInView key={s.id} style={styles.setRow} distance={8} duration={300}>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: !!s.warmup }}
              accessibilityLabel={`Set ${si + 1} is a warm-up`}
              hitSlop={8}
              onPress={() => onPatchSet(w.id, s.id, { warmup: !s.warmup })}
              style={[styles.setBadge, s.warmup && styles.setBadgeWarm]}
            >
              <Text style={[styles.setNumber, s.warmup && styles.setNumberWarm]}>{s.warmup ? 'W' : si + 1}</Text>
            </Pressable>
            {w.timed ? (
              <View style={{ flex: 1, paddingHorizontal: 4 }}>
                <NumberField
                  value={setSeconds(s)}
                  max={3600}
                  onChange={(seconds) => onPatchSet(w.id, s.id, { seconds })}
                  accessibilityLabel={`Workout ${index + 1} set ${si + 1} seconds`}
                />
              </View>
            ) : (
              <>
                <View style={{ flex: 1, paddingHorizontal: 4 }}>
                  <NumberField
                    value={s.reps}
                    max={999}
                    onChange={(reps) => onPatchSet(w.id, s.id, { reps })}
                    accessibilityLabel={`Workout ${index + 1} set ${si + 1} reps`}
                  />
                </View>
                <View style={{ flex: 1, paddingHorizontal: 4 }}>
                  <NumberField
                    decimal
                    value={toDisplay(s.weight)}
                    onChange={(weight) => onPatchSet(w.id, s.id, { weight: fromDisplay(weight) })}
                    accessibilityLabel={`Workout ${index + 1} set ${si + 1} weight`}
                  />
                </View>
              </>
            )}
            <IconButton
              label={`Remove set ${si + 1}`}
              glyph="−"
              danger
              disabled={w.sets.length === 1}
              onPress={() => onRemoveSet(w.id, s.id)}
            />
          </FadeInView>
        ))}

        <Button label="+ Add set" variant="secondary" onPress={() => onAddSet(w.id)} />
      </FadeInView>
  );
});

function IconButton({
  label,
  glyph,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, disabled && { opacity: 0.25 }, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.iconGlyph, danger && { color: colors.danger }]}>{glyph}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.muted, fontSize: 15 },
  content: { padding: space.lg, gap: space.lg, paddingBottom: 40 },
  nameInput: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    padding: space.md,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  workoutIndex: { color: colors.accent, fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  iconRow: { flexDirection: 'row', gap: space.sm },
  workoutPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
  },
  pickerThumb: { width: 48, height: 48, borderRadius: radius.sm },
  pickerName: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700' },
  pickerPlaceholder: { color: colors.muted, fontWeight: '600' },
  restRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modeRow: { flexDirection: 'row', gap: space.sm },
  modeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
  },
  modeChipOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  modeText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  modeTextOn: { color: colors.accentText, fontWeight: '800' },
  restLabel: { color: colors.muted, fontSize: 14 },
  setHeader: { flexDirection: 'row', alignItems: 'center' },
  colHead: { color: colors.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center' },
  setBadge: {
    width: 32,
    height: 32,
    marginRight: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardAlt,
  },
  setBadgeWarm: { backgroundColor: colors.accent },
  setNumber: { color: colors.text, fontWeight: '700', textAlign: 'center', fontSize: 15 },
  setNumberWarm: { color: colors.accentText, fontWeight: '800' },
  noteInput: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 14,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  supersetChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  supersetChipOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  supersetText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  supersetTextOn: { color: colors.accentText, fontWeight: '800' },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardAlt,
  },
  iconGlyph: { color: colors.text, fontSize: 16, fontWeight: '700' },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
});
