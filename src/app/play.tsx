import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { aiTakeTurn } from '@/game/ai';
import { TRIBES } from '@/game/data';
import { GameError, applyAction } from '@/game/engine';
import type { Action } from '@/game/types';
import { clearLocal, loadLocal, saveLocal, type LocalGame } from '@/lib/localGame';
import { Btn } from '@/ui/Btn';
import { GameScreen } from '@/ui/GameScreen';
import { C } from '@/ui/theme';

export default function PlayScreen() {
  const [game, setGame] = useState<LocalGame | null>(() => loadLocal());
  const firstHuman = game ? Math.max(0, game.state.players.findIndex((p) => p.human)) : 0;
  const [viewer, setViewer] = useState(firstHuman);

  const state = game?.state;

  // Tours de l'IA, joués un par un pour laisser l'interface respirer.
  useEffect(() => {
    if (!game || game.state.winner !== null) return;
    const cur = game.state.players[game.state.currentPlayer];
    if (cur.human) return;
    const t = setTimeout(() => {
      const next = { ...game, state: aiTakeTurn(game.state) };
      saveLocal(next);
      setGame(next);
    }, 300);
    return () => clearTimeout(t);
  }, [game]);

  const onAction = useCallback(
    (a: Action): string | null => {
      if (!game) return 'Aucune partie.';
      try {
        const next = { ...game, state: applyAction(game.state, a) };
        saveLocal(next);
        setGame(next);
        return null;
      } catch (e) {
        if (e instanceof GameError) return e.message;
        throw e;
      }
    },
    [game],
  );

  if (!game || !state) return <Redirect href="/" />;

  const current = state.players[state.currentPlayer];
  // Passe et Joue : écran de transition entre deux joueurs humains.
  const handoff = game.hotseat && state.winner === null && current.human && state.currentPlayer !== viewer;
  const canAct = state.winner === null && current.human && state.currentPlayer === viewer && !handoff;
  const busy = !current.human && state.winner === null ? `Tour de ${current.name} (${TRIBES[current.tribe].name})…` : null;

  if (handoff) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.h1}>Au tour de {current.name}</Text>
        <Text style={styles.muted}>Passez l’appareil au joueur suivant.</Text>
        <Btn
          tone="primary"
          label="Commencer mon tour"
          onPress={() => {
            setViewer(state.currentPlayer);
          }}
        />
      </View>
    );
  }

  return (
    <GameScreen
      state={state}
      viewer={viewer}
      canAct={canAct}
      busy={busy}
      onAction={onAction}
      subtitle={game.hotseat ? 'Passe et Joue' : state.settings.mode === 'perfection' ? 'Perfection' : 'Domination'}
      onExit={() => {
        if (state.winner !== null) clearLocal();
        router.replace('/');
      }}
    />
  );
}

const styles = StyleSheet.create({
  handoff: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  h1: { color: C.text, fontSize: 26, fontWeight: '800' },
  muted: { color: C.muted, fontSize: 15 },
});
