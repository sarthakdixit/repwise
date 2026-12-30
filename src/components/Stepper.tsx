import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space } from '@/lib/theme';

type Props = {
  /** The current value, already written out ("8:00 AM", "2 h"). */
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  /** What a screen reader says for the two buttons, e.g. "Earlier" and "Later". */
  minusLabel: string;
  plusLabel: string;
  minWidth?: number;
};

/** A value with a round − and + button either side. */
export function Stepper({ value, onMinus, onPlus, minusLabel, plusLabel, minWidth = 78 }: Props) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={minusLabel} hitSlop={6} onPress={onMinus} style={styles.btn}>
        <Text style={styles.glyph}>−</Text>
      </Pressable>
      <Text style={[styles.value, { minWidth }]} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={plusLabel} hitSlop={6} onPress={onPlus} style={styles.btn}>
        <Text style={styles.glyph}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  btn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardAlt,
  },
  glyph: { color: colors.text, fontSize: 18, fontWeight: '700' },
  value: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
});
