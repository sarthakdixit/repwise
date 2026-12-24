import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { prefersReducedMotion, useNativeDriver } from '@/lib/animate';
import { colors, radius } from '@/lib/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

type Props = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'md' | 'lg';
};

/** Text (or icon) color that goes with a button variant. */
export function variantColor(variant: ButtonVariant): string {
  return variant === 'primary' ? colors.accentText : variant === 'danger' ? colors.danger : colors.text;
}

export function Button({ label, onPress, variant = 'primary', disabled, style, size = 'md' }: Props) {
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
        onPressIn={() => press(0.95)}
        onPressOut={() => press(1)}
        style={[styles.base, size === 'lg' && styles.lg, variantStyles[variant], disabled && { opacity: 0.4 }]}
      >
        <Text
          style={[
            styles.label,
            size === 'lg' && { fontSize: 18 },
            { color: variantColor(variant) },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 48, // comfortable to tap
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { paddingVertical: 18, borderRadius: radius.lg },
  label: { fontSize: 15, fontWeight: '700' },
});

export const variantStyles = StyleSheet.create({
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.danger },
  ghost: { backgroundColor: 'transparent' },
});
