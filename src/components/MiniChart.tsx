import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/lib/theme';

export type ChartPoint = { label: string; value: number; highlight?: boolean };

type Props = {
  data: ChartPoint[];
  height?: number;
  /** How a value is written above its bar (only when there are few enough bars to fit). */
  formatValue?: (value: number) => string;
  /** A horizontal line across the chart at this value (a target). The scale always makes room for it. */
  goal?: number;
  /** Bars start from zero, so their heights are in true proportion (and line up with `goal`). */
  fromZero?: boolean;
  /** Makes every bar tappable; called with the bar's position in `data`. */
  onSelect?: (index: number) => void;
};

const defaultFormat = (value: number) => String(value);

/** One bar's column: a plain View, or a button when the chart is tappable (a Pressable costs more, and charts can have 30 bars). */
function Column({
  interactive,
  onPress,
  label,
  selected,
  children,
}: {
  interactive: boolean;
  onPress: () => void;
  label: string;
  selected: boolean;
  children: ReactNode;
}) {
  if (!interactive) return <View style={styles.col}>{children}</View>;
  return (
    <Pressable
      style={styles.col}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      {children}
    </Pressable>
  );
}

/**
 * Small dependency-free bar chart. Unless `fromZero` is set, bars are scaled between the lowest and highest value
 * so small changes are visible.
 */
export const MiniChart = memo(function MiniChart({
  data,
  height = 120,
  formatValue = defaultFormat,
  goal,
  fromZero,
  onSelect,
}: Props) {
  if (data.length === 0) return null;

  const values = data.map((d) => d.value);
  const hasGoal = goal !== undefined && goal > 0;
  const max = Math.max(...values, hasGoal ? goal : 0);
  const min = Math.min(...values);
  // Start the scale a little below the lowest value, otherwise small gains would look flat.
  const floor = fromZero || data.length <= 1 ? 0 : Math.max(0, min - (max - min) * 0.6 - max * 0.05);
  const span = Math.max(max - floor, 1e-6);
  const showValues = data.length <= 8;
  const barArea = height - (showValues ? 18 : 0);
  // Dates for every bar don't fit on a long chart: label the first, middle and last.
  const labelAt = (i: number) => data.length <= 8 || i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2);

  return (
    <View style={styles.chart} accessibilityRole="image" accessibilityLabel={`Chart of ${data.length} entries`}>
      <View style={[styles.bars, { height }]}>
        {data.map((d, i) => (
          <Column
            key={i}
            interactive={!!onSelect}
            onPress={() => onSelect?.(i)}
            label={onSelect ? `${d.label}: ${formatValue(d.value)}` : ''}
            selected={!!d.highlight}
          >
            {showValues && (
              <Text style={styles.value} numberOfLines={1}>
                {formatValue(d.value)}
              </Text>
            )}
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(4, ((d.value - floor) / span) * barArea),
                    backgroundColor: d.highlight ? colors.accent : colors.border,
                  },
                ]}
              />
            </View>
          </Column>
        ))}
        {hasGoal && (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.goalLine, { bottom: ((goal - floor) / span) * barArea }]}
          />
        )}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <Text key={i} style={styles.label} numberOfLines={1}>
            {labelAt(i) ? d.label : ''}
          </Text>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  chart: { gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, position: 'relative' },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1, backgroundColor: colors.success },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 2 },
  value: { color: colors.muted, fontSize: 10 },
  track: { width: '100%', flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '80%', borderRadius: radius.sm / 2, minWidth: 3 },
  labels: { flexDirection: 'row', gap: 4 },
  label: { flex: 1, color: colors.muted, fontSize: 10, textAlign: 'center' },
});
