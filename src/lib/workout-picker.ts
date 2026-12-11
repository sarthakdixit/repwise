import { router } from 'expo-router';

export type PickedWorkout = { name: string; exerciseId?: string };

// The editor and the picker are separate screens, so the choice travels through a one-shot callback
// (a function can't be passed as a route parameter).
let pending: ((picked: PickedWorkout) => void) | null = null;

/** Opens the workout picker; `onPick` runs once with whatever the user chooses. */
export function pickWorkout(onPick: (picked: PickedWorkout) => void): void {
  pending = onPick;
  router.push('/workouts');
}

/** Called by the picker screen when the user taps a workout. */
export function deliverPickedWorkout(picked: PickedWorkout): void {
  const handler = pending;
  pending = null;
  handler?.(picked);
}
