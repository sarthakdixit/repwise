import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { variantColor, variantStyles, type ButtonVariant } from '@/components/Button';
import { prefersReducedMotion, useNativeDriver } from '@/lib/animate';
import { radius } from '@/lib/theme';

type Props = {
  icon: ComponentProps<typeof Ionicons>['name'];
  /** What a screen reader says; there is no visible text. */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'md' | 'lg';
};

/** A button that shows only an icon. Same look and press animation as `Button`. */
export function IconButton({ icon, label, onPress, variant = 'secondary', disabled, style, size = 'md' }: Props) {
  const [scale] = useState(() => new Animated.Value(1));

  const press = (to: number) => {
    if (prefersReducedMotion()) return;
    Animated.spring(scale, { toValue: to, friction: 6, tension: 220, useNativeDriver }).start();
  };

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => press(0.92)}
        onPressOut={() => press(1)}
        style={[styles.base, size === 'lg' && styles.lg, variantStyles[variant], disabled && { opacity: 0.4 }]}
      >
        <Ionicons name={icon} size={size === 'lg' ? 28 : 22} color={variantColor(variant)} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { minHeight: 60, minWidth: 60, borderRadius: radius.lg },
});
