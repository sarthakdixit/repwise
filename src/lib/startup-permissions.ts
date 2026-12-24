import { useEffect, useRef } from 'react';

import { useAppData } from './app-data';
import { ensureNotificationPermission } from './notifications';

/**
 * Asks for the permissions the app uses at every launch, for as long as they haven't been allowed:
 * - read access to steps and calories in Google Health Connect (Android)
 * - notifications, for workout reminders and the "rest over" alert
 * Anything already allowed is skipped, so once everything is granted nothing is shown. The two prompts come one
 * after the other, never on top of each other. (Android stops showing the notification prompt itself after it
 * has been refused twice; the prompt can only be turned back on in the phone's settings then.)
 */
export function useStartupPermissions(enabled: boolean) {
  const { healthStatus, connectHealth } = useAppData();
  const started = useRef(false);

  useEffect(() => {
    // Wait until the app knows whether Health Connect is usable here.
    if (!enabled || started.current || healthStatus === 'checking') return;
    started.current = true;
    (async () => {
      if (healthStatus === 'needs-permission') await connectHealth();
      await ensureNotificationPermission(true);
    })().catch(() => {});
  }, [enabled, healthStatus, connectHealth]);
}
