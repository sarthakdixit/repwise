import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ExerciseImage } from '@/components/ExerciseImage';
import { prefersReducedMotion } from '@/lib/animate';
import type { Exercise } from '@/lib/exercises';
import { radius } from '@/lib/theme';

const FLIP_MS = 1100;

/**
 * The start and end photos of a workout, alternating so the movement is easy to see.
 * Both photos stay mounted and only their visibility changes, so flipping never reloads anything.
 */
export function ExerciseDemo({ exercise, style }: { exercise: Exercise | undefined; style?: StyleProp<ViewStyle> }) {
  const [frame, setFrame] = useState(0);
  const photos = exercise?.images ?? 0;

  useEffect(() => {
    if (photos < 2 || prefersReducedMotion()) return;
    const timer = setInterval(() => setFrame((f) => (f === 0 ? 1 : 0)), FLIP_MS);
    return () => clearInterval(timer);
  }, [exercise?.id, photos]);

  if (!exercise || photos === 0) return null;

  return (
    <View style={[styles.box, style]}>
      <ExerciseImage exercise={exercise} frame={0} style={styles.layer} iconSize={44} />
      {photos > 1 && (
        <ExerciseImage exercise={exercise} frame={1} style={[styles.layer, { opacity: frame === 1 ? 1 : 0 }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: radius.lg, backgroundColor: '#1A1C21' },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 0 },
});
