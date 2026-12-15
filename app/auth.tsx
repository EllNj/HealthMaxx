import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

import { supabase } from '@/src/lib/supabase';
import { ensureProfile } from '@/src/features/profile/seedProfile';
import { Colors } from '@/constants/theme';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const scheme = useColorScheme() ?? 'light';
  const c = Colors[scheme];
  const onTint = c.onTint;
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    if (loading) return;
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      Alert.alert('Missing fields', 'Enter an email and password.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: normalizedEmail, password });
        if (error) throw error;
        if (data.user && data.session) {
          await ensureProfile(data.user.id);
        } else if (data.user && !data.session) {
          Alert.alert(
            'Check your email',
            'Open the confirmation link in your email, then return here to sign in.'
          );
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
        if (data.user) await ensureProfile(data.user.id);
      }
    } catch (e: any) {
      Alert.alert('Auth error', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: c.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.brandMark}>
          <Text style={styles.brandInitial}>H</Text>
        </View>
        <Text style={[styles.title, { color: c.text }]}>HealthMaxx</Text>
        <Text style={[styles.subtitle, { color: c.muted }]}>
          {mode === 'signin' ? 'Sign in to pick up where you left off' : 'Create your account'}
        </Text>

        <TextInput
          style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
          placeholder="Email address"
          placeholderTextColor={c.muted}
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          editable={!loading}
          accessibilityLabel="Email address"
        />
        <TextInput
          ref={passwordRef}
          style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
          placeholder="Password"
          placeholderTextColor={c.muted}
          autoCapitalize="none"
          secureTextEntry
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          returnKeyType="go"
          onSubmitEditing={submit}
          value={password}
          onChangeText={setPassword}
          editable={!loading}
          accessibilityLabel="Password"
        />

        <Pressable
          style={({ pressed }) => [styles.button, { backgroundColor: c.tint, opacity: pressed ? 0.82 : 1 }]}
          onPress={submit}
          disabled={loading}>
          {loading ? (
            <ActivityIndicator color={onTint} />
          ) : (
            <Text style={[styles.buttonText, { color: onTint }]}>{mode === 'signin' ? 'Sign in' : 'Create account'}</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
          disabled={loading}>
          <Text style={[styles.switchMode, { color: c.tint }]}>
            {mode === 'signin' ? 'Need an account? Sign up' : 'Have an account? Sign in'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flexGrow: 1, paddingHorizontal: 28, paddingVertical: 48, justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  brandMark: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#13786B', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  brandInitial: { fontSize: 28, fontWeight: '800', color: '#fff' },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8, marginBottom: 4 },
  subtitle: { fontSize: 15, marginBottom: 28 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    fontSize: 16,
    color: '#000',
  },
  button: {
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: { fontWeight: '700', fontSize: 16 },
  switchMode: { textAlign: 'center', marginTop: 20, fontSize: 14, fontWeight: '600' },
});
