import { BUILDS, FORTIFY_COST, TECHS, UNITS, rewardChoices } from './data';
import {
  GameError,
  applyAction,
  attackTargets,
  canCapture,
  canFortify,
  canMove,
  canResearch,
  cityById,
  dist,
  homedUnits,
  infiltrateTargets,
  isEnemy,
  isExplored,
  ownedCities,
  previewCombat,
  reachable,
  techCost,

  trainableUnits,
  unitAt,
  unitById,
  unitCap,
  score,
} from './engine';
import type { Action, BuildKind, GameState, LevelReward, TechId, UnitType } from './types';

/**
 * IA gloutonne : capture, attaque si l'échange est favorable, avance vers la
 * cible la plus proche, développe ses villes puis recrute. Joue un tour complet.
 */
export function aiTakeTurn(initial: GameState): GameState {
  let s = initial;
  const p = s.currentPlayer;
  const act = (a: Action): boolean => {
    try {
      s = applyAction(s, a);
      return true;
    } catch (e) {
      if (e instanceof GameError) return false;
      throw e;
    }
  };

  // 1. Offres de paix : accepter si l'IA est distancée.
  for (const o of s.offers.filter((x) => x.to === p))
    if (score(s, p) < score(s, o.from)) act({ type: 'acceptPeace', from: o.from });

  // 2. Unités.
  const ids = s.units.filter((u) => u.owner === p).map((u) => u.id);
  for (const id of ids) {
    if (s.winner !== null) return s;
    playUnit(id);
  }

  // 3. Récompenses de niveau.
  for (const c of ownedCities(s, p)) {
    while (c.pendingRewards.length) {
      const cur = cityById(s, c.id)!;
      if (!cur.pendingRewards.length) break;
      if (!act({ type: 'reward', cityId: c.id, choice: chooseReward(cur.pendingRewards[0], c.capital) })) break;
    }
  }

  // 4. Constructions qui font croître la population.
  const order: BuildKind[] = ['harvestFruit', 'hunt', 'fish', 'farm', 'mine', 'lumber', 'port', 'temple', 'market'];
  for (const kind of order) {
    for (let i = 0; i < s.tiles.length; i++) {
      const t = s.tiles[i];
      if (t.terr === undefined || cityById(s, t.terr)?.owner !== p) continue;
      const pl = s.players[p];
      if (pl.stars < BUILDS[kind].cost) break;
      if (kind === 'temple' && pl.stars < 14) break;
      act({ type: 'build', x: i % s.size, y: Math.floor(i / s.size), kind });
    }
  }

  // 5. Recherche.
  const tech = pickTech(s, p);
  if (tech && canResearch(s, p, tech)) act({ type: 'research', tech });

  // 5 bis. Murailles sur la capitale dès que la Fortification est connue.
  const capital = ownedCities(s, p).find((c) => c.capital);
  if (capital && canFortify(s, p, capital) && s.players[p].stars >= FORTIFY_COST + 6)
    act({ type: 'fortify', cityId: capital.id });

  // 6. Recrutement.
  for (const c of ownedCities(s, p)) {
    const cur = cityById(s, c.id)!;
    if (unitAt(s, cur.x, cur.y) || homedUnits(s, cur) >= unitCap(cur)) continue;
    const choice = pickUnit(s, p);
    if (choice) act({ type: 'train', cityId: cur.id, unit: choice });
  }

  act({ type: 'endTurn' });
  return s;

  // ------------------------------------------------------------------------
  function playUnit(id: number) {
    let u = unitById(s, id);
    if (!u) return;
    if (canCapture(s, u)) {
      act({ type: 'capture', unitId: id });
      return;
    }
    if (u.type === 'capucin') {
      const tgt = infiltrateTargets(s, u)[0];
      if (tgt) {
        act({ type: 'infiltrate', unitId: id, cityId: tgt.id });
        return;
      }
    }
    if (tryAttack(id)) {
      u = unitById(s, id);
      if (!u) return;
    }
    // Soin si affaibli et aucune cible.
    if (u.hp < UNITS[u.type].hp * 0.4 && !u.moved && !u.attacked) {
      act({ type: 'heal', unitId: id });
      return;
    }
    // Un défenseur garde sa ville.
    const onOwnCity = s.cities.some((c) => c.owner === p && c.x === u!.x && c.y === u!.y);
    if (u.type === 'defender' && onOwnCity) return;

    if (canMove(u)) {
      const target = findTarget(u.x, u.y, u.type);
      if (target) {
        const reach = reachable(s, u);
        let best: [number, number] | null = null;
        let bestD = dist(u.x, u.y, target[0], target[1]);
        reach.forEach((_, i) => {
          const x = i % s.size;
          const y = Math.floor(i / s.size);
          const d = dist(x, y, target[0], target[1]);
          if (d < bestD) {
            bestD = d;
            best = [x, y];
          }
        });
        if (best) act({ type: 'move', unitId: id, x: best[0], y: best[1] });
      }
    }
    tryAttack(id);
  }

  function tryAttack(id: number): boolean {
    const u = unitById(s, id);
    if (!u) return false;
    let bestId = -1;
    let bestVal = 0;
    for (const t of attackTargets(s, u)) {
      const { damage, retaliation } = previewCombat(s, u, t);
      const kill = damage >= t.hp;
      const val = damage - retaliation + (kill ? 10 : 0) - (retaliation >= u.hp ? 20 : 0);
      if (val > bestVal) {
        bestVal = val;
        bestId = t.id;
      }
    }
    if (bestId < 0) return false;
    return act({ type: 'attack', unitId: id, targetId: bestId });
  }

  function findTarget(x: number, y: number, type: UnitType): [number, number] | null {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const c of s.cities) {
      if (c.owner === p) continue;
      if (!isExplored(s, p, c.x, c.y)) continue;
      if (c.owner >= 0 && !isEnemy(s, p, c.owner)) continue;
      if (type === 'capucin' && c.owner < 0) continue;
      const occ = unitAt(s, c.x, c.y);
      if (occ && occ.owner === p && !(occ.x === x && occ.y === y)) continue;
      const d = dist(x, y, c.x, c.y) + (c.owner >= 0 ? 2 : 0);
      if (d < bd) {
        bd = d;
        best = [c.x, c.y];
      }
    }
    if (best && bd <= 8) return best;
    // Sinon, explorer la case inconnue la plus proche.
    let ex: [number, number] | null = null;
    let ed = Infinity;
    for (let i = 0; i < s.tiles.length; i++) {
      if (s.players[p].explored.charCodeAt(i) === 49) continue;
      const tx = i % s.size;
      const ty = Math.floor(i / s.size);
      const d = dist(x, y, tx, ty);
      if (d < ed) {
        ed = d;
        ex = [tx, ty];
      }
    }
    return ex ?? best;
  }
}

