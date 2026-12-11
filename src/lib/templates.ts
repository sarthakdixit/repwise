import { getExercise } from './exercises';
import { newSet, uid, type Routine } from './types';

type TemplateWorkout = { exerciseId: string; sets: number; reps: number; rest: number };

export type Template = {
  id: string;
  name: string;
  workouts: TemplateWorkout[];
};

/** Ready-made routines built from the workout catalog. Weights start at 0 for the user to fill in. */
export const TEMPLATES: Template[] = [
  {
    id: 'push',
    name: 'Push day',
    workouts: [
      { exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', sets: 4, reps: 8, rest: 120 },
      { exerciseId: 'Seated_Dumbbell_Press', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Incline_Dumbbell_Press', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Side_Lateral_Raise', sets: 3, reps: 12, rest: 60 },
      { exerciseId: 'Triceps_Pushdown', sets: 3, reps: 12, rest: 60 },
    ],
  },
  {
    id: 'pull',
    name: 'Pull day',
    workouts: [
      { exerciseId: 'Pullups', sets: 3, reps: 8, rest: 120 },
      { exerciseId: 'Bent_Over_Barbell_Row', sets: 4, reps: 8, rest: 120 },
      { exerciseId: 'Wide-Grip_Lat_Pulldown', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Face_Pull', sets: 3, reps: 15, rest: 60 },
      { exerciseId: 'Barbell_Curl', sets: 3, reps: 10, rest: 60 },
    ],
  },
  {
    id: 'legs',
    name: 'Leg day',
    workouts: [
      { exerciseId: 'Barbell_Squat', sets: 4, reps: 8, rest: 150 },
      { exerciseId: 'Romanian_Deadlift', sets: 3, reps: 8, rest: 120 },
      { exerciseId: 'Leg_Press', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Lying_Leg_Curls', sets: 3, reps: 12, rest: 60 },
      { exerciseId: 'Standing_Calf_Raises', sets: 4, reps: 15, rest: 45 },
    ],
  },
  {
    id: 'full-body',
    name: 'Full body',
    workouts: [
      { exerciseId: 'Goblet_Squat', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Dumbbell_Bench_Press', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'One-Arm_Dumbbell_Row', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Dumbbell_Shoulder_Press', sets: 3, reps: 10, rest: 90 },
      { exerciseId: 'Crunches', sets: 3, reps: 15, rest: 45 },
    ],
  },
  {
    id: 'arms',
    name: 'Arms',
    workouts: [
      { exerciseId: 'Barbell_Curl', sets: 3, reps: 10, rest: 60 },
      { exerciseId: 'Dips_-_Triceps_Version', sets: 3, reps: 10, rest: 60 },
      { exerciseId: 'Hammer_Curls', sets: 3, reps: 12, rest: 60 },
      { exerciseId: 'Triceps_Pushdown', sets: 3, reps: 12, rest: 60 },
    ],
  },
];

/** A fresh, saveable routine from a template. Any workout missing from the catalog is skipped. */
export function templateToRoutine(template: Template): Routine {
  const workouts = template.workouts.flatMap((w) => {
    const exercise = getExercise(w.exerciseId);
    if (!exercise) return [];
    return [
      {
        id: uid(),
        name: exercise.name,
        exerciseId: exercise.id,
        restSeconds: w.rest,
        sets: Array.from({ length: w.sets }, () => ({ ...newSet(), reps: w.reps })),
      },
    ];
  });
  return { id: uid(), name: template.name, workouts, updatedAt: Date.now() };
}
