import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';

import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { displayToKg, formatWeight, kgToDisplay } from '@/src/utils/units';
import type { SessionExerciseBlock } from './useSessions';
import { useDeleteSet, useLogSet, useUpdateSet } from './useSessions';
import { useLastPerformance } from './useLastPerformance';
import type { WorkoutSet } from './types.session';
import type { SetTarget } from './nextSet';
import { standardPlates, recommendProgression } from './TrainingTools';
import { useWorkoutDraft } from './useWorkoutDraft';

type Props = {
  block: SessionExerciseBlock;
  sessionId: string;
  sets: WorkoutSet[];
  scheme: 'light' | 'dark';
  onSetLogged: (restSeconds: number, set: WorkoutSet) => void;
  onSetTargetChange: (
    exerciseId: string,
    setNum: number,
    target: SetTarget | null,
    edited?: boolean,
  ) => void;
  draftKey: string;
  onRemove?: () => void;
  onSwap?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onPair?: () => void;
};

export function ExerciseBlock({
  block,
  sessionId,
  sets,
  scheme,
  onSetLogged,
  onSetTargetChange,
  onRemove,
  draftKey,
  onSwap,
  onMoveUp,
  onMoveDown,
  onPair,
}: Props) {
  const c = Colors[scheme];
  const border = c.border;
  const muted = c.muted;
  const cardBg = c.surface;
  const doneBg = scheme === 'dark' ? '#1a2a1f' : '#e8f5ec';
  const onTint = c.onTint;

  const exerciseSets = useMemo(
    () =>
      sets
        .filter((s) => s.exercise_id === block.exercise.id)
        .sort((a, b) => a.set_number - b.set_number),
    [sets, block.exercise.id],
  );

  const { data: lastPerf } = useLastPerformance(block.exercise.id, sessionId);
  const recommendation = useMemo(
    () =>
      block.reps_min && block.reps_max && lastPerf
        ? recommendProgression(lastPerf.sets, block.target_sets, block.reps_min, block.reps_max)
        : null,
    [block.reps_min, block.reps_max, block.target_sets, lastPerf],
  );

  const [extraRows, setExtraRows] = useState(
    () => useWorkoutDraft.getState().drafts[draftKey]?.extraRows[block.exercise.id] ?? 0,
  );
  const [sessionPrefill, setSessionPrefill] = useState<{ reps: number; weight_kg: number } | null>(
    null,
  );
  const maxLoggedSet = exerciseSets.reduce((m, s) => Math.max(m, s.set_number), 0);
  const totalRows = Math.max(block.target_sets + extraRows, maxLoggedSet);

  const meta = useMemo(
    () =>
      [block.exercise.muscle_group, block.exercise.equipment]
        .filter(Boolean)
        .map((s) => s!.charAt(0).toUpperCase() + s!.slice(1))
        .join(' · '),
    [block.exercise],
  );

  const lastSummary = useMemo(() => {
    if (!lastPerf || lastPerf.sets.length === 0) return null;
    const reps = lastPerf.sets.map((s) => s.reps ?? '–').join(', ');
    const weight = lastPerf.sets[0].weight_kg;
    const days = Math.round(
      (Date.now() - new Date(lastPerf.session_date).getTime()) / (1000 * 60 * 60 * 24),
    );
    const when = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days}d ago`;
    return `Last ${when}: ${reps} @ ${formatWeight(weight, block.exercise.display_unit)}`;
  }, [lastPerf, block.exercise.display_unit]);

  const rowsArray = Array.from({ length: totalRows }, (_, i) => i + 1);

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
            {block.exercise.name}
          </Text>
          {meta.length > 0 && (
            <Text style={[styles.metaLine, { color: muted }]} numberOfLines={1}>
              {meta}
            </Text>
          )}
          {lastSummary && (
            <Text style={[styles.lastLine, { color: muted }]} numberOfLines={1}>
              {lastSummary}
            </Text>
          )}
        </View>
        {onRemove && (
          <Pressable
            onPress={() =>
              Alert.alert(
                'Remove exercise?',
                `${block.exercise.name}${exerciseSets.length ? '\nLogged sets stay in your history.' : ''}`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: onRemove },
                ],
              )
            }
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}
          >
            <Ionicons name="trash-outline" size={18} color={muted} />
          </Pressable>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 10 }}>
        {onSwap && (
          <Pressable
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${block.exercise.name}`}
            style={{ paddingVertical: 6 }}
          >
            <Text style={{ color: c.tint, fontSize: 12, fontWeight: '600' }}>Swap</Text>
          </Pressable>
        )}
        {onPair && (
          <Pressable onPress={onPair} style={{ paddingVertical: 6 }}>
            <Text style={{ color: c.tint, fontSize: 12, fontWeight: '600' }}>
              {block.superset_group ? 'Unlink superset' : 'Pair with next'}
            </Text>
          </Pressable>
        )}
        {onMoveUp && (
          <Pressable
            onPress={onMoveUp}
            accessibilityLabel={`Move ${block.exercise.name} up`}
            hitSlop={8}
          >
            <Ionicons name="arrow-up" size={16} color={muted} />
          </Pressable>
        )}
        {onMoveDown && (
          <Pressable
            onPress={onMoveDown}
            accessibilityLabel={`Move ${block.exercise.name} down`}
            hitSlop={8}
          >
            <Ionicons name="arrow-down" size={16} color={muted} />
          </Pressable>
        )}
      </View>
      {block.superset_group && (
        <Text style={{ color: c.tint, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>
          SUPERSET · alternate with your paired exercise
        </Text>
      )}

      {!!block.notes?.trim() && (
        <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 12 }}>
          <Ionicons name="document-text-outline" size={14} color={muted} />
          <Text style={{ flex: 1, color: muted, fontSize: 13, lineHeight: 19 }}>
            {block.notes.trim()}
          </Text>
        </View>
      )}
      {!!block.reps_min && (
        <Text style={{ color: muted, fontSize: 12, marginBottom: 8 }}>
          TARGET · {block.target_sets} × {block.reps_min}–{block.reps_max} reps
        </Text>
      )}
      {recommendation && (
        <View
          style={{
            padding: 10,
            borderRadius: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: border,
            marginBottom: 10,
          }}
        >
          <Text style={{ color: c.tint, fontWeight: '600', fontSize: 12 }}>
            NEXT TARGET · {recommendation.reps} reps ×{' '}
            {formatWeight(recommendation.weightKg, block.exercise.display_unit)}
          </Text>
          <Text style={{ color: muted, fontSize: 12, lineHeight: 18, marginTop: 4 }}>
            {recommendation.reason}
          </Text>
          <Pressable
            onPress={() =>
              setSessionPrefill({ reps: recommendation.reps, weight_kg: recommendation.weightKg })
            }
            style={{ paddingVertical: 8 }}
          >
            <Text style={{ color: c.tint, fontWeight: '600', fontSize: 12 }}>Use next target</Text>
          </Pressable>
        </View>
      )}

      <View style={[styles.headerRow, { borderBottomColor: border }]}>
        <Text style={[styles.hCell, styles.hNum, { color: muted }]}>SET</Text>
        <Text style={[styles.hCell, styles.hInput, { color: muted }]}>REPS</Text>
        <Text style={[styles.hCell, styles.hInput, { color: muted }]}>
          WEIGHT ({block.exercise.display_unit})
        </Text>
        <Text style={[styles.hCell, styles.hCheck, { color: muted }]}> </Text>
      </View>

      {rowsArray.map((setNum) => {
        const logged = exerciseSets.find((s) => s.set_number === setNum);
        const prefill = lastPerf?.sets.find((s) => s.set_number === setNum) ?? null;
        return (
          <SetRow
            key={setNum}
            setNum={setNum}
            logged={logged}
            prefill={prefill}
            targetReps={block.reps_min ?? null}
            draftKey={draftKey}
            sessionPrefill={logged ? null : sessionPrefill}
            unit={block.exercise.display_unit}
            showPlates={block.exercise.equipment === 'barbell'}
            sessionId={sessionId}
            exerciseId={block.exercise.id}
            scheme={scheme}
            onLogged={(set) => onSetLogged(block.rest_seconds, set)}
            onSetTargetChange={onSetTargetChange}
            doneBg={doneBg}
            border={border}
            muted={muted}
            textColor={c.text}
            tint={c.tint}
            onTint={onTint}
          />
        );
      })}

      {exerciseSets.length > 0 && (
        <Pressable
          onPress={() => {
            const last = exerciseSets[exerciseSets.length - 1];
            setSessionPrefill({ reps: last.reps ?? 0, weight_kg: last.weight_kg ?? 0 });
          }}
          style={({ pressed }) => [
            styles.copyBtn,
            { borderColor: border, opacity: pressed ? 0.6 : 1 },
          ]}
          hitSlop={6}
        >
          <Ionicons name="copy-outline" size={14} color={muted} />
          <Text style={{ color: muted, fontSize: 12, fontWeight: '600' }}>
            Copy set {exerciseSets[exerciseSets.length - 1].set_number}
          </Text>
        </Pressable>
      )}

      <Pressable
        onPress={() => {
          const next = extraRows + 1;
          setExtraRows(next);
          const rows = useWorkoutDraft.getState().drafts[draftKey]?.extraRows ?? {};
          useWorkoutDraft
            .getState()
            .patch(draftKey, { extraRows: { ...rows, [block.exercise.id]: next } });
        }}
        style={({ pressed }) => [
          styles.addSetBtn,
          { borderColor: border, opacity: pressed ? 0.6 : 1 },
        ]}
        hitSlop={6}
      >
        <Ionicons name="add" size={16} color={muted} />
        <Text style={{ color: muted, fontSize: 13, fontWeight: '600' }}>Add set</Text>
      </Pressable>
    </View>
  );
}

