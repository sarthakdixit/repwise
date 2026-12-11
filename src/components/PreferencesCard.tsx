import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NumberField } from '@/components/NumberField';
import { useAppData } from '@/lib/app-data';
import { colors, radius, space } from '@/lib/theme';

const UNITS = ['kg', 'lb'] as const;

/** Weight unit, weekly workout goal and daily step goal. */
export function PreferencesCard() {
  const { profile, updateProfile } = useAppData();

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={[styles.label, { flex: 1 }]}>Weight unit</Text>
        <View style={styles.segmented} accessibilityRole="radiogroup">
          {UNITS.map((u) => {
            const selected = profile.unit === u;
            return (
              <Pressable
                key={u}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={u === 'kg' ? 'Kilograms' : 'Pounds'}
                onPress={() => updateProfile({ unit: u })}
                style={[styles.segment, selected && styles.segmentOn]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextOn]}>{u}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.row}>
        <Text style={[styles.label, { flex: 1 }]}>Workouts per week</Text>
        <NumberField
          value={profile.weeklyGoal}
          max={14}
          // A goal of 0 makes no sense, so blank or 0 falls back to 1.
          onChange={(weeklyGoal) => updateProfile({ weeklyGoal: Math.max(1, weeklyGoal) })}
          accessibilityLabel="Workouts per week"
          style={{ width: 90 }}
        />
      </View>

      <View style={styles.row}>
        <Text style={[styles.label, { flex: 1 }]}>Daily step goal</Text>
        <NumberField
          value={profile.stepGoal}
          max={100000}
          onChange={(stepGoal) => updateProfile({ stepGoal })}
          accessibilityLabel="Daily step goal"
          style={{ width: 110 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    padding: 3,
    gap: 3,
  },
  segment: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: radius.sm - 2,
  },
  segmentOn: { backgroundColor: colors.accent },
  segmentText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  segmentTextOn: { color: colors.accentText, fontWeight: '800' },
});
