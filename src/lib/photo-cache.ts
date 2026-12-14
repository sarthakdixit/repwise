import { Image } from 'expo-image';
import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';

import { BUNDLED_PHOTOS } from '@/data/bundled-photos';
import { exerciseImageUrl, getExercise } from './exercises';
import { useRoutines } from './routines-store';

/** Keeps the download small and quick even if someone builds a very large routine library. */
const MAX_PHOTOS = 120;

/**
 * Downloads, in the background, the photos for every workout in the user's routines that isn't bundled
 * with the app, so they are already on the phone at a gym with poor signal. Photos load from the disk
 * cache afterwards. It re-runs when routines change and does nothing for photos already cached.
 */
export function useWarmPhotoCache() {
  const { routines, loaded } = useRoutines();

  // A string key, so the effect re-runs only when the set of photos changes, not on every routine edit.
  const key = useMemo(() => {
    const urls: string[] = [];
    const seen = new Set<string>();
    for (const routine of routines) {
      for (const workout of routine.workouts) {
        const exercise = getExercise(workout.exerciseId);
        if (!exercise || BUNDLED_PHOTOS[exercise.id]) continue;
        for (let frame = 0; frame < exercise.images; frame++) {
          const url = exerciseImageUrl(exercise, frame);
          if (url && !seen.has(url)) {
            seen.add(url);
            urls.push(url);
          }
        }
      }
    }
    return urls.slice(0, MAX_PHOTOS).join('|');
  }, [routines]);

  useEffect(() => {
    if (!loaded || !key || Platform.OS === 'web') return;
    Image.prefetch(key.split('|'), 'disk').catch(() => {
      // Offline or the CDN is down: photos will simply load when they're first needed.
    });
  }, [loaded, key]);
}
