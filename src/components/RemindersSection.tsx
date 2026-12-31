import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { FadeInView } from '@/components/FadeInView';
import { IconButton } from '@/components/IconButton';
import { RemindersCard } from '@/components/RemindersCard';
import { Stepper } from '@/components/Stepper';
import { animateNextLayout } from '@/lib/animate';
import { confirmAction } from '@/lib/confirm';
import {
  formatEvery,
  MAX_EVERY,
  MIN_EVERY,
  REMINDER_STEP,
  reminderSlots,
  useCustomReminders,
  type CustomReminder,
} from '@/lib/custom-reminders';
import { ensureNotificationPermission, MAX_CUSTOM_SLOTS } from '@/lib/notifications';
import { formatMinutes } from '@/lib/reminders';
import { colors, radius, space } from '@/lib/theme';

/**
 * Everything about reminders, for the User tab: the workout reminder, any reminders the user made (such as
 * "Drink water", repeating through a time range), and a button to add another.
 */
export function RemindersSection() {
  const { reminders, addReminder, updateReminder, removeReminder } = useCustomReminders();
  const [notice, setNotice] = useState<string | null>(null);
  // Phones limit how many notifications an app can have waiting, so only so many reminder times are scheduled.
  const slotsInUse = reminders.reduce((n, r) => (r.enabled && r.title.trim() ? n + reminderSlots(r).length : n), 0);

  const add = async () => {
    animateNextLayout();
    addReminder();
    // Browsers can't show these, so there's nothing to ask for there.
    if (Platform.OS !== 'web') {
      setNotice((await ensureNotificationPermission(true)) ? null : 'Allow notifications in your phone settings.');
    }
  };

  const remove = (r: CustomReminder) =>
    confirmAction('Delete reminder?', `"${r.title.trim() || 'This reminder'}" will be removed.`, 'Delete', () => {
      animateNextLayout();
      removeReminder(r.id);
    });

  return (
    <View style={styles.section}>
      <RemindersCard />

      {reminders.map((r, i) => (
        <FadeInView key={r.id} delay={Math.min(i, 5) * 60} style={styles.card}>
          <View style={styles.row}>
            <TextInput
              value={r.title}
              onChangeText={(title) => updateReminder(r.id, { title })}
              placeholder="Reminder name"
              placeholderTextColor={colors.muted}
              maxLength={60}
              accessibilityLabel="Reminder name"
              style={styles.titleInput}
            />
            <Switch
              value={r.enabled}
              onValueChange={(enabled) => updateReminder(r.id, { enabled })}
              accessibilityLabel={`${r.title || 'Reminder'} on or off`}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.text}
            />
          </View>

          <View style={styles.row}>
            <Text style={[styles.label, { flex: 1 }]}>Every</Text>
            <Stepper
              value={formatEvery(r.everyMinutes)}
              minusLabel="Shorter gap"
              plusLabel="Longer gap"
              onMinus={() => updateReminder(r.id, { everyMinutes: Math.max(MIN_EVERY, r.everyMinutes - REMINDER_STEP) })}
              onPlus={() => updateReminder(r.id, { everyMinutes: Math.min(MAX_EVERY, r.everyMinutes + REMINDER_STEP) })}
            />
          </View>

          <View style={styles.row}>
            <Text style={[styles.label, { flex: 1 }]}>From</Text>
            <Stepper
              value={formatMinutes(r.startMinutes)}
              minusLabel="Start earlier"
              plusLabel="Start later"
              onMinus={() => updateReminder(r.id, { startMinutes: r.startMinutes - REMINDER_STEP })}
              onPlus={() => updateReminder(r.id, { startMinutes: r.startMinutes + REMINDER_STEP })}
            />
          </View>

          <View style={styles.row}>
            <Text style={[styles.label, { flex: 1 }]}>Until</Text>
            <Stepper
              value={formatMinutes(r.endMinutes)}
              minusLabel="End earlier"
              plusLabel="End later"
              onMinus={() => updateReminder(r.id, { endMinutes: r.endMinutes - REMINDER_STEP })}
              onPlus={() => updateReminder(r.id, { endMinutes: r.endMinutes + REMINDER_STEP })}
            />
          </View>

          <View style={styles.row}>
            <Text style={[styles.muted, { flex: 1 }]}>{reminderSlots(r).length} a day</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${r.title || 'reminder'}`}
              onPress={() => remove(r)}
              hitSlop={10}
              style={styles.deleteBtn}
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </Pressable>
          </View>
        </FadeInView>
      ))}

      {notice && <Text style={styles.notice}>{notice}</Text>}
      {slotsInUse > MAX_CUSTOM_SLOTS && (
        <Text style={styles.notice}>
          Only {MAX_CUSTOM_SLOTS} reminder times a day fit, so the last reminders will be cut short. Make the gaps longer
          or turn one off.
        </Text>
      )}

      <IconButton icon="add" label="Add reminder" variant="secondary" onPress={add} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.lg },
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
  titleInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  deleteBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  notice: { color: colors.danger, fontSize: 13, textAlign: 'center' },
});
