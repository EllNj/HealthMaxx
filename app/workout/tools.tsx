import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useColorScheme } from 'react-native';
import { Stack, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { PlateCalculator, warmupSets } from '@/src/features/workouts/TrainingTools';

export default function TrainingToolsScreen() {
  const c = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const [unit, setUnit] = useState<'kg' | 'lbs'>('kg');
  const [target, setTarget] = useState('80');
  const [bar, setBar] = useState('20');
  const [sizes, setSizes] = useState('25 20 15 10 5 2.5 1.25');
  const calculation = useMemo(() => {
    try {
      if (!target.trim() || !bar.trim()) throw new Error('Enter target and bar weights.');
      const t = Number(target.replace(',', '.')),
        b = Number(bar.replace(',', '.'));
      const plates = sizes.trim().split(/\s+/).map(Number);
      const result = new PlateCalculator(b, plates).calculate(t);
      return {
        result,
        warmup: warmupSets(result.achievable, b, unit === 'kg' ? 2.5 : 5),
        error: '',
      };
    } catch (error) {
      return {
        result: null,
        warmup: [],
        error: error instanceof Error ? error.message : 'Check the weights.',
      };
    }
  }, [target, bar, sizes, unit]);
  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    decimal = true,
  ) => (
    <View style={{ marginVertical: 8 }}>
      <Text style={{ color: c.muted, marginBottom: 6 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={decimal ? 'decimal-pad' : 'default'}
        accessibilityLabel={label}
        style={{
          color: c.text,
          borderColor: c.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 14,
          backgroundColor: c.surface,
        }}
      />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Pressable onPress={() => router.back()} style={{ paddingVertical: 10 }}>
          <Text style={{ color: c.tint }}>‹ Workouts</Text>
        </Pressable>
        <Text style={{ color: c.text, fontSize: 30, fontWeight: '800' }}>Training tools</Text>
        <Text style={{ color: c.muted, lineHeight: 22, marginVertical: 12 }}>
          Load your bar and plan a short warm-up. Weights include the bar; plates are shown per
          side.
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['kg', 'lbs'] as const).map((u) => (
            <Pressable
              key={u}
              onPress={() => {
                setUnit(u);
                setBar(u === 'kg' ? '20' : '45');
                setSizes(u === 'kg' ? '25 20 15 10 5 2.5 1.25' : '45 35 25 10 5 2.5');
              }}
              style={{
                padding: 12,
                borderRadius: 12,
                backgroundColor: unit === u ? c.tint : c.surface,
              }}
            >
              <Text style={{ color: unit === u ? c.onTint : c.text }}>{u}</Text>
            </Pressable>
          ))}
        </View>
        {field(`Working weight (${unit})`, target, setTarget)}
        {field(`Bar weight (${unit})`, bar, setBar)}
        {field(`Available plate sizes (${unit}, separated by spaces)`, sizes, setSizes, false)}
        {!!calculation.error && (
          <Text style={{ color: c.muted, marginVertical: 12 }}>{calculation.error}</Text>
        )}
        {calculation.result && (
          <View
            style={{
              padding: 18,
              backgroundColor: c.surface,
              borderRadius: 16,
              marginTop: 18,
              borderColor: c.border,
              borderWidth: 1,
            }}
          >
            <Text style={{ color: c.tint, fontWeight: '700' }}>EACH SIDE</Text>
            <Text style={{ color: c.text, fontSize: 24, fontWeight: '700', marginVertical: 10 }}>
              {calculation.result.plates.map((p) => `${p.count} × ${p.weight}`).join(' + ') ||
                'Empty bar'}
            </Text>
            <Text style={{ color: c.muted }}>
              {calculation.result.achievable} {unit} total
            </Text>
            {calculation.result.remainder > 0 && (
              <Text style={{ color: c.muted, lineHeight: 20, marginTop: 8 }}>
                Your plate sizes leave {calculation.result.remainder} {unit} unloaded. The displayed
                load stays below the target.
              </Text>
            )}
          </View>
        )}
        {!!calculation.warmup.length && (
          <View style={{ marginTop: 24 }}>
            <Text style={{ color: c.text, fontSize: 20, fontWeight: '700', marginBottom: 10 }}>
              Warm-up example
            </Text>
            {calculation.warmup.map((set) => (
              <View
                key={set.weight}
                style={{ padding: 14, borderBottomWidth: 1, borderColor: c.border }}
              >
                <Text style={{ color: c.text }}>
                  {set.reps} reps × {set.weight} {unit}
                </Text>
              </View>
            ))}
            <Text style={{ color: c.muted, lineHeight: 20, marginTop: 12 }}>
              Keep warm-ups comfortable. These are preparation sets, separate from your working
              sets.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
