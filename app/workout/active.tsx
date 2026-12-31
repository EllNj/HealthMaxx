import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from '@react-navigation/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { ExerciseBlock } from '@/src/features/workouts/ExerciseBlock';
import { ExercisePicker } from '@/src/features/workouts/ExercisePicker';
import { useRestTimer, type RestTimer } from '@/src/features/workouts/useRestTimer';
import type { Exercise } from '@/src/features/workouts/types';
import type { WorkoutSet } from '@/src/features/workouts/types.session';
import {
  nextSetLabel,
  suggestedSets,
  type SetTarget,
  type SetTargetMap,
} from '@/src/features/workouts/nextSet';
import { useLiveWorkout } from '@/src/features/workouts/useLiveWorkout';
import { liveActivity } from '@/src/features/workouts/liveActivity';
import { EMPTY_WORKOUT_DRAFT, useWorkoutDraft } from '@/src/features/workouts/useWorkoutDraft';
import {
  useAbandonSession,
  useFinishSession,
  useSession,
  useSessionBlocks,
  useSessionSets,
  type SessionExerciseBlock,
} from '@/src/features/workouts/useSessions';

export default function ActiveSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme() ?? 'light';
  const c = Colors[scheme];
  const border = c.border;
  const muted = c.muted;
  const cardBg = c.surface;
  const onTint = c.onTint;
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const keepAwake = useLiveWorkout((state) => state.keepAwake);
  const setKeepAwake = useLiveWorkout((state) => state.setKeepAwake);

  const { data: session, isLoading } = useSession(id);
  const { data: blocks } = useSessionBlocks(session);
  const { data: sets } = useSessionSets(id);

  const finish = useFinishSession();
  const abandon = useAbandonSession();

  const storedRest = useRestTimer((s) => s.rest);
  const rest = storedRest?.sessionId === id ? storedRest : null;
  const startRest = useRestTimer((s) => s.startRest);
  const adjustRest = useRestTimer((s) => s.adjustRest);
  const clearRest = useRestTimer((s) => s.clearRest);
  const [now, setNow] = useState(Date.now);
  const [elapsed, setElapsed] = useState('0:00');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const draftKey = `${session?.user_id ?? ''}:${id}`;
  const draft = useWorkoutDraft((state) => state.drafts[draftKey] ?? EMPTY_WORKOUT_DRAFT);
  const draftHydrated = useWorkoutDraft((state) => state.hydrated);
  const adHocExercises = draft.added;
  const removedExerciseIds = useMemo(() => new Set(draft.removed), [draft.removed]);
  const startedAt = useRef<number | null>(null);
  const restEndsAt = rest?.endsAt;
  const setTargets = useRef<SetTargetMap>(new Map());
  const [targetVersion, setTargetVersion] = useState(0);
  const [latestLogged, setLatestLogged] = useState<WorkoutSet | null>(null);
  const [anchorExerciseId, setAnchorExerciseId] = useState<string>();
  const {
    setPlan,
    status: liveStatus,
    enabled: liveEnabled,
    setEnabled: setLiveEnabled,
  } = useLiveWorkout();
  const onSetTargetChange = useCallback(
    (exerciseId: string, setNum: number, target: SetTarget | null, edited = false) => {
      if (!target) {
        setTargets.current.get(exerciseId)?.delete(setNum);
        setTargetVersion((value) => value + 1);
        return;
      }
      if (!setTargets.current.has(exerciseId)) setTargets.current.set(exerciseId, new Map());
      setTargets.current.get(exerciseId)!.set(setNum, target);
      if (edited) useWorkoutDraft.getState().setTarget(draftKey, exerciseId, setNum, target);
      setTargetVersion((value) => value + 1);
    },
    [draftKey],
  );

  const allBlocks = useMemo<SessionExerciseBlock[]>(() => {
    const existing = (blocks ?? []).filter((b) => !removedExerciseIds.has(b.exercise.id));
    const seen = new Set((blocks ?? []).map((b) => b.exercise.id));
    const extras: SessionExerciseBlock[] = adHocExercises
      .filter((ex) => !seen.has(ex.id) && !removedExerciseIds.has(ex.id))
      .map((ex, i) => ({
        exercise: ex,
        template_exercise_id: null,
        target_sets: 3,
        rest_seconds: 90,
        notes: null,
        order_index: existing.length + i,
        ...draft.overrides?.[ex.id],
      }));
    const order = draft.order ?? [];
    return [...existing, ...extras]
      .map((block) => ({ ...block, superset_group: draft.groups?.[block.exercise.id] }))
      .sort((a, b) => {
        const ai = order.indexOf(a.exercise.id),
          bi = order.indexOf(b.exercise.id);
        return (
          (ai < 0 ? order.length + a.order_index : ai) -
          (bi < 0 ? order.length + b.order_index : bi)
        );
      });
  }, [blocks, adHocExercises, removedExerciseIds, draft.order, draft.groups, draft.overrides]);

  useEffect(() => {
    if (!session || !blocks || !sets || !draftHydrated) return;
    const logged = latestLogged?.session_id === id ? [...sets, latestLogged] : sets;
    setPlan({
      sessionId: id,
      userId: session.user_id,
      workoutName: session.name ?? 'Workout',
      startedAt: new Date(session.started_at).getTime(),
      sets: suggestedSets(allBlocks, logged, setTargets.current, anchorExerciseId),
    });
  }, [
    session,
    blocks,
    sets,
    id,
    allBlocks,
    latestLogged,
    anchorExerciseId,
    targetVersion,
    setPlan,
    draftHydrated,
  ]);

  useEffect(() => {
    if (latestLogged && sets?.some((set) => set.id === latestLogged.id)) setLatestLogged(null);
  }, [latestLogged, sets]);

  useEffect(() => {
    if (session?.started_at) startedAt.current = new Date(session.started_at).getTime();
  }, [session?.started_at]);

  useEffect(() => {
    const tick = () => {
      if (!startedAt.current) return;
      const seconds = Math.floor((Date.now() - startedAt.current) / 1000);
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      setElapsed(`${m}:${String(s).padStart(2, '0')}`);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [session?.started_at]);

  // Recompute remaining from endsAt each tick — snaps correctly on foreground resume
  useEffect(() => {
    if (restEndsAt == null) return;
    let counting = Date.now() < restEndsAt;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (counting && time >= restEndsAt) {
        counting = false;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [restEndsAt]);

  const onSetLogged = (fallbackRest: number, completed: WorkoutSet) => {
    const before = suggestedSets(
      allBlocks,
      (sets ?? []).filter(
        (set) =>
          set.exercise_id !== completed.exercise_id || set.set_number !== completed.set_number,
      ),
      setTargets.current,
      completed.exercise_id,
    );
    const restSeconds =
      before.find(
        (set) => set.exerciseId === completed.exercise_id && set.setNumber === completed.set_number,
      )?.restSeconds ?? fallbackRest;
    setLatestLogged(completed);
    setAnchorExerciseId(completed.exercise_id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (restSeconds > 0) {
      setNow(Date.now());
      startRest(
        id,
        nextSetLabel(allBlocks, sets ?? [], completed, setTargets.current),
        restSeconds,
        completed.exercise_id,
      );
    } else clearRest(id);
  };

  const onExit = () => {
    router.back();
  };

  const onFinish = async () => {
    if (!session) return;
    const logged = sets ?? [];
    if (logged.length === 0) {
      Alert.alert('No sets logged', 'Discard this empty session?', [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            try {
              await abandon.mutateAsync(session.id);
              clearRest(session.id);
              useWorkoutDraft.getState().clear(draftKey);
              router.back();
            } catch (error) {
              Alert.alert(
                'Could not discard workout',
                error instanceof Error ? error.message : String(error),
              );
            }
          },
        },
      ]);
      return;
    }
    try {
      await finish.mutateAsync(session.id);
      clearRest(session.id);
      useWorkoutDraft.getState().clear(draftKey);
      router.back();
    } catch (e: any) {
      Alert.alert('Could not finish', e.message ?? String(e));
    }
  };

  const onAddExerciseToSession = (ex: Exercise) => {
    if (replacing && allBlocks.some((block) => block.exercise.id === ex.id)) {
      Alert.alert('Already in this workout', 'Choose a different exercise.');
      return;
    }
    const list = useWorkoutDraft.getState().drafts[draftKey]?.added ?? [];
    const old = allBlocks.find((block) => block.exercise.id === replacing);
    useWorkoutDraft.getState().patch(draftKey, {
      added: list.some((e) => e.id === ex.id) ? list : [...list, ex],
      removed: [...draft.removed.filter((id) => id !== ex.id), ...(replacing ? [replacing] : [])],
      order: old
        ? allBlocks.map((block) => (block.exercise.id === replacing ? ex.id : block.exercise.id))
        : draft.order,
      overrides: old
        ? {
            ...draft.overrides,
            [ex.id]: {
              target_sets: old.target_sets,
              rest_seconds: old.rest_seconds,
              reps_min: old.reps_min,
              reps_max: old.reps_max,
            },
          }
        : draft.overrides,
    });
    setReplacing(null);
    setPickerOpen(false);
  };

  const moveExercise = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= allBlocks.length) return;
    const ids = allBlocks.map((block) => block.exercise.id);
    [ids[index], ids[next]] = [ids[next], ids[index]];
    useWorkoutDraft.getState().patch(draftKey, { order: ids });
  };
  const pairExercise = (index: number) => {
    const current = allBlocks[index],
      next = allBlocks[index + 1];
    const groups = { ...draft.groups };
    const existing = [groups[current.exercise.id], next ? groups[next.exercise.id] : null].filter(
      Boolean,
    );
    for (const [id, group] of Object.entries(groups))
      if (existing.includes(group)) delete groups[id];
    if (!current.superset_group && next) {
      const key = `pair:${current.exercise.id}:${next.exercise.id}`;
      groups[current.exercise.id] = key;
      groups[next.exercise.id] = key;
    } else if (!current.superset_group && !next) {
      Alert.alert('Add another exercise', 'Supersets pair this exercise with the one below it.');
      return;
    }
    useWorkoutDraft.getState().patch(draftKey, { groups });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      {keepAwake && focused && session && !session.ended_at && <WorkoutWakeLock />}

      <View style={[styles.header, { paddingTop: insets.top + 6, borderBottomColor: border }]}>
        <Pressable onPress={onExit} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={c.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: c.text }]} numberOfLines={1}>
            {session?.name ?? 'Workout'}
          </Text>
          <Text style={[styles.elapsed, { color: muted }]}>{elapsed}</Text>
        </View>
        <Pressable
          onPress={onFinish}
          disabled={finish.isPending || abandon.isPending}
          hitSlop={10}
          style={({ pressed }) => [
            styles.finishBtn,
            { backgroundColor: c.tint, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.finishBtnText, { color: onTint }]}>Finish</Text>
        </Pressable>
      </View>

      {isLoading && (
        <View style={styles.center}>
          <ActivityIndicator color={c.tint} />
        </View>
      )}

      {liveActivity && (
        <Pressable
          onPress={() => setLiveEnabled(!liveEnabled)}
          accessibilityRole="switch"
          accessibilityState={{ checked: liveEnabled }}
          accessibilityLabel="Show workout on Lock Screen"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 20,
            paddingVertical: 12,
          }}
        >
          <Ionicons name="phone-portrait-outline" size={18} color={c.tint} />
          <Text style={{ flex: 1, color: muted, fontSize: 13 }}>
            {liveStatus === 'active'
              ? 'Live on your Lock Screen'
              : liveStatus === 'error'
                ? 'Live Activity unavailable — tap to turn off'
                : liveStatus === 'disabled' && liveEnabled
                  ? 'Allow Live Activities in iPhone Settings'
                  : liveStatus === 'unavailable'
                    ? 'Live Activity unavailable on this device'
                    : liveEnabled
                      ? 'Preparing Lock Screen workout…'
                      : 'Show workout on Lock Screen'}
          </Text>
          <Ionicons
            name={liveEnabled ? 'checkmark-circle' : 'ellipse-outline'}
            size={20}
            color={c.tint}
          />
        </Pressable>
      )}

      <Pressable
        onPress={() => setKeepAwake(!keepAwake)}
        accessibilityRole="switch"
        accessibilityState={{ checked: keepAwake }}
        accessibilityLabel="Keep screen awake during workout"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 20,
          paddingVertical: 10,
        }}
      >
        <Ionicons name="sunny-outline" size={18} color={keepAwake ? c.tint : muted} />
        <Text style={{ flex: 1, color: muted, fontSize: 13 }}>Keep screen awake</Text>
        <Ionicons
          name={keepAwake ? 'checkmark-circle' : 'ellipse-outline'}
          size={20}
          color={keepAwake ? c.tint : muted}
        />
      </Pressable>

      {session && blocks && sets !== undefined && draftHydrated && (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: rest ? 160 : 100 }}
          keyboardShouldPersistTaps="handled"
        >
          {allBlocks.length === 0 && (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={{ color: muted, textAlign: 'center' }}>
                No exercises yet. Tap{' '}
                <Text style={{ fontWeight: '600', color: c.text }}>+ Add exercise</Text> below to
                start logging.
              </Text>
            </View>
          )}

          {allBlocks.map((block, index) => (
            <ExerciseBlock
              key={block.exercise.id}
              block={block}
              sessionId={session.id}
              sets={sets}
              scheme={scheme}
              onSetLogged={onSetLogged}
              onSetTargetChange={onSetTargetChange}
              draftKey={draftKey}
              onSwap={() => {
                setReplacing(block.exercise.id);
                setPickerOpen(true);
              }}
              onMoveUp={index > 0 ? () => moveExercise(index, -1) : undefined}
              onMoveDown={index < allBlocks.length - 1 ? () => moveExercise(index, 1) : undefined}
              onPair={() => pairExercise(index)}
              onRemove={() =>
                useWorkoutDraft
                  .getState()
                  .patch(draftKey, { removed: [...new Set([...draft.removed, block.exercise.id])] })
              }
            />
          ))}

          <Pressable
            onPress={() => {
              setReplacing(null);
              setPickerOpen(true);
            }}
            style={({ pressed }) => [
              styles.addExBtn,
              { borderColor: border, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Ionicons name="add" size={18} color={muted} />
            <Text style={{ color: muted, fontSize: 14, fontWeight: '600' }}>Add exercise</Text>
          </Pressable>
        </ScrollView>
      )}

      {rest && (
        <RestBar
          rest={rest}
          now={now}
          bottomInset={insets.bottom}
          scheme={scheme}
          onSkip={() => clearRest(id)}
          onAdjust={adjustRest}
        />
      )}

      <Modal
        visible={pickerOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: c.background }}>
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: border, paddingTop: 14, paddingBottom: 10 },
            ]}
          >
            <Pressable onPress={() => setPickerOpen(false)} hitSlop={10} style={styles.iconBtn}>
              <Text style={{ color: c.tint, fontSize: 16 }}>Cancel</Text>
            </Pressable>
            <Text style={[styles.headerTitle, { color: c.text }]}>
              {replacing ? 'Swap exercise' : 'Add exercise'}
            </Text>
            <View style={styles.iconBtn} />
          </View>
          <ExercisePicker onSelect={onAddExerciseToSession} />
        </View>
      </Modal>
    </View>
  );
}

