import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { prefersReducedMotion, useNativeDriver } from '@/lib/animate';
import { RevealContext } from '@/lib/reveal';

type Props = {
  children: ReactNode;
  /** Wait this long (ms) before starting, handy for staggering a list. */
  delay?: number;
  duration?: number;
  /** Starts this many pixels lower and slides up. */
  distance?: number;
  /** Starts at this scale and grows to full size. */
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
};

/** Fades and slides its content in once when it first appears. */
export function FadeInView({ children, delay = 0, duration = 450, distance = 18, scaleFrom = 1, style }: Props) {
  const revealed = useContext(RevealContext);
  const [progress] = useState(() => new Animated.Value(prefersReducedMotion() ? 1 : 0));

  useEffect(() => {
    if (prefersReducedMotion()) {
      progress.setValue(1);
      return;
    }
    if (!revealed) return; // stay hidden until the splash is leaving
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, delay, duration, revealed]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [scaleFrom, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
