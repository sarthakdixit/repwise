import { Platform } from 'react-native';

import type { ScheduleItem } from './schedule-store';

type Notif = typeof import('expo-notifications');

const CHANNEL_ID = 'default';
/** Android: "rest over" gets its own louder channel, with a vibration pattern (a channel's settings can't be changed once made). */
const REST_CHANNEL_ID = 'rest';
/** Android: the quiet, always-there "workout in progress" notification. */
const WORKOUT_CHANNEL_ID = 'workout';
/** Fixed id, so every update replaces the one notification instead of stacking new ones. */
const WORKOUT_NOTIFICATION_ID = 'workout-active';
/** How far ahead workout reminders are scheduled; they are refreshed whenever the app opens. */
const REMINDER_DAYS = 56;
/**
 * iOS keeps at most 64 pending notifications, so stay well under it: up to 24 workout reminders (about three
 * weeks of plans) and 36 repeating time slots for the user's own reminders, leaving room for the rest alert.
 */
const MAX_REMINDERS = 24;
export const MAX_CUSTOM_SLOTS = 36;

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
            const kind = notification.request.content.data?.kind;
            // "Rest over" duplicates the in-app buzz, so only show it when the app is in the background.
            if (kind === 'rest') {
              return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
            }
            // The workout status stays in the tray (quietly) even while the app is open, so it's already
            // there when the app is minimized.
            if (kind === 'workout') {
              return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
            }
            return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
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
          await N.setNotificationChannelAsync(WORKOUT_CHANNEL_ID, {
            name: 'Workout in progress',
            importance: N.AndroidImportance.LOW,
            sound: null,
            vibrationPattern: null,
            showBadge: false,
          });
        }
        // A workout notification left over from a previous run (the app was closed mid-workout) is stale.
        N.dismissNotificationAsync(WORKOUT_NOTIFICATION_ID).catch(() => {});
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

/**
 * Notifies at `endsAt` (ms) that rest (or a timed set) is over. Returns an id to cancel with,
 * or null if it couldn't be scheduled.
 */
export async function scheduleRestEnd(endsAt: number, body: string, title = 'Rest over'): Promise<string | null> {
  const N = await load();
  if (!N || !(await ensureNotificationPermission(false))) return null;
  const seconds = Math.round((endsAt - Date.now()) / 1000);
  if (seconds < 1) return null;
  try {
    return await N.scheduleNotificationAsync({
      content: { title, body, sound: true, data: { kind: 'rest' } },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: REST_CHANNEL_ID },
    });
  } catch {
    return null;
  }
}

/**
 * A progress bar made of text, like "█████░░░░░░░". The notifications Expo provides can't draw a real progress
 * bar, so the workout notification shows this instead.
 */
export function progressText(fraction: number, segments = 12): string {
  const filled = Number.isFinite(fraction) ? Math.round(Math.min(1, Math.max(0, fraction)) * segments) : 0;
  return '█'.repeat(filled) + '░'.repeat(segments - filled);
}

let statusVersion = 0;

/**
 * Shows (or updates) the "workout in progress" notification: what you're on right now. On Android it can't be
 * swiped away while the workout runs. Tapping it brings the app back to the workout.
 */
export async function showWorkoutStatus(title: string, body: string): Promise<void> {
  // Each call takes a number; if a newer call (or a clear) happened while this one was waiting, it gives up, so a
  // late update can't bring back a notice that was just removed, or overwrite a newer one.
  const mine = ++statusVersion;
  const N = await load();
  if (!N || !(await ensureNotificationPermission(false))) return;
  if (mine !== statusVersion) return;
  try {
    await N.scheduleNotificationAsync({
      identifier: WORKOUT_NOTIFICATION_ID,
      content: { title, body, sound: false, sticky: true, autoDismiss: false, data: { kind: 'workout' } },
      trigger: { channelId: WORKOUT_CHANNEL_ID },
    });
  } catch {
    // The tray is a convenience; the workout itself doesn't depend on it.
  }
}

/** Removes the workout notification (the workout finished or was ended). */
export async function clearWorkoutStatus(): Promise<void> {
  statusVersion += 1;
  const N = await load();
  try {
    await N?.dismissNotificationAsync(WORKOUT_NOTIFICATION_ID);
  } catch {
    // Already gone.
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

/**
 * Reminder syncs read what is scheduled, then cancel and add, and each has several steps in between. Two running at
 * once (a quick edit, or the app coming back to the front) would each act on a stale picture and could cancel each
 * other's work or leave duplicates, so they run one after another.
 */
let syncChain: Promise<void> = Promise.resolve();
function enqueueSync(task: () => Promise<void>): Promise<void> {
  const run = syncChain.then(task, task);
  syncChain = run.catch(() => {});
  return run;
}

export type CustomReminderPlan = {
  id: string;
  title: string;
  /** Times of day, in minutes after midnight, it goes off every day. */
  slots: number[];
};

/**
 * Makes the scheduled custom reminders (e.g. "Drink water") match the plans: one repeating daily notification per
 * time slot. Slots that are already scheduled are left alone, so typing a name or reopening the app doesn't cancel
 * and recreate them.
 */
export function syncCustomReminders(plans: CustomReminderPlan[]): Promise<void> {
  return enqueueSync(() => syncCustomRemindersNow(plans));
}

async function syncCustomRemindersNow(plans: CustomReminderPlan[]): Promise<void> {
  const N = await load();
  if (!N) return;
  try {
    const pending = (await N.getAllScheduledNotificationsAsync()).filter((n) => n.content.data?.kind === 'custom');

    const wanted = new Map<string, { title: string; hour: number; minute: number }>();
    if (plans.length > 0 && (await ensureNotificationPermission(false))) {
      for (const plan of plans) {
        for (const slot of plan.slots) {
          if (wanted.size >= MAX_CUSTOM_SLOTS) break;
          wanted.set(`${plan.id}@${slot}`, { title: plan.title, hour: Math.floor(slot / 60), minute: slot % 60 });
        }
      }
    }

    const kept = new Set<string>();
    const stale: string[] = [];
    for (const n of pending) {
      const key = n.content.data?.key;
      if (typeof key === 'string' && !kept.has(key) && wanted.get(key)?.title === n.content.title) kept.add(key);
      else stale.push(n.identifier);
    }
    await Promise.all(stale.map((id) => N.cancelScheduledNotificationAsync(id)));

    for (const [key, slot] of wanted) {
      if (kept.has(key)) continue;
      await N.scheduleNotificationAsync({
        content: { title: slot.title, data: { kind: 'custom', key } },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DAILY,
          hour: slot.hour,
          minute: slot.minute,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch {
    // Reminders are a convenience; a scheduling failure shouldn't affect anything else.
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
export function syncReminders(plan: ReminderPlan): Promise<void> {
  return enqueueSync(() => syncRemindersNow(plan));
}

async function syncRemindersNow({ enabled, minutes, itemsForDate }: ReminderPlan): Promise<void> {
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
