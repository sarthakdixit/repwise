import { StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/lib/theme';

export type ChartPoint = { label: string; value: number; highlight?: boolean };

type Props = {
  data: ChartPoint[];
  height?: number;
  /** How a value is written above its bar (only when there are few enough bars to fit). */
  formatValue?: (value: number) => string;
};

/** Small dependency-free bar chart. Bars are scaled between the lowest and highest value so changes are visible. */
export function MiniChart({ data, height = 120, formatValue = (v) => String(v) }: Props) {
  if (data.length === 0) return null;

  const values = data.map((d) => d.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  // Start the scale a little below the lowest value, otherwise small gains would look flat.
  const floor = data.length > 1 ? Math.max(0, min - (max - min) * 0.6 - max * 0.05) : 0;
  const span = Math.max(max - floor, 1e-6);
  const showValues = data.length <= 8;
  // Dates for every bar don't fit on a long chart: label the first, middle and last.
  const labelAt = (i: number) => data.length <= 8 || i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2);

  return (
    <View style={styles.chart} accessibilityRole="image" accessibilityLabel={`Chart of ${data.length} entries`}>
      <View style={[styles.bars, { height }]}>
        {data.map((d, i) => (
          <View key={i} style={styles.col}>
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
                    height: Math.max(4, ((d.value - floor) / span) * (height - (showValues ? 18 : 0))),
                    backgroundColor: d.highlight ? colors.accent : colors.border,
                  },
                ]}
              />
            </View>
          </View>
        ))}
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
}

const styles = StyleSheet.create({
  chart: { gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 2 },
  value: { color: colors.muted, fontSize: 10 },
  track: { width: '100%', flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '80%', borderRadius: radius.sm / 2, minWidth: 3 },
  labels: { flexDirection: 'row', gap: 4 },
  label: { flex: 1, color: colors.muted, fontSize: 10, textAlign: 'center' },
});
