import type { Permission } from 'react-native-health-connect';
import { Linking, Platform, TurboModuleRegistry } from 'react-native';

/**
 * Steps and calories from Google's Health Connect (Android only).
 * Google Fit's REST API is being retired, and Health Connect is its on-device replacement.
 * The native module is loaded lazily so web and iOS never touch it.
 */
type HealthConnect = typeof import('react-native-health-connect');

export type HealthAvailability =
  | 'ready'
  | 'update-required'
  | 'unavailable'
  | 'unsupported'
  /** Android, but this app binary was built without the Health Connect module (e.g. Expo Go). */
  | 'needs-dev-build';

export type HealthSnapshot = {
  steps: number | null;
  activeKcal: number | null;
  totalKcal: number | null;
};

const PERMISSIONS: Permission[] = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'TotalCaloriesBurned' },
];

const HEALTH_CONNECT_PACKAGE = 'com.google.android.apps.healthdata';

/**
 * Importing the library throws when its native module isn't in the app binary
 * (Expo Go never has it), so check for the module first. `get` returns null instead of throwing.
 */
function hasNativeModule(): boolean {
  return TurboModuleRegistry.get('HealthConnect') != null;
}

async function load(): Promise<HealthConnect | null> {
  if (Platform.OS !== 'android' || !hasNativeModule()) return null;
  return import('react-native-health-connect');
}

export async function getAvailability(): Promise<HealthAvailability> {
  if (Platform.OS !== 'android') return 'unsupported';
  if (!hasNativeModule()) return 'needs-dev-build';
  const hc = await load();
  if (!hc) return 'unsupported';
  const status = await hc.getSdkStatus();
  if (status === hc.SdkAvailabilityStatus.SDK_AVAILABLE) return 'ready';
  if (status === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update-required';
  return 'unavailable';
}

/** Shows Health Connect's permission screen. Resolves once the user has answered. */
export async function requestAccess(): Promise<void> {
  const hc = await load();
  if (!hc) return;
  await hc.initialize();
  await hc.requestPermission(PERMISSIONS);
}

/**
 * Today's totals (since local midnight), or null when the user hasn't granted any access yet.
 * A value is null when that one data type isn't granted or has no source.
 */
export async function readToday(): Promise<HealthSnapshot | null> {
  const hc = await load();
  if (!hc) return null;
  await hc.initialize();

  const granted = new Set<string>(
    (await hc.getGrantedPermissions()).map((p) => ('recordType' in p ? p.recordType : '')),
  );
  if (!PERMISSIONS.some((p) => granted.has(p.recordType))) return null;

  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const timeRangeFilter = {
    operator: 'between' as const,
    startTime: midnight.toISOString(),
    endTime: now.toISOString(),
  };

  const safe = async (type: string, read: () => Promise<number>): Promise<number | null> => {
    if (!granted.has(type)) return null;
    try {
      return await read();
    } catch {
      return null;
    }
  };

  const [steps, activeKcal, totalKcal] = await Promise.all([
    safe('Steps', async () => (await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter })).COUNT_TOTAL),
    safe(
      'ActiveCaloriesBurned',
      async () =>
        (await hc.aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter })).ACTIVE_CALORIES_TOTAL
          .inKilocalories,
    ),
    safe(
      'TotalCaloriesBurned',
      async () =>
        (await hc.aggregateRecord({ recordType: 'TotalCaloriesBurned', timeRangeFilter })).ENERGY_TOTAL.inKilocalories,
    ),
  ]);

  return { steps, activeKcal, totalKcal };
}

/**
 * Steps for each of the last `days` days, oldest first (the last item is today so far).
 * Null when the steps permission hasn't been granted. A day that can't be read counts as 0.
 */
export async function readStepHistory(days: number): Promise<number[] | null> {
  const hc = await load();
  if (!hc) return null;
  await hc.initialize();
  const granted = (await hc.getGrantedPermissions()).some((p) => 'recordType' in p && p.recordType === 'Steps');
  if (!granted) return null;

  const now = new Date();
  return Promise.all(
    Array.from({ length: days }, async (_, i) => {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i));
      const end = i === days - 1 ? now : new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      try {
        const result = await hc.aggregateRecord({
          recordType: 'Steps',
          timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
        });
        return result.COUNT_TOTAL;
      } catch {
        return 0;
      }
    }),
  );
}

export async function openHealthSettings(): Promise<void> {
  const hc = await load();
  hc?.openHealthConnectSettings();
}

/** For devices (Android 13 and older) that don't have Health Connect yet, or need an update. */
export function openHealthConnectInStore(): void {
  Linking.openURL(`market://details?id=${HEALTH_CONNECT_PACKAGE}`).catch(() =>
    Linking.openURL(`https://play.google.com/store/apps/details?id=${HEALTH_CONNECT_PACKAGE}`).catch(() => {}),
  );
}
