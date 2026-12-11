import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { exerciseImageSource, type Exercise } from '@/lib/exercises';
import { colors, radius } from '@/lib/theme';

type Props = {
  exercise: Exercise | undefined;
  /** 0 = start of the movement, 1 = end. */
  frame?: number;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
};

/** Photo of a workout. Shows a dumbbell placeholder if there is no photo or it can't load (e.g. offline). */
export function ExerciseImage({ exercise, frame = 0, style, iconSize = 24 }: Props) {
  const [failed, setFailed] = useState(false);
  const source = exerciseImageSource(exercise, frame);

  return (
    <View style={[styles.box, style]}>
      {source && !failed ? (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          recyclingKey={`${exercise?.id}-${frame}`}
          accessibilityLabel={exercise?.name}
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name="barbell" size={iconSize} color={colors.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
