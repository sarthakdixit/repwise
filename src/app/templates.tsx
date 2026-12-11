import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ExerciseImage } from '@/components/ExerciseImage';
import { FadeInView } from '@/components/FadeInView';
import { getExercise } from '@/lib/exercises';
import { useRoutines } from '@/lib/routines-store';
import { colors, radius, space } from '@/lib/theme';
import { TEMPLATES, templateToRoutine, type Template } from '@/lib/templates';
import { setsLabel } from '@/lib/types';

export default function TemplatesScreen() {
  const { saveRoutine } = useRoutines();

  const add = (template: Template) => {
    const routine = templateToRoutine(template);
    saveRoutine(routine);
    // Open it straight away so the weights can be filled in.
    router.replace({ pathname: '/routine/[id]', params: { id: routine.id } });
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {TEMPLATES.map((t, i) => {
        const sets = t.workouts.reduce((n, w) => n + w.sets, 0);
        return (
          <FadeInView key={t.id} delay={Math.min(i, 5) * 70} style={styles.card}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>{t.name}</Text>
              <Text style={styles.meta}>
                {t.workouts.length} workouts · {setsLabel(sets)}
              </Text>
            </View>
            <View style={styles.thumbs}>
              {t.workouts.slice(0, 5).map((w) => (
                <ExerciseImage key={w.exerciseId} exercise={getExercise(w.exerciseId)} style={styles.thumb} />
              ))}
            </View>
            <Text style={styles.names} numberOfLines={2}>
              {t.workouts.map((w) => getExercise(w.exerciseId)?.name ?? '').filter(Boolean).join(' · ')}
            </Text>
            <Button label="Add" onPress={() => add(t)} />
          </FadeInView>
        );
      })}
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
  headerRow: { gap: 2 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  meta: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  thumbs: { flexDirection: 'row', gap: space.sm },
  thumb: { flex: 1, height: 56, borderRadius: radius.sm },
  names: { color: colors.muted, fontSize: 13 },
});