function WorkoutWakeLock() {
  const tag = useId();
  useEffect(() => {
    let disposed = false;
    activateKeepAwakeAsync(tag)
      .then(() => {
        if (disposed) deactivateKeepAwake(tag).catch(() => {});
      })
      .catch(() => {});
    return () => {
      disposed = true;
      deactivateKeepAwake(tag).catch(() => {});
    };
  }, [tag]);
  return null;
}

function RestBar({
  rest,
  now,
  bottomInset,
  scheme,
  onSkip,
  onAdjust,
}: {
  rest: RestTimer;
  now: number;
  bottomInset: number;
  scheme: 'light' | 'dark';
  onSkip: () => void;
  onAdjust: (delta: number) => void;
}) {
  const c = Colors[scheme];
  const border = c.border;
  const muted = c.muted;
  const bg = c.surface;
  const onTint = c.onTint;
  const overtime = now >= rest.endsAt;
  const seconds = overtime
    ? Math.floor((now - rest.endsAt) / 1000)
    : Math.ceil((rest.endsAt - now) / 1000);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;

  return (
    <View
      style={[
        restStyles.bar,
        {
          backgroundColor: bg,
          borderTopColor: border,
          paddingBottom: Math.max(bottomInset, 8) + 8,
        },
      ]}
    >
      <View style={restStyles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[restStyles.label, { color: muted }]}>
            {overtime ? 'REST COMPLETE' : 'RESTING'} · {rest.nextSetLabel}
          </Text>
          <Text style={[restStyles.time, { color: c.text }]}>
            {overtime ? '+' : ''}
            {m}:{String(s).padStart(2, '0')}
          </Text>
        </View>
        <Pressable
          onPress={onSkip}
          hitSlop={6}
          style={({ pressed }) => [
            restStyles.skipBtn,
            { backgroundColor: c.tint, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[restStyles.skipText, { color: onTint }]}>Skip</Text>
        </Pressable>
      </View>
      <View style={restStyles.adjustRow}>
        <Pressable
          onPress={() => onAdjust(-15)}
          hitSlop={6}
          style={({ pressed }) => [
            restStyles.adjustBtn,
            { borderColor: border, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={{ color: c.text, fontWeight: '600' }}>-15s</Text>
        </Pressable>
        <Pressable
          onPress={() => onAdjust(15)}
          hitSlop={6}
          style={({ pressed }) => [
            restStyles.adjustBtn,
            { borderColor: border, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={{ color: c.text, fontWeight: '600' }}>+15s</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8, minWidth: 48, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '600' },
  elapsed: { fontSize: 12, marginTop: 2, fontVariant: ['tabular-nums'] },
  finishBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  finishBtnText: { fontSize: 14, fontWeight: '700' },
  center: { padding: 32, alignItems: 'center' },
  emptyCard: { borderWidth: 1, borderRadius: 12, padding: 24, marginBottom: 14 },
  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderRadius: 12,
    marginTop: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

const restStyles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  time: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  skipBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  skipText: { fontSize: 14, fontWeight: '700' },
  adjustRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  adjustBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 10,
  },
});