function computePlates(displayWeight: number, unit: 'kg' | 'lbs'): string | null {
  const calculator = standardPlates(unit);
  if (
    !Number.isFinite(displayWeight) ||
    displayWeight < calculator.barWeight ||
    displayWeight > 10000
  )
    return null;
  const result = calculator.calculate(displayWeight);
  if (result.remainder || !result.plates.length) return null;
  return `${calculator.barWeight}${unit} + ${result.plates.map((p) => `${p.count}×${p.weight}`).join('+')} /side`;
}

type SetRowProps = {
  targetReps: number | null;
  draftKey: string;
  setNum: number;
  logged: WorkoutSet | undefined;
  prefill: WorkoutSet | null;
  sessionPrefill: { reps: number; weight_kg: number } | null;
  unit: 'kg' | 'lbs';
  showPlates: boolean;
  sessionId: string;
  exerciseId: string;
  scheme: 'light' | 'dark';
  onLogged: (set: WorkoutSet) => void;
  onSetTargetChange: Props['onSetTargetChange'];
  doneBg: string;
  border: string;
  muted: string;
  textColor: string;
  tint: string;
  onTint: string;
};

function SetRow({
  targetReps,
  draftKey,
  setNum,
  logged,
  prefill,
  sessionPrefill,
  unit,
  showPlates,
  sessionId,
  exerciseId,
  onLogged,
  onSetTargetChange,
  doneBg,
  border,
  muted,
  textColor,
  tint,
  onTint,
}: SetRowProps) {
  const logSet = useLogSet();
  const updateSet = useUpdateSet();
  const deleteSet = useDeleteSet();
  const draftTarget = useWorkoutDraft(
    (state) => state.drafts[draftKey]?.targets[exerciseId]?.[setNum],
  );

  const prefilledReps =
    draftTarget && sessionPrefill == null
      ? String(draftTarget.reps ?? '')
      : sessionPrefill != null
        ? String(sessionPrefill.reps)
        : prefill?.reps != null
          ? String(prefill.reps)
          : String(targetReps ?? '');
  const prefilledWeight =
    draftTarget && sessionPrefill == null
      ? String(kgToDisplay(draftTarget.weight_kg, unit) ?? '')
      : sessionPrefill != null
        ? String(kgToDisplay(sessionPrefill.weight_kg, unit) ?? '')
        : prefill?.weight_kg != null
          ? String(kgToDisplay(prefill.weight_kg, unit) ?? '')
          : '';

  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [repsTouched, setRepsTouched] = useState(false);
  const [weightTouched, setWeightTouched] = useState(false);

  const [editing, setEditing] = useState(false);

  const repsColor = repsTouched ? textColor : muted;
  const weightColor = weightTouched ? textColor : muted;

  const overloadDiff = useMemo(() => {
    if (!logged || !prefill || logged.weight_kg == null || prefill.weight_kg == null) return null;
    const diff =
      Math.round((kgToDisplay(logged.weight_kg - prefill.weight_kg, unit) ?? 0) * 10) / 10;
    if (Math.abs(diff) < 0.05) return null;
    return diff;
  }, [logged, prefill, unit]);

  const displayReps = repsTouched ? reps : prefilledReps;
  const displayWeight = weightTouched ? weight : prefilledWeight;
  useEffect(() => {
    if (!sessionPrefill || logged) return;
    setReps(String(sessionPrefill.reps));
    setWeight(String(kgToDisplay(sessionPrefill.weight_kg, unit) ?? ''));
    setRepsTouched(true);
    setWeightTouched(true);
  }, [sessionPrefill, logged, unit]);
  useEffect(() => {
    const r = Number(displayReps.trim());
    const w = Number(displayWeight.trim().replace(',', '.'));
    onSetTargetChange(
      exerciseId,
      setNum,
      {
        reps: Number.isInteger(r) && r > 0 ? r : null,
        weight_kg:
          displayWeight.trim() && Number.isFinite(w) && w >= 0 ? displayToKg(w, unit) : null,
      },
      repsTouched || weightTouched,
    );
    return () => onSetTargetChange(exerciseId, setNum, null);
  }, [
    displayReps,
    displayWeight,
    exerciseId,
    setNum,
    unit,
    onSetTargetChange,
    repsTouched,
    weightTouched,
  ]);
  const plateHint = useMemo(() => {
    const w = Number(displayWeight.trim().replace(',', '.'));
    if (!showPlates || !Number.isFinite(w) || w <= 0) return null;
    return computePlates(w, unit);
  }, [displayWeight, unit, showPlates]);

  const onTick = async () => {
    if (logSet.isPending || updateSet.isPending) return;
    const r = Number((repsTouched ? reps : prefilledReps).trim());
    const weightText = (weightTouched ? weight : prefilledWeight).trim();
    const w = Number(weightText.replace(',', '.'));
    if (!Number.isInteger(r) || r <= 0) {
      Alert.alert('Missing reps', 'Enter a rep count before logging this set.');
      return;
    }
    if (!weightText || !Number.isFinite(w) || w < 0) {
      Alert.alert(
        'Missing weight',
        'Enter a weight before logging this set. Use 0 for bodyweight.',
      );
      return;
    }
    try {
      const values = {
        session_id: sessionId,
        exercise_id: exerciseId,
        set_number: setNum,
        reps: r,
        weight_kg: displayToKg(w, unit),
      };
      if (logged && editing) {
        await updateSet.mutateAsync({ id: logged.id, ...values });
      } else {
        const savedSet = await logSet.mutateAsync(values);
        onLogged(savedSet);
      }
      setEditing(false);
    } catch (e: any) {
      Alert.alert('Could not log set', e.message ?? String(e));
    }
  };

  const onTapLogged = () => {
    if (!logged) return;
    Alert.alert(`Set ${setNum}`, undefined, [
      {
        text: 'Edit',
        onPress: () => {
          // Pre-fill inputs with current logged values
          setReps(String(logged.reps ?? ''));
          setWeight(String(kgToDisplay(logged.weight_kg, unit) ?? ''));
          setRepsTouched(true);
          setWeightTouched(true);
          setEditing(true);
        },
      },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          deleteSet.mutate(
            { id: logged.id, session_id: sessionId },
            {
              onError: (error) => Alert.alert('Could not remove set', error.message),
            },
          ),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // Collapsed view for logged sets
  if (logged && !editing) {
    const w = formatWeight(logged.weight_kg, unit);
    const diff = overloadDiff;
    return (
      <Pressable
        onPress={onTapLogged}
        style={[setStyles.collapsedRow, { backgroundColor: doneBg, borderBottomColor: border }]}
      >
        <Ionicons name="checkmark-circle" size={18} color={tint} style={{ marginRight: 8 }} />
        <Text style={{ color: textColor, fontSize: 14, flex: 1 }}>
          <Text style={{ fontWeight: '600' }}>Set {setNum}</Text>
          {'  '}
          {logged.reps ?? '–'} × {w}
        </Text>
        {diff !== null && (
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: diff > 0 ? '#22c55e' : '#ef4444',
              marginRight: 6,
            }}
          >
            {diff > 0 ? '▲' : '▼'}
            {Math.abs(diff)}
            {unit}
          </Text>
        )}
        <Ionicons name="ellipsis-horizontal" size={16} color={muted} />
      </Pressable>
    );
  }

  return (
    <View style={[setStyles.rowOuter, { borderBottomColor: border }]}>
      <View style={setStyles.row}>
        <View style={setStyles.numCell}>
          <Text style={{ color: muted, fontSize: 14, fontWeight: '600', textAlign: 'center' }}>
            {setNum}
          </Text>
        </View>
        <TextInput
          accessibilityLabel={`Reps for set ${setNum}`}
          style={[setStyles.input, { color: repsColor, borderColor: border }]}
          value={displayReps}
          placeholder="–"
          placeholderTextColor={muted}
          keyboardType="number-pad"
          selectTextOnFocus
          onFocus={() => {
            if (!repsTouched) {
              setReps(prefilledReps);
              setRepsTouched(true);
            }
          }}
          onChangeText={(t) => {
            setReps(t);
            setRepsTouched(true);
          }}
        />
        <TextInput
          accessibilityLabel={`Weight in ${unit} for set ${setNum}`}
          style={[setStyles.input, { color: weightColor, borderColor: border }]}
          value={displayWeight}
          placeholder="–"
          placeholderTextColor={muted}
          keyboardType="decimal-pad"
          selectTextOnFocus
          onFocus={() => {
            if (!weightTouched) {
              setWeight(prefilledWeight);
              setWeightTouched(true);
            }
          }}
          onChangeText={(t) => {
            setWeight(t);
            setWeightTouched(true);
          }}
        />
        <Pressable
          onPress={onTick}
          disabled={logSet.isPending || updateSet.isPending}
          accessibilityRole="button"
          accessibilityLabel={editing ? `Save changes to set ${setNum}` : `Log set ${setNum}`}
          hitSlop={6}
          style={({ pressed }) => [setStyles.check, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Ionicons
            name={editing ? 'checkmark-circle' : 'checkmark-circle-outline'}
            size={28}
            color={editing ? tint : muted}
          />
        </Pressable>
      </View>
      {prefill?.reps != null && prefill.weight_kg != null && (
        <Pressable
          onPress={() => {
            setReps(String(prefill.reps));
            setWeight(String(kgToDisplay(prefill.weight_kg, unit) ?? ''));
            setRepsTouched(true);
            setWeightTouched(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Reuse previous set ${setNum}: ${prefill.reps} reps at ${formatWeight(prefill.weight_kg, unit)}`}
          style={({ pressed }) => ({
            paddingVertical: 8,
            paddingHorizontal: 6,
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Text style={{ color: muted, fontSize: 12, textAlign: 'center' }}>
            Previous: {prefill.reps} × {formatWeight(prefill.weight_kg, unit)}
            <Text style={{ color: tint, fontWeight: '600' }}> · Use</Text>
          </Text>
        </Pressable>
      )}
      {plateHint && <Text style={[setStyles.plateHint, { color: muted }]}>{plateHint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  name: { fontSize: 17, fontWeight: '700' },
  metaLine: { fontSize: 12, marginTop: 2 },
  lastLine: { fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  hCell: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  hNum: { width: 36, textAlign: 'center' },
  hInput: { flex: 1, textAlign: 'center' },
  hCheck: { width: 40, textAlign: 'center' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    marginTop: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
  },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    marginTop: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderRadius: 10,
  },
});

const setStyles = StyleSheet.create({
  rowOuter: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  plateHint: {
    fontSize: 10,
    textAlign: 'center',
    paddingBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  numCell: { width: 36, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    textAlign: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingVertical: 8,
    marginHorizontal: 4,
    fontSize: 16,
  },
  check: { width: 40, alignItems: 'center' },
  collapsedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
