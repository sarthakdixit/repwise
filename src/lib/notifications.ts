import { Platform } from 'react-native';

import type { ScheduleItem } from './schedule-store';

type Notif = typeof import('expo-notifications');

const CHANNEL_ID = 'default';
/** Android: "rest over" gets its own louder channel, with a vibration pattern (a channel's settings can't be changed once made). */
const REST_CHANNEL_ID = 'rest';
/** How far ahead workout reminders are scheduled; they are refreshed whenever the app opens. */
const REMINDER_DAYS = 56;
/** iOS keeps at most 64 pending notifications, so stay well under it. */
const MAX_REMINDERS = 50;

let configured: Promise<Notif | null> | null = null;

/** Loads the module once and sets it up. Returns null on web, where local notifications aren't supported. */
function load(): Promise<Notif | null> {
  if (Platform.OS === 'web') return Promise.resolve(null);
  if (!configured) {
    configured = (async () => {
      try {
        const N = await import('expo-notifications');
        N.setNotificationHandler({
          handleNotification: async (notification) => {
            // "Rest over" duplicates the in-app buzz, so only show it when the app is in the background.
            const isRest = notification.request.content.data?.kind === 'rest';
            return { shouldShowBanner: !isRest, shouldShowList: !isRest, shouldPlaySound: false, shouldSetBadge: false };
          },
        });
        if (Platform.OS === 'android') {
          // Android 13+ won't show the permission prompt until a channel exists.
          await N.setNotificationChannelAsync(CHANNEL_ID, {
            name: 'Reminders',
            importance: N.AndroidImportance.DEFAULT,
          });
          await N.setNotificationChannelAsync(REST_CHANNEL_ID, {
            name: 'Rest timer',
            importance: N.AndroidImportance.HIGH,
            sound: 'default',
            vibrationPattern: [0, 250, 120, 250, 120, 500],
          });
        }
        return N;
      } catch {
        return null;
      }
    })();
  }
  return configured;
}

/** True if notifications are allowed. With `ask`, shows the system prompt when it hasn't been answered. */
export async function ensureNotificationPermission(ask: boolean): Promise<boolean> {
  const N = await load();
  if (!N) return false;
  try {
    let status = await N.getPermissionsAsync();
    if (!status.granted && ask && status.canAskAgain) status = await N.requestPermissionsAsync();
    return status.granted;
  } catch {
    return false;
  }
}

/** Notifies at `endsAt` (ms) that rest is over. Returns an id to cancel with, or null if it couldn't be scheduled. */
export async function scheduleRestEnd(endsAt: number, body: string): Promise<string | null> {
  const N = await load();
  if (!N || !(await ensureNotificationPermission(false))) return null;
  const seconds = Math.round((endsAt - Date.now()) / 1000);
  if (seconds < 1) return null;
  try {
    return await N.scheduleNotificationAsync({
      content: { title: 'Rest over', body, sound: true, data: { kind: 'rest' } },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: REST_CHANNEL_ID },
    });
  } catch {
    return null;
  }
}

export async function cancelNotification(id: string | null): Promise<void> {
  if (!id) return;
  const N = await load();
  try {
    await N?.cancelScheduledNotificationAsync(id);
  } catch {
    // Already delivered or cancelled.
  }
}

type ReminderPlan = {
  enabled: boolean;
  /** Minutes after midnight. */
  minutes: number;
  itemsForDate: (d: Date) => ScheduleItem[];
};

/**
 * Makes the scheduled workout reminders match the plan: one per planned day over the next weeks, at the
 * chosen time. Reminders that are already right are left alone, so a routine edit or returning to the app
 * doesn't cancel and recreate dozens of notifications. A pending "rest over" notification is never touched.
 */
export async function syncReminders({ enabled, minutes, itemsForDate }: ReminderPlan): Promise<void> {
  const N = await load();
  if (!N) return;
  try {
    const pending = (await N.getAllScheduledNotificationsAsync()).filter((n) => n.content.data?.kind === 'reminder');

    const wanted = new Map<number, string>();
    if (enabled && (await ensureNotificationPermission(false))) {
      const now = new Date();
      for (let i = 0; i < REMINDER_DAYS && wanted.size < MAX_REMINDERS; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60);
        if (at.getTime() <= now.getTime()) continue;
        const items = itemsForDate(day);
        if (items.length === 0) continue;
        wanted.set(at.getTime(), items.map((item) => item.routine.name).join(', '));
      }
    }

    const kept = new Set<number>();
    const stale: string[] = [];
    for (const n of pending) {
      const at = n.content.data?.at;
      if (typeof at === 'number' && !kept.has(at) && wanted.get(at) === n.content.body) kept.add(at);
      else stale.push(n.identifier);
    }
    await Promise.all(stale.map((id) => N.cancelScheduledNotificationAsync(id)));

    for (const [at, body] of wanted) {
      if (kept.has(at)) continue;
      await N.scheduleNotificationAsync({
        content: { title: 'Workout today', body, data: { kind: 'reminder', at } },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_ID },
      });
    }
  } catch {
    // Reminders are a convenience; a scheduling failure shouldn't affect anything else.
  }
}
