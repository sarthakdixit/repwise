import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { prefersReducedMotion } from '@/lib/animate';
import { colors } from '@/lib/theme';

type Props = {
  progress: number;
  /** How long the fill takes to reach a new value. */
  duration?: number;
  linear?: boolean;
};

/** Progress bar whose fill glides to each new value (and grows in on first show). */
export function ProgressBar({ progress, duration = 500, linear }: Props) {
  const clamped = Math.min(1, Math.max(0, progress));
  const pct = Math.round(clamped * 100);
  const [fill] = useState(() => new Animated.Value(prefersReducedMotion() ? clamped : 0));

  useEffect(() => {
    if (prefersReducedMotion()) {
      fill.setValue(clamped);
      return;
    }
    const anim = Animated.timing(fill, {
      toValue: clamped,
      duration,
      easing: linear ? Easing.linear : Easing.out(Easing.cubic),
      useNativeDriver: false, // animates width
    });
    anim.start();
    return () => anim.stop();
  }, [fill, clamped, duration, linear]);

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <Animated.View
        style={[styles.fill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.accent },
});
