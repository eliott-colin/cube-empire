import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { TribeId } from '@/game/types';
import { useAuth } from '@/lib/auth';
import { createOnlineGame, joinGame, listMyGames, listOpenGames, type GameRow } from '@/lib/online';
import { isOnlineConfigured } from '@/lib/supabase';
import { Btn } from '@/ui/Btn';
import { Segmented, TribePicker } from '@/ui/TribePicker';
import { C } from '@/ui/theme';

export default function Lobby() {
  const { session, ready, username, signOut } = useAuth();
  const [mine, setMine] = useState<GameRow[]>([]);
  const [open, setOpen] = useState<GameRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [mode, setMode] = useState<'glory' | 'domination'>('glory');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [maxTurns, setMaxTurns] = useState(30);
  const [tribe, setTribe] = useState<TribeId>('montagnards');

  const uid = session?.user.id;
  const refresh = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setErr(null);
    try {
      const [m, o] = await Promise.all([listMyGames(uid), listOpenGames()]);
      setMine(m);
      setOpen(o.filter((g) => !m.some((x) => x.id === g.id)));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  if (!isOnlineConfigured) return <Redirect href="/auth" />;
  if (!ready) return null;
  if (!session) return <Redirect href="/auth" />;

  const create = async () => {
    try {
      const id = await createOnlineGame(mode, maxPlayers, maxTurns, tribe);
      router.push({ pathname: '/online/[id]', params: { id } });
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const label = (g: GameRow) =>
    `${g.mode === 'glory' ? 'Gloire' : 'Conquête'} · ${g.max_players} joueurs max${g.mode === 'glory' ? ` · ${g.max_turns} tours` : ''}`;

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={C.text} />}>
      <View style={styles.row}>
        <Text style={[styles.h, { flex: 1 }]}>Bonjour {username ?? ''}</Text>
        <Btn small label="Actualiser" onPress={refresh} />
        <Btn small label="Déconnexion" onPress={signOut} />
      </View>
      {err && <Text style={styles.err}>{err}</Text>}

      {!creating ? (
        <Btn tone="primary" label="Créer un salon" onPress={() => setCreating(true)} />
      ) : (
        <View style={styles.card}>
          <Text style={styles.h}>Nouveau salon</Text>
          <Segmented value={mode} onChange={setMode} options={[{ v: 'glory', label: 'Gloire (score)' }, { v: 'domination', label: 'Conquête' }]} />
          <Text style={styles.p}>Joueurs maximum</Text>
          <Segmented value={maxPlayers} onChange={setMaxPlayers} options={[2, 3, 4, 6, 8, 12].map((n) => ({ v: n, label: String(n) }))} />
          {mode === 'glory' && (
            <>
              <Text style={styles.p}>Nombre de tours</Text>
              <Segmented value={maxTurns} onChange={setMaxTurns} options={[20, 30, 50].map((n) => ({ v: n, label: String(n) }))} />
            </>
          )}
          <Text style={styles.p}>Votre tribu</Text>
          <TribePicker value={tribe} onChange={setTribe} />
          <Btn tone="primary" label="Créer" onPress={create} />
          <Btn label="Annuler" onPress={() => setCreating(false)} />
        </View>
      )}

      <Text style={styles.h}>Mes parties</Text>
      {mine.length === 0 && <Text style={styles.p}>Aucune partie pour l’instant.</Text>}
      {mine.map((g) => (
        <Pressable key={g.id} style={styles.card} onPress={() => router.push({ pathname: '/online/[id]', params: { id: g.id } })}>
          <Text style={styles.cardTitle}>{label(g)}</Text>
          <Text style={[styles.p, g.current_user_id === uid && { color: C.accent, fontWeight: '800' }]}>
            {g.status === 'lobby' ? 'Salon en attente' : g.status === 'finished' ? 'Terminée' : g.current_user_id === uid ? 'À vous de jouer' : 'En attente d’un adversaire'}
          </Text>
        </Pressable>
      ))}

      <Text style={styles.h}>Salons ouverts</Text>
      {open.length === 0 && <Text style={styles.p}>Aucun salon ouvert. Créez-en un.</Text>}
      {open.map((g) => (
        <View key={g.id} style={styles.card}>
          <Text style={styles.cardTitle}>{label(g)}</Text>
          <Btn
            small
            tone="ok"
            label="Rejoindre"
            onPress={async () => {
              try {
                await joinGame(g.id, tribe);
                router.push({ pathname: '/online/[id]', params: { id: g.id } });
              } catch (e) {
                setErr((e as Error).message);
              }
            }}
          />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  h: { color: C.text, fontSize: 17, fontWeight: '800' },
  p: { color: C.muted, fontSize: 14 },
  err: { color: '#ffb4a2', fontWeight: '700' },
  card: { backgroundColor: C.panel, borderRadius: 12, padding: 14, gap: 8 },
  cardTitle: { color: C.text, fontWeight: '700' },
});
