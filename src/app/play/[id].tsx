import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ExerciseDemo } from '@/components/ExerciseDemo';
import { FadeInView } from '@/components/FadeInView';
import { NumberField } from '@/components/NumberField';
import { ProgressBar } from '@/components/ProgressBar';
import { useAppData, type Session } from '@/lib/app-data';
import { confirmAction } from '@/lib/confirm';
import { getExercise } from '@/lib/exercises';
import { history } from '@/lib/history';
import {
  cancelNotification,
  clearWorkoutStatus,
  progressText,
  scheduleRestEnd,
  showWorkoutStatus,
} from '@/lib/notifications';
import { playRestEndAlert, prepareRestAlert } from '@/lib/rest-alert';
import { useRoutines } from '@/lib/routines-store';
import { findRecords, volumeOf, workSets, type ExerciseEntry, type RecordHit } from '@/lib/stats';
import { colors, radius, space } from '@/lib/theme';
import {
  describeLoggedSet,
  formatClock,
  setSeconds,
  totalSets,
  uid,
  workoutKey,
  type LoggedWorkout,
  type Routine,
  type Workout,
  type WorkoutSet,
} from '@/lib/types';
import { useUnit } from '@/lib/units';

/** work: choose reps/weight (or press Start on a timed set) · hold: a timed set is running · rest · done. */
type Phase = 'work' | 'hold' | 'rest' | 'done';
type Step = { w: number; s: number };

/** One set as short text: "0:45" for a timed set, "10 reps × 60 kg" otherwise. */
function setSummary(w: Workout, s: WorkoutSet, format: (kg: number) => string): string {
  return w.timed ? formatClock(setSeconds(s)) : `${s.reps} reps × ${format(s.weight)}`;
}

/** How often the notification's time left (and progress bar) is refreshed. */
const STATUS_STEP_SECONDS = 5;

const clockTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function PlayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { loaded, getRoutine } = useRoutines();
  const routine = getRoutine(id);

  // What was done last time for each workout in the routine, read once before the workout starts.
  const keys = routine ? routine.workouts.map(workoutKey).join('\n') : '';
  const [lastByKey, setLastByKey] = useState<Record<string, ExerciseEntry> | null>(null);
  useEffect(() => {
    if (!keys) return;
    let cancelled = false;
    history
      .lastPerformances(keys.split('\n'))
      .then((result) => {
        if (!cancelled) setLastByKey(result);
      })
      .catch(() => {
        if (!cancelled) setLastByKey({});
      });
    return () => {
      cancelled = true;
    };
  }, [keys]);

  if (!loaded) return <View style={styles.screen} />;
  if (!routine || totalSets(routine) === 0) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.muted}>Nothing to play here.</Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} style={{ marginTop: space.lg }} />
      </View>
    );
  }
  if (!lastByKey) return <View style={styles.screen} />;
  return <Player routine={routine} lastByKey={lastByKey} />;
}

/**
 * Order of sets for the session. Workouts linked as a superset are interleaved
 * (A1, B1, A2, B2, …); everything else runs one workout at a time.
 * `groupOf[i]` says which superset group workout i belongs to.
 */
function buildSteps(workouts: Workout[]): { steps: Step[]; groupOf: number[] } {
  const steps: Step[] = [];
  const groupOf: number[] = [];
  let i = 0;
  let group = 0;
  while (i < workouts.length) {
    const members = [i];
    while (workouts[members[members.length - 1]].supersetNext && members[members.length - 1] + 1 < workouts.length) {
      members.push(members[members.length - 1] + 1);
    }
    for (const m of members) groupOf[m] = group;
    const rounds = Math.max(...members.map((m) => workouts[m].sets.length));
    for (let r = 0; r < rounds; r++) {
      for (const m of members) if (r < workouts[m].sets.length) steps.push({ w: m, s: r });
    }
    i = members[members.length - 1] + 1;
    group += 1;
  }
  return { steps, groupOf };
}

