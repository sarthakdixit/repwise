import { useState } from 'react';
import { StyleSheet, TextInput, type StyleProp, type TextStyle } from 'react-native';

import { colors, radius } from '@/lib/theme';

type Props = {
  value: number;
  onChange: (value: number) => void;
  decimal?: boolean;
  max?: number;
  /** Show an empty box (with the placeholder) while the value is 0. */
  blankZero?: boolean;
  placeholder?: string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
};

function formatValue(value: number, blankZero?: boolean): string {
  return blankZero && value === 0 ? '' : String(value);
}

/**
 * Numeric input that lets the user clear the field while typing and
 * commits a clean number back to the parent.
 */
export function NumberField({
  value,
  onChange,
  decimal,
  max = 9999,
  blankZero,
  placeholder,
  style,
  accessibilityLabel,
}: Props) {
  // While the field is focused it shows what the user is typing (so it can be momentarily empty);
  // otherwise it always mirrors the value from the parent, e.g. a freshly copied set.
  const [typed, setTyped] = useState('');
  const [focused, setFocused] = useState(false);
  const text = focused ? typed : formatValue(value, blankZero);

  const handleChange = (raw: string) => {
    const cleaned = decimal ? raw.replace(',', '.').replace(/[^0-9.]/g, '') : raw.replace(/[^0-9]/g, '');
    setTyped(cleaned);
    const n = parseFloat(cleaned);
    onChange(Number.isFinite(n) ? Math.min(n, max) : 0);
  };

  return (
    <TextInput
      value={text}
      onChangeText={handleChange}
      onFocus={() => {
        setTyped(formatValue(value, blankZero));
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      maxLength={7}
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      style={[styles.input, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.cardAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    textAlign: 'center',
    minWidth: 64,
  },
});
