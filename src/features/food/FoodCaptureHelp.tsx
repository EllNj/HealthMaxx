import { Text, useColorScheme, View } from 'react-native';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/src/features/auth/useAuth';
import { useFoodCaptureStatus } from './foodCapture';

export function FoodCaptureHelp() {
  const c = Colors[useColorScheme() ?? 'light'];
  const status = useFoodCaptureStatus();
  const { session } = useAuth();
  if (!status.available || status.userId !== session?.user.id) return null;
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 16, padding: 14, borderRadius: 16,
      borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
      <Text style={{ color: c.text, fontWeight: '700', marginBottom: 6 }}>Siri & photo sharing</Text>
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 20 }}>
        {status.pending > 0 ? `${status.pending} saved import${status.pending === 1 ? '' : 's'} waiting on this iPhone. Keep HealthMaxx open to retry sending.\n` : ''}
        {status.pending > 0 && status.message ? `${status.message}\n` : ''}
        {status.ready ? 'Say “Log food in HealthMaxx” or “Photograph food in HealthMaxx.” In Photos, tap Share → HealthMaxx. Shared meals wait for your review.'
          : status.message || 'Connecting Siri and photo sharing…'}
      </Text>
    </View>
  );
}
