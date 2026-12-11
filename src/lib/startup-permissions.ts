import { useEffect } from 'react';

import { useAppData } from './app-data';
import { ensureNotificationPermission } from './notifications';
import { usePersistentState } from './persist';

/**
 * Asks for every permission the app uses, once, at first launch:
 * - read access to steps and calories in Google Health Connect (Android)
 * - notifications, for workout reminders and the "rest over" alert
 * Later launches don't nag: Home keeps a "Connect" button, and reminders are switched on in the User tab.
 */
export function useStartupPermissions(enabled: boolean) {
  const { healthStatus, connectHealth } = useAppData();
  const [healthAsked, setHealthAsked, healthAskedLoaded] = usePersistentState('gym_hop.permissionsAsked.v2', false);
  const [notificationsAsked, setNotificationsAsked, notificationsAskedLoaded] = usePersistentState(
    'gym_hop.notificationsAsked.v1',
    false,
  );

  useEffect(() => {
    if (!enabled || !healthAskedLoaded || healthAsked) return;
    if (healthStatus !== 'needs-permission') return;
    setHealthAsked(true);
    connectHealth();
  }, [enabled, healthAskedLoaded, healthAsked, healthStatus, connectHealth, setHealthAsked]);

  useEffect(() => {
    if (!enabled || !notificationsAskedLoaded || notificationsAsked) return;
    setNotificationsAsked(true);
    ensureNotificationPermission(true);
  }, [enabled, notificationsAskedLoaded, notificationsAsked, setNotificationsAsked]);
}
