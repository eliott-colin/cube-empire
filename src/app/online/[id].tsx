import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { TRIBES } from '@/game/data';
import { GameError, applyAction, createGame } from '@/game/engine';
import type { Action, GameState, TribeId } from '@/game/types';
import { useAuth } from '@/lib/auth';
import { kv } from '@/lib/kv';
import { getGame, getSeats, joinGame, leaveGame, startGame, submitTurn, subscribeGame, type GameRow, type SeatRow } from '@/lib/online';
import { Btn } from '@/ui/Btn';
import { GameScreen } from '@/ui/GameScreen';
import { TribePicker } from '@/ui/TribePicker';
import { C } from '@/ui/theme';

export default function OnlineGame() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useAuth();
  const [row, setRow] = useState<GameRow | null>(null);
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [override, setOverride] = useState<{ key: string; state: GameState | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [tribe, setTribe] = useState<TribeId>('nomades');
  const uid = session?.user.id;
  const draftKey = row ? `empire-cubique:brouillon:${id}:${row.version}` : '';

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [g, s] = await Promise.all([getGame(id), getSeats(id)]);
      setRow(g);
      setSeats(s);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    if (!uid || !id) return;
    let alive = true;
    const refresh = () =>
      Promise.all([getGame(id), getSeats(id)])
        .then(([g, s]) => {
          if (!alive) return;
          setRow(g);
          setSeats(s);
          setErr(null);
        })
        .catch((e: Error) => alive && setErr(e.message));
    refresh();
    const unsubscribe = subscribeGame(id, refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [id, uid]);

  // Brouillon local du tour en cours (repris après un redémarrage de l'application).
  const savedDraft = useMemo(() => {
    if (!draftKey) return null;
    const raw = kv.get(draftKey);
    return raw ? (JSON.parse(raw) as GameState) : null;
  }, [draftKey]);
  const draft = override?.key === draftKey ? override.state : savedDraft;
  const setDraft = useCallback((st: GameState | null) => setOverride({ key: draftKey, state: st }), [draftKey]);

  const mySeat = seats.find((s) => s.user_id === uid);
  const isMyTurn = row?.status === 'active' && row.current_user_id === uid;

  const onAction = useCallback(
    (a: Action): string | null => {
      if (!row?.state || !isMyTurn || sending) return 'Ce n’est pas votre tour.';
      const base = draft ?? row.state;
      try {
        const next = applyAction(base, a);
        if (a.type === 'endTurn') {
          setSending(true);
          submitTurn(row.id, row.version, next)
            .then(() => {
              kv.remove(draftKey);
              setDraft(null);
              return load();
            })
            .catch((e: Error) => setErr(`Envoi impossible : ${e.message}`))
            .finally(() => setSending(false));
          setDraft(next);
          return null;
        }
        setDraft(next);
        kv.set(draftKey, JSON.stringify(next));
        return null;
      } catch (e) {
        if (e instanceof GameError) return e.message;
        throw e;
      }
    },
    [row, isMyTurn, sending, draft, draftKey, load, setDraft],
  );

  if (!ready) return null;
  if (!session) return <Redirect href="/auth" />;
  if (!row)
    return (
      <View style={styles.center}>
        <Text style={styles.p}>{err ?? 'Chargement…'}</Text>
        <Btn label="Retour" onPress={() => router.replace('/online')} />
      </View>
    );

  // ---------------------------------------------------------------- Salon
  if (row.status === 'lobby') {
    const isHost = row.host_id === uid;
    const takenTribes = seats.filter((s) => s.user_id !== uid).map((s) => s.tribe);
    return (
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content}>
        <Text style={styles.h}>
          Salon · {row.mode === 'glory' ? `Gloire (${row.max_turns} tours)` : 'Conquête'} · {seats.length}/{row.max_players}
        </Text>
        {seats.map((s) => (
          <View key={s.user_id} style={styles.seat}>
            <View style={[styles.dot, { backgroundColor: TRIBES[s.tribe].color }]} />
            <Text style={styles.text}>
              {s.profiles?.username ?? 'Joueur'} · {TRIBES[s.tribe].name}
              {s.user_id === row.host_id ? ' (hôte)' : ''}
            </Text>
          </View>
        ))}
        {err && <Text style={styles.err}>{err}</Text>}
        <Text style={styles.p}>{mySeat ? 'Changer de tribu :' : 'Choisissez votre tribu :'}</Text>
        <TribePicker value={mySeat?.tribe ?? tribe} exclude={takenTribes} onChange={async (t) => {
          setTribe(t);
          try { await joinGame(row.id, t); await load(); } catch (e) { setErr((e as Error).message); }
        }} />
        {!mySeat && (
          <Btn tone="ok" label="Rejoindre le salon" onPress={async () => {
            try { await joinGame(row.id, tribe); await load(); } catch (e) { setErr((e as Error).message); }
          }} />
        )}
        {isHost && (
          <Btn
            tone="primary"
            label={seats.length < 2 ? 'En attente de joueurs…' : 'Lancer la partie'}
            disabled={seats.length < 2}
            onPress={async () => {
              const state = createGame(
                seats.map((s) => ({ name: s.profiles?.username ?? `Joueur ${s.seat + 1}`, tribe: s.tribe, human: true, userId: s.user_id })),
                { mode: row.mode, maxTurns: row.max_turns },
              );
              try { await startGame(row.id, state); await load(); } catch (e) { setErr((e as Error).message); }
            }}
          />
        )}
        {mySeat && (
          <Btn tone="danger" label={isHost ? 'Supprimer le salon' : 'Quitter le salon'} onPress={async () => {
            try { await leaveGame(row.id); router.replace('/online'); } catch (e) { setErr((e as Error).message); }
          }} />
        )}
        <Btn label="Retour" onPress={() => router.replace('/online')} />
      </ScrollView>
    );
  }

  // ---------------------------------------------------------------- Partie
  if (!row.state || !mySeat)
    return (
      <View style={styles.center}>
        <Text style={styles.p}>Vous ne participez pas à cette partie.</Text>
        <Btn label="Retour" onPress={() => router.replace('/online')} />
      </View>
    );

  const shown = isMyTurn && draft ? draft : row.state;
  const current = row.state.players[row.state.currentPlayer];
  return (
    <GameScreen
      state={shown}
      viewer={mySeat.seat}
      canAct={isMyTurn && !sending && shown.currentPlayer === mySeat.seat}
      busy={sending ? 'Envoi du tour…' : !isMyTurn && row.status === 'active' ? `Tour de ${current.name}…` : err}
      onAction={onAction}
      subtitle={row.mode === 'glory' ? 'En ligne · Gloire' : 'En ligne · Conquête'}
      onExit={() => router.replace('/online')}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  h: { color: C.text, fontSize: 18, fontWeight: '800' },
  p: { color: C.muted, fontSize: 14 },
  text: { color: C.text, fontSize: 15 },
  err: { color: '#ffb4a2', fontWeight: '700' },
  seat: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel, padding: 10, borderRadius: 10 },
  dot: { width: 18, height: 18, borderRadius: 4 },
});
