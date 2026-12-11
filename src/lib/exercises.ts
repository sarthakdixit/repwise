import { useEffect, useState } from 'react';

import { BUNDLED_PHOTOS } from '@/data/bundled-photos';
import catalog from '@/data/exercises.json';

/**
 * Workout catalog from the open "free-exercise-db" dataset (public domain, Unlicense).
 * Names and tags are bundled so search works offline; photos load from a CDN on demand.
 */
export type Exercise = {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  /** How many photos exist (0 to 2): start and end of the movement. */
  images: number;
};

const IMAGE_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises';

export const EXERCISES: Exercise[] = catalog;

export const MUSCLES: string[] = [...new Set(EXERCISES.map((e) => e.muscle))].sort();

const byId = new Map(EXERCISES.map((e) => [e.id, e]));

// Lower-cased text to search, built once instead of on every keystroke.
const searchText = new Map(EXERCISES.map((e) => [e.id, `${e.name} ${e.muscle} ${e.equipment}`.toLowerCase()]));

export type HowTo = {
  /** Step-by-step instructions. */
  how: string[];
  /** Other muscles that help. */
  also: string[];
};

/**
 * Instructions for a catalog exercise. They're a big file, so they are loaded on demand
 * the first time a detail screen opens, not at app start. Null until loaded (or if there are none).
 */
export function useHowTo(id: string | undefined): HowTo | null {
  const [loaded, setLoaded] = useState<{ id: string; data: HowTo | null } | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    import('@/data/howto.json').then((module) => {
      if (cancelled) return;
      const all = module.default as unknown as Record<string, HowTo>;
      setLoaded({ id, data: all[id] ?? null });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return loaded && loaded.id === id ? loaded.data : null;
}

export function getExercise(id: string | undefined): Exercise | undefined {
  return id ? byId.get(id) : undefined;
}

/**
 * What to show for one photo of an exercise (frame 0 = start, 1 = end): the copy bundled in the app when there
 * is one (works with no signal), otherwise the CDN address. Null if the exercise has no such photo.
 */
export function exerciseImageSource(exercise: Exercise | undefined, frame = 0): number | { uri: string } | null {
  if (!exercise || frame >= exercise.images) return null;
  const bundled = BUNDLED_PHOTOS[exercise.id]?.[frame];
  if (bundled !== undefined) return bundled;
  const uri = exerciseImageUrl(exercise, frame);
  return uri ? { uri } : null;
}

/** URL of one photo of the exercise (frame 0 = start, 1 = end), or null if it has none. */
export function exerciseImageUrl(exercise: Exercise | undefined, frame = 0): string | null {
  if (!exercise || frame >= exercise.images) return null;
  return `${IMAGE_BASE}/${exercise.id}/${frame}.jpg`;
}

/**
 * Every word typed must appear in the name, muscle or equipment (so "chest dumbbell" works).
 * Results whose name starts with the first word come first.
 */
export function searchExercises(query: string, muscle: string | null): Exercise[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const pool = muscle ? EXERCISES.filter((e) => e.muscle === muscle) : EXERCISES;
  if (words.length === 0) return pool;

  const matches = pool.filter((e) => {
    const text = searchText.get(e.id) ?? '';
    return words.every((w) => text.includes(w));
  });
  const first = words[0];
  return matches.sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(first) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(first) ? 0 : 1;
    return aStarts - bStarts || a.name.localeCompare(b.name);
  });
}
