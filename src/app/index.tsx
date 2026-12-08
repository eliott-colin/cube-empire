import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { loadLocal } from '@/lib/localGame';
import { Btn } from '@/ui/Btn';
import { C } from '@/ui/theme';

export default function Menu() {
  const [saved] = useState(() => loadLocal());
  const canResume = saved && saved.state.winner === null;
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.logo}>
          {['#d64541', '#e6b422', '#2e9e5b', '#2f6fd6'].map((c, i) => (
            <View key={c} style={[styles.cube, { backgroundColor: c, transform: [{ rotate: '45deg' }, { translateY: i % 2 ? 8 : 0 }] }]} />
          ))}
        </View>
        <Text style={styles.title}>Empire Cubique</Text>
        <Text style={styles.subtitle}>Explorer · Étendre · Exploiter · Exterminer</Text>
        <View style={styles.buttons}>
          {canResume && <Btn tone="primary" label="Reprendre la partie" onPress={() => router.push('/play')} />}
          <Btn tone={canResume ? 'neutral' : 'primary'} label="Solo contre l’IA" onPress={() => router.push({ pathname: '/solo', params: { kind: 'solo' } })} />
          <Btn label="Passe et Joue (local)" onPress={() => router.push({ pathname: '/solo', params: { kind: 'hotseat' } })} />
          <Btn label="Multijoueur en ligne" onPress={() => router.push('/online')} />
          <Btn label="Comment jouer" onPress={() => router.push('/tutorial')} />
        </View>
        <Text style={styles.footer}>Le mode solo fonctionne sans connexion internet.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  logo: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  cube: { width: 28, height: 28, borderRadius: 4 },
  title: { color: C.text, fontSize: 38, fontWeight: '900', letterSpacing: 1 },
  subtitle: { color: C.muted, fontSize: 14, marginBottom: 16 },
  buttons: { width: '100%', maxWidth: 360, gap: 10 },
  footer: { color: C.muted, fontSize: 12, marginTop: 20 },
});