function chooseReward(level: number, capital: boolean): LevelReward {
  const [a, b] = rewardChoices(level);
  if (level === 3) return capital ? 'walls' : 'resources';
  if (level === 4) return 'population';
  if (level >= 5) return level % 2 ? 'giant' : 'park';
  return a ?? b;
}

function pickTech(s: GameState, p: number): TechId | null {
  const pl = s.players[p];
  const counts: Record<string, number> = {};
  for (const t of s.tiles) {
    if (t.terr === undefined || cityById(s, t.terr)?.owner !== p) continue;
    if (t.r) counts[t.r] = (counts[t.r] ?? 0) + 1;
    if (t.t === 'forest' && !t.r && !t.imp) counts.wood = (counts.wood ?? 0) + 1;
  }
  const wish: [TechId, number][] = [
    ['organization', (counts.fruit ?? 0) * 3],
    ['hunting', (counts.animal ?? 0) * 3],
    ['fishing', (counts.fish ?? 0) * 3],
    ['farming', (counts.crop ?? 0) * 3],
    ['mining', (counts.metal ?? 0) * 3],
    ['forestry', (counts.wood ?? 0) * 1.5],
    ['riding', 4],
    ['climbing', 2.5],
    ['archery', 3],
    ['roads', ownedCities(s, p).length >= 3 ? 4 : 1],
    ['strategy', 2],
    ['smithery', s.turn > 10 ? 5 : 1],
    ['spirituality', s.turn > 8 ? 3 : 0.5],
    ['philosophy', ownedCities(s, p).length >= 3 ? 6 : 0],
    ['mathematics', s.turn > 14 ? 4 : 0],
    ['trade', s.turn > 12 ? 4 : 0],
    ['navigation', (counts.fish ?? 0) > 1 ? 2 : 0.5],
    ['diplomacy', s.turn > 16 ? 2 : 0],
    ['fortification', s.turn > 10 ? 2 : 0],
    ['longbow', s.turn > 12 && pl.techs.includes('archery') ? 3 : 0],
    ['warships', (counts.fish ?? 0) > 2 && s.turn > 12 ? 2 : 0],
    ['monarchy', ownedCities(s, p).length >= 4 ? 7 : 0],
    ['admiralty', s.turn > 18 ? 2 : 0],
    ['engineering', s.turn > 18 ? 3 : 0],
    ['tactics', s.turn > 18 ? 2 : 0],
    ['chivalry', s.turn > 16 && pl.techs.includes('riding') ? 3 : 0],
    ['bastion', s.turn > 20 ? 2 : 0],
  ];
  let best: TechId | null = null;
  let bestVal = 0;
  for (const [t, w] of wish) {
    if (pl.techs.includes(t) || w <= 0) continue;
    let target: TechId = t;
    const req = TECHS[t].requires;
    if (req && !pl.techs.includes(req)) target = req;
    if (pl.techs.includes(target)) continue;
    const val = w / techCost(s, p, target);
    if (val > bestVal) {
      bestVal = val;
      best = target;
    }
  }
  return best;
}

function pickUnit(s: GameState, p: number): UnitType | null {
  const pl = s.players[p];
  const avail: UnitType[] = trainableUnits(s, p).filter((t) => t !== 'capucin' && t !== 'defender');
  const prefs: UnitType[] =
    pl.stars >= 20
      ? ['catapult', 'swordsman', 'archer', 'rider', 'warrior']
      : s.turn < 8
      ? ['rider', 'warrior', 'archer']
      : ['swordsman', 'catapult', 'archer', 'rider', 'warrior'];
  const mine = s.units.filter((u) => u.owner === p).length;
  if (mine > ownedCities(s, p).length * 2 + 2 && pl.stars < 12) return null;
  for (const t of prefs) if (avail.includes(t) && pl.stars >= UNITS[t].cost) return t;
  return null;
}

// Utilitaire exporté pour les tests : simulation complète IA contre IA.
export function simulate(s: GameState, maxSteps = 5000): GameState {
  let cur = s;
  for (let i = 0; i < maxSteps && cur.winner === null; i++) cur = aiTakeTurn(cur);
  return cur;
}

