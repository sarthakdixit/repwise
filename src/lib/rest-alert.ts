import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

type AudioModule = typeof import('expo-audio');
type Player = ReturnType<AudioModule['createAudioPlayer']>;

/** Pause, buzz, pause, buzz, pause, longer buzz (ms). Android only; iOS vibrates once per call. */
const VIBRATION_PATTERN = [0, 250, 120, 250, 120, 500];

let player: Promise<Player | null> | null = null;

/** Sets the sound up once. Resolves null if audio isn't available, so the alert still vibrates. */
function loadPlayer(): Promise<Player | null> {
  if (!player) {
    player = (async () => {
      try {
        const audio = await import('expo-audio');
        // Mix with whatever is playing (music, podcasts) instead of stopping it, and still chime on silent.
        await audio.setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
        return audio.createAudioPlayer(require('../../assets/sounds/rest-end.wav'));
      } catch {
        return null;
      }
    })();
  }
  return player;
}

/** Loads the sound ahead of time so the first chime isn't late. Safe to call more than once. */
export function prepareRestAlert(): void {
  loadPlayer();
}

/** Chime and vibrate to say rest is over. */
export function playRestEndAlert(): void {
  if (Platform.OS === 'android') Vibration.vibrate(VIBRATION_PATTERN);
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

  loadPlayer().then((p) => {
    if (!p) return;
    try {
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // A sound that can't play shouldn't get in the way of the workout.
    }
  });
}
