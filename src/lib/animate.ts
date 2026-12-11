import { AccessibilityInfo, LayoutAnimation, Platform } from 'react-native';

/** Native driver isn't available on web, and width/left animations need JS anyway. */
export const useNativeDriver = Platform.OS !== 'web';

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((enabled) => {
    reduceMotion = enabled;
  })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
  reduceMotion = enabled;
});

/** True when the user has turned animations off in their device settings. */
export function prefersReducedMotion(): boolean {
  return reduceMotion;
}

/** Smoothly animates the next layout change, such as an item being added or removed. */
export function animateNextLayout(): void {
  if (reduceMotion) return;
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}
