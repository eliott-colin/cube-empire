import { createGame, ranking } from '../src/game/engine';
import { simulate } from '../src/game/ai';
import { REGULAR_TRIBES } from '../src/game/data';
import type { GameMode, TribeId } from '../src/game/types';

let failures = 0;
const modes: GameMode[] = ['perfection', 'domination'];
for (let seed = 1; seed <= 10; seed++) {
  const n = 2 + (seed % 4);
  const tribes: TribeId[] = [...REGULAR_TRIBES, 'givrins'];
  const setups = Array.from({ length: n }, (_, i) => ({ name: `IA ${i + 1}`, tribe: tribes[(seed + i) % tribes.length], human: false }));
  const mode = modes[seed % 2];
  const t0 = Date.now();
  const g = createGame(setups, { mode, maxTurns: 30 }, seed * 7919);
  const end = simulate(g, mode === 'domination' ? 150 * n : 5000);
  const ms = Date.now() - t0;
  const ok = end.winner !== null || mode === 'domination';
  if (!ok) failures++;
  const r = ranking(end).map((x) => `${end.players[x.player].tribe}:${x.score}`).join(' ');
  console.log(`seed ${seed} ${mode} n=${n} tour=${end.turn} gagnant=${end.winner} villes=${end.cities.filter(c=>c.owner>=0).length}/${end.cities.length} unités=${end.units.length} ${ms}ms | ${r}`);
}
if (failures) { console.error(`${failures} partie(s) sans vainqueur`); process.exit(1); }
