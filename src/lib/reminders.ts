import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAppData } from './app-data';
import { useCustomReminders, reminderSlots } from './custom-reminders';
import { syncCustomReminders, syncReminders } from './notifications';
import { useRoutines } from './routines-store';
import { useSchedule } from './schedule-store';

/** "8:00 AM" for a time given as minutes after midnight. */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Keeps scheduled reminders matching the calendar and the reminder settings. Runs when plans or settings
 * change and whenever the app comes back to the foreground (which also tops up the weeks ahead).
 */
export function useReminderSync() {
  const { profile, loaded: appLoaded } = useAppData();
  const { itemsForDate, loaded: scheduleLoaded } = useSchedule();
  const { loaded: routinesLoaded } = useRoutines();
  const { reminderOn, reminderMinutes } = profile;
  const { reminders, loaded: remindersLoaded } = useCustomReminders();
  // Until everything has loaded, the settings are the defaults (reminders off, no plans), and syncing then would
  // cancel every reminder that was scheduled on the last launch just to schedule them again a moment later.
  const ready = appLoaded && scheduleLoaded && routinesLoaded;

  useEffect(() => {
    if (!ready) return;
    const plan = { enabled: reminderOn, minutes: reminderMinutes, itemsForDate };
    syncReminders(plan);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncReminders(plan);
    });
    return () => sub.remove();
  }, [ready, reminderOn, reminderMinutes, itemsForDate]);

  useEffect(() => {
    if (!remindersLoaded) return;
    const plans = reminders
      .filter((r) => r.enabled && r.title.trim())
      .map((r) => ({ id: r.id, title: r.title.trim(), slots: reminderSlots(r) }));
    // Typing a name changes the reminder on every key, so wait for a pause before touching the schedule.
    const timer = setTimeout(() => syncCustomReminders(plans), 700);
    // Coming back to the app is when a just-granted notification permission can be used.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncCustomReminders(plans);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [reminders, remindersLoaded]);
}