/** Fill unset (0) weights from the last time each workout was done, so there's less to type. */
function prefillFromHistory(workouts: Workout[], lastByKey: Record<string, ExerciseEntry>): Workout[] {
  return workouts.map((w) => {
    if (w.timed) return w; // Timed sets have no weight to carry over.
    const last = lastByKey[workoutKey(w)];
    const lastWork = last ? workSets(last.sets) : [];
    if (lastWork.length === 0) return w;
    let workIndex = 0;
    return {
      ...w,
      sets: w.sets.map((s) => {
        if (s.warmup) return s;
        const source = lastWork[Math.min(workIndex, lastWork.length - 1)];
        workIndex += 1;
        return s.weight === 0 ? { ...s, weight: source.weight } : s;
      }),
    };
  });
}

function Player({ routine, lastByKey }: { routine: Routine; lastByKey: Record<string, ExerciseEntry> }) {
  // Keep the screen on during a workout. Native only: the web wake lock throws if released early.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    activateKeepAwakeAsync('workout').catch(() => {});
    return () => {
      deactivateKeepAwake('workout').catch(() => {});
    };
  }, []);
  useEffect(() => prepareRestAlert(), []);
  const insets = useSafeAreaInsets();
  const { addSession } = useAppData();
  const { saveRoutine } = useRoutines();
  const { unit, toDisplay, fromDisplay, format } = useUnit();

  // Local copy: reps/weight tweaks during a session don't modify the saved routine (until you choose to save them).
  const [workouts, setWorkouts] = useState<Workout[]>(() => prefillFromHistory(routine.workouts, lastByKey));
  // Set counts never change during a session, so derive the step order from the saved routine.
  const { steps, groupOf } = useMemo(() => buildSteps(routine.workouts), [routine.workouts]);

  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [phase, setPhase] = useState<Phase>('work');
  const [restEndsAt, setRestEndsAt] = useState(0);
  const [restTotalMs, setRestTotalMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  // A running timed set.
  const [holdEndsAt, setHoldEndsAt] = useState(0);
  const [holdTotalMs, setHoldTotalMs] = useState(0);
  const [holdRemaining, setHoldRemaining] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [records, setRecords] = useState<RecordHit[]>([]);
  const [savedToRoutine, setSavedToRoutine] = useState(false);

  const step = steps[stepIndex];
  const workout = workouts[step.w];
  const total = steps.length;
  const inSuperset = routine.workouts.filter((_, i) => groupOf[i] === groupOf[step.w]).length > 1;
  // Keyed on the workout's key, not the workout itself, which is a new object on every typed digit.
  const currentKey = workoutKey(workout);
  const last = lastByKey[currentKey];

  // A timed set is logged by its seconds alone (no reps or weight, so it adds nothing to volume or records).
  const logged = (ws: Workout[] = workouts): LoggedWorkout[] =>
    ws.map((w) => ({
      key: workoutKey(w),
      name: w.name,
      exerciseId: w.exerciseId,
      sets: w.sets.map((s) => ({
        reps: w.timed ? 0 : s.reps,
        weight: w.timed ? 0 : s.weight,
        ...(w.timed ? { seconds: setSeconds(s) } : {}),
        ...(s.warmup ? { warmup: true } : {}),
      })),
    }));

  const volume = workouts.reduce((sum, w) => (w.timed ? sum : sum + volumeOf(w.sets)), 0);

  // Did any reps, weight or time differ from the routine as saved?
  const changedFromRoutine = routine.workouts.some((w, wi) =>
    w.sets.some((s, si) => {
      const now = workouts[wi].sets[si];
      return w.timed ? setSeconds(s) !== setSeconds(now) : s.reps !== now.reps || s.weight !== now.weight;
    }),
  );

  const buzz = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  const endRest = useCallback(
    (haptic: boolean) => {
      if (haptic) playRestEndAlert();
      setStepIndex((i) => i + 1);
      setPhase('work');
    },
    [],
  );

  // Rest countdown, driven by an end timestamp so it stays correct if the app is backgrounded.
  useEffect(() => {
    if (phase !== 'rest') return;
    const tick = () => {
      const left = restEndsAt - Date.now();
      if (left <= 0) {
        setRemainingSec(0);
        // Rest ran out while the app was minimized: the notification already told you, so skip the chime.
        endRest(left > -2000);
      } else {
        setRemainingSec(Math.ceil(left / 1000));
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [phase, restEndsAt, endRest]);

  // A notification for when rest (or a timed set) ends, for people who lock their phone or switch apps.
  // It's cancelled when rest is skipped, adjusted or the screen closes (and isn't shown while the app is open).
  const nextStep = steps[stepIndex + 1];
  const nextLabel = nextStep
    ? `Next: ${routine.workouts[nextStep.w].name}, set ${nextStep.s + 1}`
    : 'Time for the next set';
  const timerEndsAt = phase === 'rest' ? restEndsAt : phase === 'hold' ? holdEndsAt : 0;
  const alertTitle = phase === 'hold' ? 'Time is up' : 'Rest over';
  const alertBody = phase === 'hold' ? `${workout.name}, set ${step.s + 1} done` : nextLabel;
  useEffect(() => {
    if (!timerEndsAt) return;
    let cancelled = false;
    let id: string | null = null;
    scheduleRestEnd(timerEndsAt, alertBody, alertTitle).then((scheduledId) => {
      if (cancelled) cancelNotification(scheduledId);
      else id = scheduledId;
    });
    return () => {
      cancelled = true;
      cancelNotification(id);
    };
  }, [timerEndsAt, alertTitle, alertBody]);

  // The "workout in progress" notification: where you are right now, kept in the tray while you work so the
  // routine is one tap away after the app is minimized. Typing reps or weight updates it after a short pause.
  const nextWorkout = nextStep ? workouts[nextStep.w] : undefined;
  const statusTitle =
    phase === 'rest'
      ? `Rest until ${clockTime(restEndsAt)}`
      : phase === 'hold'
        ? `${workout.name} · until ${clockTime(holdEndsAt)}`
        : `${workout.name} · Set ${step.s + 1} of ${workout.sets.length}`;
  // While resting or holding, the notification shows a progress bar and the time left. The time is rounded up to
  // 5 seconds, so it changes (and the notification is updated) every 5 seconds, not every second.
  const timerLeft = phase === 'rest' ? remainingSec : phase === 'hold' ? holdRemaining : 0;
  const timerTotal = (phase === 'rest' ? restTotalMs : phase === 'hold' ? holdTotalMs : 0) / 1000;
  const shownLeft = Math.min(timerTotal, Math.ceil(timerLeft / STATUS_STEP_SECONDS) * STATUS_STEP_SECONDS);
  const timerLine =
    timerTotal > 0 ? `${progressText(1 - shownLeft / timerTotal)}  ${formatClock(shownLeft)} left\n` : '';
  const statusBody =
    phase === 'rest' && nextStep && nextWorkout
      ? `${timerLine}Next: ${nextWorkout.name}, set ${nextStep.s + 1} · ${setSummary(nextWorkout, nextWorkout.sets[nextStep.s], format)}`
      : phase === 'hold'
        ? `${timerLine}Set ${step.s + 1} of ${workout.sets.length} · ${routine.name} ${completed}/${total}`
        : `${setSummary(workout, workout.sets[step.s], format)} · ${routine.name} ${completed}/${total}`;
  useEffect(() => {
    if (phase === 'done') {
      clearWorkoutStatus();
      return;
    }
    const timer = setTimeout(() => showWorkoutStatus(statusTitle, statusBody), 400);
    return () => clearTimeout(timer);
  }, [phase, statusTitle, statusBody]);
  // Leaving the screen ends the workout, so the notification goes too.
  useEffect(() => () => void clearWorkoutStatus(), []);

  const updateSet = (wi: number, si: number, patch: { reps?: number; weight?: number; seconds?: number }) =>
    setWorkouts((ws) =>
      ws.map((w, i) =>
        i === wi ? { ...w, sets: w.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) } : w,
      ),
    );

  /** Rest after the set at `index`: none between the parts of a superset, otherwise the workout's own rest. */
  const restSecondsAfter = (index: number): number => {
    const current = steps[index];
    const upcoming = steps[index + 1];
    if (upcoming && upcoming.w !== current.w && groupOf[upcoming.w] === groupOf[current.w]) return 0;
    return routine.workouts[current.w].restSeconds;
  };

  /**
   * Finishes the current set. For a timed set, `heldSeconds` is how long it actually ran, and `at` is when it
   * ended (rest counts from then, even if the app only noticed later because it was minimized).
   */
  const completeSet = (heldSeconds?: number, at: number = Date.now()) => {
    const finalWorkouts =
      heldSeconds === undefined
        ? workouts
        : workouts.map((w, wi) =>
            wi === step.w
              ? { ...w, sets: w.sets.map((s, si) => (si === step.s ? { ...s, seconds: heldSeconds } : s)) }
              : w,
          );
    if (heldSeconds !== undefined) setWorkouts(finalWorkouts);
    setCompleted(completed + 1);
    if (stepIndex >= total - 1) {
      const now = Date.now();
      const loggedWorkouts = logged(finalWorkouts);
      setFinishedAt(now);
      const session: Session = {
        id: uid(),
        routineId: routine.id,
        routineName: routine.name,
        finishedAt: now,
        durationSec: Math.round((now - startedAt) / 1000),
        sets: total,
        volume: loggedWorkouts.reduce((sum, w) => sum + volumeOf(w.sets), 0),
        workouts: loggedWorkouts,
      };
      setPhase('done');
      buzz();
      // Records are measured against everything done before this workout, so that is read before it is saved.
      void (async () => {
        try {
          const prior = await history.priorBests(loggedWorkouts.map((w) => w.key));
          setRecords(findRecords(loggedWorkouts, prior));
        } catch {
          // Without the earlier bests there is nothing to compare with; the workout is still saved.
        }
        await addSession(session);
      })();
      return;
    }
    const restMs = restSecondsAfter(stepIndex) * 1000;
    if (restMs <= 0) {
      setStepIndex(stepIndex + 1);
      setPhase('work');
      return;
    }
    setRestTotalMs(restMs);
    setRemainingSec(Math.max(0, Math.ceil((at + restMs - Date.now()) / 1000)));
    setRestEndsAt(at + restMs);
    setPhase('rest');
  };

  /** Starts the countdown of a timed set. */
  const startHold = () => {
    const ms = Math.max(1, setSeconds(workout.sets[step.s])) * 1000;
    setHoldTotalMs(ms);
    setHoldRemaining(Math.ceil(ms / 1000));
    setHoldEndsAt(Date.now() + ms);
    setPhase('hold');
  };

  /** Ends a timed set early, logging the time actually done. */
  const finishHold = () => {
    const elapsed = Math.round((Date.now() - (holdEndsAt - holdTotalMs)) / 1000);
    completeSet(Math.max(1, Math.min(Math.round(holdTotalMs / 1000), elapsed)));
  };

  // The timer below fires from an interval, so it calls the newest completeSet through a ref.
  const completeRef = useRef(completeSet);
  useEffect(() => {
    completeRef.current = completeSet;
  });

  // Timed-set countdown, driven by an end timestamp like rest, so it stays right while minimized.
  useEffect(() => {
    if (phase !== 'hold') return;
    const tick = () => {
      const left = holdEndsAt - Date.now();
      if (left <= 0) {
        setHoldRemaining(0);
        if (left > -2000) playRestEndAlert();
        completeRef.current(Math.round(holdTotalMs / 1000), holdEndsAt);
      } else {
        setHoldRemaining(Math.ceil(left / 1000));
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [phase, holdEndsAt, holdTotalMs]);

  const adjustRest = (deltaSeconds: number) => {
    const next = restEndsAt + deltaSeconds * 1000;
    setRestTotalMs((t) => Math.max(t, next - Date.now()));
    setRestEndsAt(next);
  };

  const saveWeightsToRoutine = () => {
    saveRoutine({
      ...routine,
      workouts: routine.workouts.map((w, wi) => ({
        ...w,
        sets: w.sets.map((s, si) => ({
          ...s,
          reps: workouts[wi].sets[si].reps,
          weight: workouts[wi].sets[si].weight,
          ...(w.timed ? { seconds: setSeconds(workouts[wi].sets[si]) } : {}),
        })),
      })),
    });
    setSavedToRoutine(true);
  };

  const handleClose = () => {
    if (phase === 'done') return router.back();
    confirmAction('End workout?', 'Your progress in this session will be lost.', 'End', () => router.back());
  };

  // The phone's Back button (Android) must ask first, like the ✕ does, instead of silently dropping the session.
  const closeRef = useRef(handleClose);
  useEffect(() => {
    closeRef.current = handleClose;
  });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const lastText = last
    ? workSets(last.sets)
        .slice(0, 5)
        .map((s) => describeLoggedSet(s, toDisplay))
        .join('  ')
    : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={handleClose} hitSlop={10}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
        <Text style={styles.routineName} numberOfLines={1}>
          {routine.name}
        </Text>
        <Text style={styles.count}>
          {completed}/{total}
        </Text>
      </View>
      <View style={styles.progressWrap}>
        <ProgressBar progress={completed / total} />
      </View>

      {phase === 'work' && (
        <FadeInView key={`work-${stepIndex}`} style={styles.phase} distance={16} duration={380}>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={styles.kicker} accessibilityRole="header">
              Workout {step.w + 1} of {workouts.length}
              {inSuperset ? ' · Superset' : ''}
            </Text>
            <View style={styles.titleRow}>
              <Text style={[styles.workoutTitle, { flex: 1 }]}>{workout.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`About ${workout.name}`}
                hitSlop={10}
                onPress={() => router.push({ pathname: '/exercise/[key]', params: { key: workoutKey(workout) } })}
              >
                <Ionicons name="information-circle-outline" size={26} color={colors.muted} />
              </Pressable>
            </View>
            <Text style={styles.sub}>
              Set {step.s + 1} of {workout.sets.length}
            </Text>
            {workout.note ? <Text style={styles.note}>{workout.note}</Text> : null}
            {lastText ? (
              <Text style={styles.last}>
                Last time · {lastText}
                {workout.timed ? '' : ` ${unit}`}
              </Text>
            ) : null}

            <ExerciseDemo exercise={getExercise(workout.exerciseId)} style={styles.demo} />

            <View style={styles.setsCard}>
              {workout.sets.map((s, si) => {
                const done = si < step.s;
                const current = si === step.s;
                return (
                  <View key={s.id} style={[styles.setRow, current && styles.setRowCurrent]}>
                    <Text style={[styles.setNum, done && { color: colors.success }, s.warmup && !done && { color: colors.accent }]}>
                      {done ? '✓' : s.warmup ? 'W' : si + 1}
                    </Text>
                    {done ? (
                      <Text style={styles.doneText}>{setSummary(workout, s, format)}</Text>
                    ) : workout.timed ? (
                      <View style={styles.field}>
                        <NumberField
                          value={setSeconds(s)}
                          max={3600}
                          onChange={(seconds) => updateSet(step.w, si, { seconds })}
                          accessibilityLabel={`Set ${si + 1} seconds`}
                          style={current && styles.bigField}
                        />
                        <Text style={styles.unit}>sec</Text>
                      </View>
                    ) : (
                      <>
                        <View style={styles.field}>
                          <NumberField
                            value={s.reps}
                            max={999}
                            onChange={(reps) => updateSet(step.w, si, { reps })}
                            accessibilityLabel={`Set ${si + 1} reps`}
                            style={current && styles.bigField}
                          />
                          <Text style={styles.unit}>reps</Text>
                        </View>
                        <View style={styles.field}>
                          <NumberField
                            decimal
                            value={toDisplay(s.weight)}
                            onChange={(weight) => updateSet(step.w, si, { weight: fromDisplay(weight) })}
                            accessibilityLabel={`Set ${si + 1} weight`}
                            style={current && styles.bigField}
                          />
                          <Text style={styles.unit}>{unit}</Text>
                        </View>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>
          <View style={styles.footer}>
            {workout.timed ? (
              <Button label="Start" size="lg" onPress={startHold} />
            ) : (
              <Button label="Complete" size="lg" onPress={() => completeSet()} />
            )}
          </View>
        </FadeInView>
      )}

      {phase === 'hold' && (
        <FadeInView key={`hold-${stepIndex}`} style={styles.phase} distance={16} duration={380}>
          <View style={[styles.body, styles.restBody]}>
            <Text style={styles.kicker} accessibilityRole="header">
              {workout.name}
            </Text>
            <Text
              style={styles.clock}
              accessibilityRole="timer"
              accessibilityLabel={`${holdRemaining} seconds left`}
              maxFontSizeMultiplier={1.2}
            >
              {formatClock(holdRemaining)}
            </Text>
            <View style={{ width: '80%' }}>
              <ProgressBar
                progress={holdTotalMs > 0 ? Math.min(1, Math.max(0, 1 - ((holdRemaining - 1) * 1000) / holdTotalMs)) : 1}
                duration={1000}
                linear
              />
            </View>
            <Text style={styles.sub}>
              Set {step.s + 1} of {workout.sets.length}
            </Text>
          </View>
          <View style={styles.footer}>
            <Button label="Finish" size="lg" variant="secondary" onPress={finishHold} />
          </View>
        </FadeInView>
      )}

      {phase === 'rest' && (
        <FadeInView key="rest" style={styles.phase} distance={16} duration={380}>
          <View style={[styles.body, styles.restBody]}>
            <Text style={styles.kicker} accessibilityRole="header">Rest</Text>
            {/* A timer role, not a live region: a live region would make a screen reader read out every tick. */}
            <Text
              style={styles.clock}
              accessibilityRole="timer"
              accessibilityLabel={`Rest, ${remainingSec} seconds left`}
              maxFontSizeMultiplier={1.2}
            >
              {formatClock(remainingSec)}
            </Text>
            <View style={{ width: '80%' }}>
              <ProgressBar progress={restTotalMs > 0 ? Math.min(1, Math.max(0, 1 - ((remainingSec - 1) * 1000) / restTotalMs)) : 1} duration={1000} linear />
            </View>
            <View style={styles.adjustRow}>
              <Button label="−15s" variant="secondary" onPress={() => adjustRest(-15)} style={{ flex: 1 }} />
              <Button label="+15s" variant="secondary" onPress={() => adjustRest(15)} style={{ flex: 1 }} />
            </View>

            <UpNext workouts={workouts} next={steps[stepIndex + 1]} current={step} />
          </View>
          <View style={styles.footer}>
            <Button label="Skip rest" size="lg" variant="secondary" onPress={() => endRest(false)} />
          </View>
        </FadeInView>
      )}

      {phase === 'done' && (
        <View style={styles.phase}>
          <ScrollView contentContainerStyle={[styles.body, styles.restBody]} showsVerticalScrollIndicator={false}>
            <FadeInView scaleFrom={0.2} distance={0} duration={650}>
              <Text style={styles.trophy}>🏁</Text>
            </FadeInView>
            <FadeInView delay={250}>
              <Text style={styles.workoutTitle}>Routine complete</Text>
            </FadeInView>
            <FadeInView delay={450} style={styles.statsRow}>
              <Stat label="Sets" value={String(total)} />
              <Stat label="Time" value={formatClock(((finishedAt ?? startedAt) - startedAt) / 1000)} />
              <Stat label="Volume" value={format(volume)} />
            </FadeInView>
            {records.length > 0 && (
              <FadeInView delay={600} style={styles.recordsCard}>
                <Text style={styles.recordsKicker}>New records</Text>
                {records.map((r) => (
                  <View key={r.key} style={styles.recordRow}>
                    <Text style={styles.recordName} numberOfLines={1}>
                      🏆 {r.name}
                    </Text>
                    <Text style={styles.recordValue}>{format(r.weight)}</Text>
                  </View>
                ))}
              </FadeInView>
            )}
          </ScrollView>
          <FadeInView delay={650} style={[styles.footer, { gap: space.sm }]}>
            {changedFromRoutine && !savedToRoutine && (
              <Button label="Save changes to routine" variant="secondary" onPress={saveWeightsToRoutine} />
            )}
            {savedToRoutine && <Text style={styles.savedNote}>✓ Routine updated</Text>}
            <Button label="Finish" size="lg" onPress={() => router.back()} />
          </FadeInView>
        </View>
      )}
    </View>
  );
}

function UpNext({ workouts, next, current }: { workouts: Workout[]; next?: Step; current: Step }) {
  const { format } = useUnit();
  if (!next) return null;
  const w = workouts[next.w];
  const s = w.sets[next.s];
  const newWorkout = next.w !== current.w;
  return (
    <View style={styles.upNext}>
      <Text style={styles.upNextKicker}>{newWorkout ? 'Next workout' : 'Next set'}</Text>
      <Text style={styles.upNextTitle}>{w.name}</Text>
      <Text style={styles.sub}>
        Set {next.s + 1} of {w.sets.length} · {setSummary(w, s, format)}
      </Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  phase: { flex: 1 },
  demo: { height: 200, width: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.muted, fontSize: 15 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  close: { color: colors.text, fontSize: 20, fontWeight: '700' },
  routineName: { flex: 1, color: colors.muted, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  count: { color: colors.text, fontSize: 15, fontWeight: '700', minWidth: 40, textAlign: 'right' },
  progressWrap: { paddingHorizontal: space.lg, paddingTop: space.md },
  body: { padding: space.lg, gap: space.md, flexGrow: 1 },
  restBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  kicker: { color: colors.accent, fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  workoutTitle: { color: colors.text, fontSize: 32, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 15 },
  note: { color: colors.text, fontSize: 14, fontStyle: 'italic' },
  last: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  setsCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
    marginTop: space.md,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
  },
  setRowCurrent: { backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.accent },
  setNum: { width: 28, color: colors.muted, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  doneText: { color: colors.muted, fontSize: 16 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bigField: { fontSize: 22, paddingVertical: 12, flex: 1 },
  unit: { color: colors.muted, fontSize: 13 },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md },
  clock: { color: colors.text, fontSize: 88, fontWeight: '800', fontVariant: ['tabular-nums'] },
  adjustRow: { flexDirection: 'row', gap: space.md, width: '80%' },
  upNext: {
    width: '100%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: 4,
    marginTop: space.lg,
  },
  upNextKicker: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  upNextTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  trophy: { fontSize: 64 },
  statsRow: { flexDirection: 'row', gap: space.md, width: '100%' },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    gap: 4,
  },
  statValue: { color: colors.accent, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 12 },
  recordsCard: {
    width: '100%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent,
    padding: space.lg,
    gap: space.sm,
  },
  recordsKicker: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  recordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  recordName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  recordValue: { color: colors.accent, fontSize: 16, fontWeight: '800' },
  savedNote: { color: colors.success, fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
