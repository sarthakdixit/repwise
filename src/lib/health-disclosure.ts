import { Alert, Platform } from 'react-native';

/**
 * A plain explanation shown just before Android's Health Connect permission screen, as Google Play requires:
 * what is read, why, and where it goes. Resolves true if the user chooses to continue.
 */
export function showHealthDisclosure(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(false);
  return new Promise((resolve) => {
    Alert.alert(
      'Steps and calories',
      'Repwise reads your steps and calories burned from Health Connect to show your daily activity. This data stays on your phone and is never shared.',
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
