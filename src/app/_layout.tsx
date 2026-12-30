import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplash } from '@/components/AnimatedSplash';
import { Button } from '@/components/Button';
import { AppDataProvider, useAppData } from '@/lib/app-data';
import { initCrashReporting, reportError } from '@/lib/crash-reporting';
import { CustomRemindersProvider } from '@/lib/custom-reminders';
import { RoutinesProvider, useRoutines } from '@/lib/routines-store';
import { useWarmPhotoCache } from '@/lib/photo-cache';
import { useReminderSync } from '@/lib/reminders';
import { RevealContext } from '@/lib/reveal';
import { ScheduleProvider } from '@/lib/schedule-store';
import { useStartupPermissions } from '@/lib/startup-permissions';
import { useStorageWarning } from '@/lib/use-storage-warning';
import { colors, space } from '@/lib/theme';

// Keep the native splash up until the animated splash has drawn its first frame.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Crash reporting is off unless a DSN is configured (see docs/RELEASE.md).
initCrashReporting();

/** Shown instead of a blank screen if something crashes while rendering. Doesn't rely on any provider. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <View style={styles.crash}>
      <Text style={styles.crashTitle} accessibilityRole="header">
        Something went wrong
      </Text>
      <Button
        label="Try again"
        onPress={() => {
          retry();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  crash: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg },
  crashTitle: { color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
});

function AppShell() {
  const { loaded: appDataLoaded } = useAppData();
  const { loaded: routinesLoaded } = useRoutines();
  const [splashDone, setSplashDone] = useState(false);
  const [revealed, setRevealed] = useState(false);

  // Permission prompts wait until the splash is gone so they appear over the app.
  useStartupPermissions(splashDone);
  useReminderSync();
  useWarmPhotoCache();
  useStorageWarning();

  return (
    <RevealContext.Provider value={revealed}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackTitle: 'Back',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="routine/[id]" options={{ title: 'Routine' }} />
        <Stack.Screen name="workouts" options={{ title: 'Choose workout' }} />
        <Stack.Screen name="exercise/[key]" options={{ title: 'Workout' }} />
        <Stack.Screen name="templates" options={{ title: 'Starter routines' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
        <Stack.Screen name="reminders" options={{ title: 'Reminders' }} />
        <Stack.Screen name="play/[id]" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
      {!splashDone && (
        <AnimatedSplash
          ready={appDataLoaded && routinesLoaded}
          onExitStart={() => setRevealed(true)}
          onFinish={() => setSplashDone(true)}
        />
      )}
    </RevealContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppDataProvider>
        <RoutinesProvider>
          <ScheduleProvider>
            <CustomRemindersProvider>
              <AppShell />
            </CustomRemindersProvider>
          </ScheduleProvider>
        </RoutinesProvider>
      </AppDataProvider>
    </SafeAreaProvider>
  );
}
