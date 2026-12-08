import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { REGULAR_TRIBES, TRIBES } from '@/game/data';
import { createGame } from '@/game/engine';
import { shuffle } from '@/game/rng';
import type { Difficulty, GameMode, PlayerSetup, TribeId } from '@/game/types';
import { saveLocal } from '@/lib/localGame';
import { Btn } from '@/ui/Btn';
import { Segmented, TribePicker } from '@/ui/TribePicker';
import { C } from '@/ui/theme';

export default function SoloSetup() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const hotseat = kind === 'hotseat';
  const [mode, setMode] = useState<GameMode>('perfection');
  const [ais, setAis] = useState(hotseat ? 0 : 2);
  const [humans, setHumans] = useState(hotseat ? 2 : 1);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [tribes, setTribes] = useState<TribeId[]>(['montagnards', 'insulaires', 'nomades', 'sylvains']);
  const [editing, setEditing] = useState(0);

  const start = () => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const used = tribes.slice(0, humans);
    const pool = shuffle({ rng: seed }, REGULAR_TRIBES.filter((t) => !used.includes(t)));
    const setups: PlayerSetup[] = [
      ...used.map((t, i) => ({ name: hotseat ? `Joueur ${i + 1}` : 'Vous', tribe: t, human: true })),
      ...Array.from({ length: ais }, (_, i) => {
        const t = pool[i % pool.length];
        return { name: `IA ${TRIBES[t].name}`, tribe: t, human: false };
      }),
    ];
    const state = createGame(setups, { mode, maxTurns: 30, difficulty }, seed);
    saveLocal({ state, hotseat });
    router.replace('/play');
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content}>
      <Text style={styles.h}>Mode de jeu</Text>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { v: 'perfection', label: 'Perfection (30 tours)' },
          { v: 'domination', label: 'Domination' },
        ]}
      />

      {hotseat && (
        <>
          <Text style={styles.h}>Joueurs humains</Text>
          <Segmented value={humans} onChange={(n) => { setHumans(n); setEditing(0); }} options={[2, 3, 4].map((n) => ({ v: n, label: String(n) }))} />
        </>
      )}

      <Text style={styles.h}>Adversaires IA</Text>
      <Segmented
        value={ais}
        onChange={setAis}
        options={(hotseat ? [0, 1, 2, 3] : [1, 2, 3, 4, 5]).map((n) => ({ v: n, label: String(n) }))}
      />

      {ais > 0 && (
        <>
          <Text style={styles.h}>Difficulté de l’IA</Text>
          <Segmented
            value={difficulty}
            onChange={setDifficulty}
            options={[
              { v: 'easy', label: 'Facile' },
              { v: 'normal', label: 'Normale' },
              { v: 'hard', label: 'Difficile' },
            ]}
          />
        </>
      )}

      {hotseat && (
        <Segmented
          value={editing}
          onChange={setEditing}
          options={Array.from({ length: humans }, (_, i) => ({ v: i, label: `Tribu du joueur ${i + 1}` }))}
        />
      )}
      <Text style={styles.h}>{hotseat ? `Tribu du joueur ${editing + 1}` : 'Votre tribu'}</Text>
      <TribePicker
        value={tribes[editing]}
        exclude={tribes.slice(0, humans).filter((_, i) => i !== editing)}
        onChange={(t) => setTribes((arr) => arr.map((x, i) => (i === editing ? t : x)))}
      />

      <Btn tone="primary" label="Lancer la partie" onPress={start} disabled={humans + ais < 2} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  h: { color: C.text, fontSize: 16, fontWeight: '800', marginTop: 6 },
});
