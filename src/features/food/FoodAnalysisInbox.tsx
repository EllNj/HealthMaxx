import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Pressable, Text, useColorScheme, View } from 'react-native';
import { Colors } from '@/constants/theme';
import { useDiscardFoodAnalysis, useFoodAnalysisJobs, useRetryFoodAnalysis, type FoodAnalysisJob } from './useFoodAnalysis';

export function FoodAnalysisInbox({ userId }: { userId?: string }) {
  const c = Colors[useColorScheme() ?? 'light'];
  const query = useFoodAnalysisJobs(userId);
  const retry = useRetryFoodAnalysis();
  const discard = useDiscardFoodAnalysis();
  const failure = (error: Error) => Alert.alert('Could not update meal', error.message);
  const onDiscard = (job: FoodAnalysisJob) => Alert.alert('Discard saved meal?',
    'This removes the meal and cancels any further analysis.', [
      { text: 'Keep', style: 'cancel' }, { text: 'Discard', style: 'destructive',
        onPress: () => discard.mutate({ id: job.id, userId: job.user_id }, { onError: failure }) },
    ]);
  if (query.isError) return (
    <Pressable onPress={() => query.refetch()} style={{ padding: 16 }}>
      <Text style={{ color: c.muted }}>Could not load meals awaiting review. Tap to retry.</Text>
    </Pressable>
  );
  if (!query.data?.length) return null;
  return (
    <View style={{ paddingHorizontal: 16, marginBottom: 16 }}>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', marginBottom: 4 }}>Awaiting review</Text>
      <Text style={{ color: c.muted, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>
        Saved safely. Nutrition counts toward your totals after you review and approve it.
      </Text>
      {query.data.map((job) => {
        const ready = job.status === 'review';
        const paused = job.status === 'paused';
        const next = new Date(job.next_attempt_at);
        const status = ready ? 'Needs your review' : paused ? 'Analysis paused'
          : job.status === 'processing' ? 'Analysing your meal…'
          : job.attempts > 0 && next.getTime() > Date.now()
            ? `Will retry at ${next.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
            : 'Waiting for analysis';
        return (
          <View key={job.id} style={{ backgroundColor: c.surface, borderColor: c.border,
            borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name={ready ? 'flag-outline' : paused ? 'pause-circle-outline' : 'time-outline'} size={18} color={c.tint} />
              <Text style={{ color: c.tint, fontWeight: '600', fontSize: 13, flex: 1 }}>{status}</Text>
              <Pressable onPress={() => onDiscard(job)} disabled={discard.isPending} hitSlop={8}
                accessibilityRole="button" accessibilityLabel="Discard saved meal">
                <Ionicons name="trash-outline" size={18} color={c.muted} />
              </Pressable>
            </View>
            <Text style={{ color: c.text, fontSize: 15, marginTop: 8 }} numberOfLines={3}>
              {job.description || job.result?.items.map((item) => item.name).join(', ') || 'Food photo'}
            </Text>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>{job.logged_for_date}</Text>
            {job.last_error && <Text style={{ color: c.muted, fontSize: 12, marginTop: 6 }}>{job.last_error}</Text>}
            {ready && job.result && <Text style={{ color: c.muted, fontSize: 13, marginTop: 6 }}>
              Estimate: {Math.round(job.result.total.calories)} kcal · {Math.round(job.result.total.protein_g)}g protein
            </Text>}
            {(ready || paused) && <Pressable
              accessibilityRole="button" disabled={retry.isPending}
              onPress={() => ready ? router.push({ pathname: '/food/capture', params: { reviewId: job.id } })
                : retry.mutate({ id: job.id, userId: job.user_id }, { onError: failure })}
              style={({ pressed }) => ({ alignSelf: 'flex-start', paddingHorizontal: 16,
                paddingVertical: 10, marginTop: 12, borderRadius: 10, backgroundColor: c.tint, opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: c.onTint, fontWeight: '700' }}>{ready ? 'Review and edit' : 'Retry analysis'}</Text>
            </Pressable>}
          </View>
        );
      })}
    </View>
  );
}
