import { Platform } from 'react-native';

type SentryModule = typeof import('@sentry/react-native');

let sentry: SentryModule | null = null;

/**
 * Starts crash reporting, but only in a release build where a DSN has been provided
 * (EXPO_PUBLIC_SENTRY_DSN). With no DSN this does nothing at all: the Sentry code isn't even loaded.
 *
 * What is sent: the error message and stack trace, the app version, and the phone model and OS version.
 * Not sent: names, emails, IP addresses (sendDefaultPii is off), screenshots, or any workout data.
 */
export async function initCrashReporting(): Promise<void> {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn || __DEV__ || Platform.OS === 'web') return;
  try {
    const Sentry = await import('@sentry/react-native');
    Sentry.init({
      dsn,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      maxBreadcrumbs: 20,
      // Console output and network calls can contain things we'd rather not send; keep taps and navigation.
      beforeBreadcrumb: (breadcrumb) =>
        breadcrumb.category === 'console' || breadcrumb.category === 'xhr' || breadcrumb.category === 'fetch'
          ? null
          : breadcrumb,
    });
    sentry = Sentry;
  } catch {
    // Crash reporting must never be the thing that crashes the app.
  }
}

/** Sends an error that the app caught itself (a no-op when crash reporting is off). */
export function reportError(error: unknown): void {
  try {
    sentry?.captureException(error);
  } catch {
    // ignore
  }
}
