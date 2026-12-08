import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '@/lib/auth';
import { isOnlineConfigured } from '@/lib/supabase';
import { Btn } from '@/ui/Btn';
import { Segmented } from '@/ui/TribePicker';
import { C } from '@/ui/theme';

export default function AuthScreen() {
  const { signIn, signUp, session, username, signOut } = useAuth();
  const [tab, setTab] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOnlineConfigured)
    return (
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content}>
        <Text style={styles.p}>Le multijoueur n’est pas configuré dans cette version (variables Supabase absentes).</Text>
      </ScrollView>
    );

  if (session)
    return (
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content}>
        <Text style={styles.h}>Connecté en tant que {username ?? session.user.email}</Text>
        <Btn tone="primary" label="Aller au multijoueur" onPress={() => router.replace('/online')} />
        <Btn label="Se déconnecter" onPress={signOut} />
      </ScrollView>
    );

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    const err = tab === 'in' ? await signIn(email.trim(), password) : await signUp(email.trim(), password, name.trim());
    setBusy(false);
    if (err) setMsg(err);
    else router.replace('/online');
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Segmented value={tab} onChange={setTab} options={[{ v: 'in', label: 'Connexion' }, { v: 'up', label: 'Créer un compte' }]} />
      {tab === 'up' && (
        <TextInput style={styles.input} placeholder="Pseudo" placeholderTextColor={C.muted} autoCapitalize="none" value={name} onChangeText={setName} />
      )}
      <TextInput
        style={styles.input}
        placeholder="Adresse e-mail"
        placeholderTextColor={C.muted}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Mot de passe"
        placeholderTextColor={C.muted}
        secureTextEntry
        autoComplete={tab === 'in' ? 'current-password' : 'new-password'}
        value={password}
        onChangeText={setPassword}
      />
      {msg && <Text style={styles.err}>{msg}</Text>}
      <Btn tone="primary" label={tab === 'in' ? 'Se connecter' : 'Créer mon compte'} disabled={busy || !email || password.length < 6} onPress={submit} />
      <Text style={styles.small}>Un compte est requis pour jouer en ligne. Le mode solo reste accessible sans compte.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, maxWidth: 480, width: '100%', alignSelf: 'center' },
  input: { backgroundColor: C.panel, color: C.text, borderRadius: 10, padding: 12, fontSize: 16 },
  h: { color: C.text, fontSize: 18, fontWeight: '800' },
  p: { color: C.muted, fontSize: 15 },
  small: { color: C.muted, fontSize: 12 },
  err: { color: '#ffb4a2', fontWeight: '700' },
});
