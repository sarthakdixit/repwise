import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

const useNativeDriver = Platform.OS !== 'web';
const FADE_OUT_MS = 400;

type Props = {
  /** True once saved data has loaded, so the app underneath is ready to show. */
  ready: boolean;
  /** Called when the splash begins fading out, so the app can start its own entrance. */
  onExitStart: () => void;
  onFinish: () => void;
};

/**
 * Animated splash drawn over the app. The native splash is a plain dark screen;
 * it is hidden as soon as this view is laid out, so the two blend together.
 */
export function AnimatedSplash({ ready, onExitStart, onFinish }: Props) {
  // Keep the latest callbacks in refs so a parent re-render never restarts the fade-out.
  const exitStartRef = useRef(onExitStart);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    exitStartRef.current = onExitStart;
    finishRef.current = onFinish;
  });

  const [badge] = useState(() => new Animated.Value(0));
  const [title] = useState(() => new Animated.Value(0));
  const [overlay] = useState(() => new Animated.Value(1));
  const nativeHidden = useRef(false);
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    const intro = Animated.sequence([
      Animated.spring(badge, { toValue: 1, friction: 5, tension: 70, useNativeDriver }),
      Animated.timing(title, {
        toValue: 1,
        duration: 450,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.delay(550),
    ]);
    intro.start(({ finished }) => {
      if (finished) setIntroDone(true);
    });
    return () => intro.stop();
  }, [badge, title]);

  // Leave only after the intro has played and the app underneath has its data.
  useEffect(() => {
    if (!introDone || !ready) return;
    exitStartRef.current();
    const out = Animated.timing(overlay, { toValue: 0, duration: FADE_OUT_MS, useNativeDriver });
    out.start(({ finished }) => {
      if (finished) finishRef.current();
    });
    return () => out.stop();
  }, [introDone, ready, overlay]);

  const handleLayout = () => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    SplashScreen.hide();
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[styles.root, { opacity: overlay }]}
      accessibilityLabel="Repwise is loading"
    >
      <Animated.View
        style={[
          styles.badge,
          {
            opacity: badge.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { scale: badge.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
              { rotate: badge.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) },
            ],
          },
        ]}
      >
        <Dumbbell />
      </Animated.View>

      <Animated.View
        style={{
          alignItems: 'center',
          opacity: title,
          transform: [{ translateY: title.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
        }}
      >
        <Text style={styles.title}>Repwise</Text>
      </Animated.View>
    </Animated.View>
  );
}

/** Drawn from plain shapes so the splash never waits on an icon font to load. */
function Dumbbell() {
  return (
    <View style={styles.dumbbell}>
      <View style={[styles.plate, { height: 26 }]} />
      <View style={[styles.plate, { height: 42, marginLeft: 3 }]} />
      <View style={styles.bar} />
      <View style={[styles.plate, { height: 42 }]} />
      <View style={[styles.plate, { height: 26, marginLeft: 3 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dumbbell: { flexDirection: 'row', alignItems: 'center' },
  plate: { width: 10, borderRadius: 4, backgroundColor: colors.accentText },
  bar: { width: 30, height: 8, backgroundColor: colors.accentText },
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  badge: {
    width: 128,
    height: 128,
    borderRadius: 40,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 38, fontWeight: '800', letterSpacing: 0.5 },
});
