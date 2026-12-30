import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Stepper } from '@/components/Stepper';
import { useAppData } from '@/lib/app-data';
import { ensureNotificationPermission } from '@/lib/notifications';
import { formatMinutes } from '@/lib/reminders';
import { colors, radius, space } from '@/lib/theme';

const STEP_MINUTES = 30;

/** Turns workout reminders on or off and sets the time of day. Reminders are sent on the days planned in the calendar. */
export function RemindersCard() {
  const { profile, updateProfile } = useAppData();
  const [notice, setNotice] = useState<string | null>(null);

  const toggle = async (on: boolean) => {
    if (on && !(await ensureNotificationPermission(true))) {
      setNotice('Allow notifications in your phone settings.');
      return;
    }
    setNotice(null);
    updateProfile({ reminderOn: on });
  };

  const shiftTime = (delta: number) =>
    updateProfile({ reminderMinutes: (profile.reminderMinutes + delta + 24 * 60) % (24 * 60) });

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={[styles.label, { flex: 1 }]}>Workout reminders</Text>
        <Switch
          value={profile.reminderOn}
          onValueChange={toggle}
          accessibilityLabel="Workout reminders"
          trackColor={{ false: colors.border, true: colors.accent }}
          thumbColor={colors.text}
        />
      </View>

      {profile.reminderOn && (
        <View style={styles.row}>
          <Text style={[styles.muted, { flex: 1 }]}>Remind me at</Text>
          <Stepper
            value={formatMinutes(profile.reminderMinutes)}
            minusLabel="Earlier"
            plusLabel="Later"
            onMinus={() => shiftTime(-STEP_MINUTES)}
            onPlus={() => shiftTime(STEP_MINUTES)}
          />
        </View>
      )}

      {notice && <Text style={styles.notice}>{notice}</Text>}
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
    gap: space.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14 },
  notice: { color: colors.danger, fontSize: 13 },
});
