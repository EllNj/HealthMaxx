import { useState } from 'react';
import { Stack } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/src/features/auth/useAuth';
import { summarizeTraining, trainingCsv } from '@/src/features/workouts/trainingReport';
import { useTrainingReport } from '@/src/features/workouts/useTrainingReport';

export default function TrainingReportScreen() {
  const c = Colors[useColorScheme() ?? 'light'];
  const { session } = useAuth();
  const [days, setDays] = useState<number | null>(28);
  const [sharing, setSharing] = useState(false);
  const { data, error, isLoading, refetch } = useTrainingReport(session?.user.id, days);
  const report = summarizeTraining(data ?? []);
  const exportCsv = async () => {
    if (!data?.length || sharing) return;
    setSharing(true);
    try {
      const csv = trainingCsv(data);
      const name = `healthmaxx-workouts-${new Date().toISOString().slice(0, 10)}.csv`;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        if (!FileSystem.cacheDirectory) throw new Error('File storage is unavailable.');
        const url = FileSystem.cacheDirectory + name;
        await FileSystem.writeAsStringAsync(url, csv);
        await Share.share(Platform.OS === 'ios' ? { url } : { message: csv, title: name });
      }
    } catch (e) {
      Alert.alert('Could not export', e instanceof Error ? e.message : String(e));
    } finally {
      setSharing(false);
    }
  };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ padding: 20, gap: 18 }}
    >
      <Stack.Screen options={{ title: 'Training report' }} />
      <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>See your consistency</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([7, 28, null] as const).map((value) => (
          <Pressable
            key={String(value)}
            onPress={() => setDays(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: days === value }}
            style={{
              padding: 12,
              borderRadius: 14,
              backgroundColor: days === value ? c.tint : c.surface,
            }}
          >
            <Text style={{ color: days === value ? c.onTint : c.text }}>
              {value ? `${value} days` : 'All history'}
            </Text>
          </Pressable>
        ))}
      </View>
      {isLoading ? (
        <ActivityIndicator color={c.tint} />
      ) : error ? (
        <Pressable onPress={() => refetch()}>
          <Text style={{ color: c.tint }}>Could not load your report. Tap to retry.</Text>
        </Pressable>
      ) : (
        <>
          <View style={{ padding: 20, borderRadius: 20, backgroundColor: c.surface, gap: 10 }}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 20 }}>
              {report.sessions} workouts · {report.workingSets} working sets
            </Text>
            <Text style={{ color: c.muted }}>
              {Math.round(report.volumeKg).toLocaleString()} kg total lifted
            </Text>
            <Text style={{ color: c.muted, lineHeight: 20 }}>
              Completed workouts with logged sets. Warm-ups are excluded from working sets and
              volume. Bodyweight-only load counts as zero kg.
            </Text>
          </View>
          <Text style={{ color: c.text, fontSize: 19, fontWeight: '700' }}>
            Working sets by primary muscle
          </Text>
          {report.muscles.map(([muscle, count]) => (
            <View key={muscle} style={{ gap: 6 }}>
              <Text style={{ color: c.text, textTransform: 'capitalize' }}>
                {muscle} · {count}
              </Text>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface }}>
                <View
                  style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: c.tint,
                    width: `${(100 * count) / Math.max(1, report.muscles[0][1])}%`,
                  }}
                />
              </View>
            </View>
          ))}
          {!data?.length && (
            <Text style={{ color: c.muted }}>
              Finish a workout with logged sets to start your report.
            </Text>
          )}
          <Text style={{ color: c.muted, lineHeight: 20 }}>
            Each exercise counts toward its assigned primary muscle only. These are training totals,
            not a recovery or fatigue diagnosis.
          </Text>
          <Pressable
            onPress={exportCsv}
            disabled={!data?.length || sharing}
            accessibilityRole="button"
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: c.tint,
              opacity: !data?.length || sharing ? 0.5 : 1,
            }}
          >
            <Text style={{ color: c.onTint, textAlign: 'center', fontWeight: '700' }}>
              {sharing ? 'Preparing…' : 'Export this period as CSV'}
            </Text>
          </Pressable>
          <Text style={{ color: c.muted }}>
            Export includes warm-ups, notes, RPE and original kg values. On Android it is shared as
            text.
          </Text>
        </>
      )}
    </ScrollView>
  );
}
