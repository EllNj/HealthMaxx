import { useMemo, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { Stack, router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Colors } from '@/constants/theme';
import { useExercises } from '@/src/features/workouts/useExercises';
import {
  STARTER_PROGRAMS,
  resolveProgram,
  type StarterProgram,
} from '@/src/features/workouts/programs';
import { supabase } from '@/src/lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ProgramsScreen() {
  const c = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const { data: exercises, isLoading, error } = useExercises();
  const [selected, setSelected] = useState<StarterProgram | null>(null);
  const [daysFilter, setDaysFilter] = useState(0);
  const qc = useQueryClient();
  const resolved = useMemo(
    () => (selected && exercises ? resolveProgram(selected, exercises) : null),
    [selected, exercises],
  );
  const install = useMutation({
    mutationFn: async () => {
      if (!selected || !resolved || resolved.missing.length)
        throw new Error('Resolve unavailable exercises before adding this program.');
      const { error } = await supabase.rpc('install_starter_program', {
        p_key: selected.id,
        p_name: selected.name,
        p_days: resolved.days,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout_templates'] });
      Alert.alert(
        'Routines ready',
        'You can edit every exercise, rep range and rest period in Workouts.',
        [{ text: 'View routines', onPress: () => router.back() }],
      );
    },
    onError: (error) => Alert.alert('Could not add program', error.message),
  });
  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Pressable
          onPress={() => (selected ? setSelected(null) : router.back())}
          style={{ paddingVertical: 10 }}
        >
          <Text style={{ color: c.tint }}>‹ {selected ? 'All programs' : 'Workouts'}</Text>
        </Pressable>
        <Text style={{ color: c.text, fontSize: 30, fontWeight: '800' }}>
          {selected?.name ?? 'Find your starting point'}
        </Text>
        <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23, marginVertical: 12 }}>
          {selected?.summary ??
            'Original example programs. Preview a plan, make it yours, and build from there.'}
        </Text>
        {isLoading && <ActivityIndicator color={c.tint} />}
        {error && (
          <Text style={{ color: c.muted }}>Could not load exercises. Return and try again.</Text>
        )}
        {!selected && (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
            {[0, 2, 3, 4].map((days) => (
              <Pressable
                key={days}
                onPress={() => setDaysFilter(days)}
                style={{
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: daysFilter === days ? c.tint : c.surface,
                }}
              >
                <Text style={{ color: daysFilter === days ? c.onTint : c.text }}>
                  {days ? `${days} days` : 'All'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {!selected &&
          STARTER_PROGRAMS.filter((p) => !daysFilter || p.days.length === daysFilter).map(
            (program) => (
              <Pressable
                key={program.id}
                onPress={() => setSelected(program)}
                style={{
                  padding: 18,
                  marginBottom: 14,
                  backgroundColor: c.surface,
                  borderRadius: 18,
                  borderColor: c.border,
                  borderWidth: 1,
                }}
              >
                <Text style={{ color: c.tint, fontSize: 12, fontWeight: '700' }}>
                  {program.level.toUpperCase()} · {program.days.length} DAYS / WEEK
                </Text>
                <Text style={{ color: c.text, fontSize: 20, fontWeight: '700', marginVertical: 8 }}>
                  {program.name}
                </Text>
                <Text style={{ color: c.muted, lineHeight: 21 }}>{program.summary}</Text>
                <Text style={{ color: c.muted, fontSize: 12, marginTop: 12 }}>
                  {program.equipment.join(' · ')}
                </Text>
              </Pressable>
            ),
          )}
        {selected?.days.map((day, index) => (
          <View
            key={day.name}
            style={{
              padding: 16,
              marginBottom: 14,
              borderRadius: 16,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Text style={{ color: c.tint, fontWeight: '700', marginBottom: 10 }}>
              DAY {index + 1} · {day.name}
            </Text>
            {day.exercises.map((exercise) => (
              <View key={exercise.name} style={{ marginBottom: 12 }}>
                <Text style={{ color: c.text, fontWeight: '600' }}>{exercise.name}</Text>
                <Text style={{ color: c.muted, marginTop: 3 }}>
                  {exercise.sets} sets · {exercise.repsMin}–{exercise.repsMax} reps ·{' '}
                  {exercise.rest}s rest
                </Text>
              </View>
            ))}
          </View>
        ))}
        {selected && (
          <>
            <Text style={{ color: c.muted, lineHeight: 21, marginVertical: 12 }}>
              Start with controlled repetitions and a manageable load. Rest days can move to fit
              your week. Progression suggestions are editable; they do not change your logged sets.
            </Text>
            {!!resolved?.missing.length && (
              <Text style={{ color: c.muted, marginBottom: 12 }}>
                Unavailable in your exercise library: {resolved.missing.join(', ')}. Add these
                exercises first.
              </Text>
            )}
            <Pressable
              disabled={install.isPending || !resolved || !!resolved.missing.length}
              onPress={() => install.mutate()}
              style={{
                backgroundColor: c.tint,
                padding: 16,
                borderRadius: 14,
                alignItems: 'center',
                opacity: install.isPending || !resolved || resolved.missing.length ? 0.5 : 1,
              }}
            >
              <Text style={{ color: c.onTint, fontWeight: '700' }}>
                {install.isPending ? 'Adding routines…' : 'Add editable routines'}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </View>
  );
}
