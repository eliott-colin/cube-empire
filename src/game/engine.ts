import {
  BOAT,
  BUILDS,
  FORTIFY_COST,
  TECHS,
  TRIBES,
  UNITS,
  rewardChoices,
} from './data';
import { nextRandom, pick, randInt, shuffle } from './rng';
import type {
  Action,
  BuildKind,
  City,
  GameSettings,
  GameState,
  LevelReward,
  Player,
  PlayerSetup,
  TechId,
  Terrain,
  Tile,
  Unit,
  UnitType,
} from './types';

// ===========================================================================
// Utilitaires de base
// ===========================================================================

export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export const idx = (s: GameState, x: number, y: number) => y * s.size + x;
export const inBounds = (s: GameState, x: number, y: number) =>
  x >= 0 && y >= 0 && x < s.size && y < s.size;
export const tileAt = (s: GameState, x: number, y: number): Tile => s.tiles[idx(s, x, y)];
export const dist = (ax: number, ay: number, bx: number, by: number) =>
  Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export function neighbors(s: GameState, x: number, y: number, r = 1): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(s, nx, ny)) out.push([nx, ny]);
    }
  return out;
}

export const unitAt = (s: GameState, x: number, y: number) =>
  s.units.find((u) => u.x === x && u.y === y);
export const unitById = (s: GameState, id: number) => s.units.find((u) => u.id === id);
export const cityById = (s: GameState, id: number) => s.cities.find((c) => c.id === id);
export const cityAt = (s: GameState, x: number, y: number) => {
  const t = tileAt(s, x, y);
  return t.city !== undefined ? cityById(s, t.city) : undefined;
};
export const hasTech = (p: Player, t: TechId) => p.techs.includes(t);

/** Joueur propriétaire du territoire d'une case, ou -1. */
export function tileOwner(s: GameState, x: number, y: number): number {
  const t = tileAt(s, x, y);
  if (t.terr === undefined) return -1;
  return cityById(s, t.terr)?.owner ?? -1;
}

export function atPeace(s: GameState, a: number, b: number): boolean {
  if (a === b) return true;
  const until = s.players[a]?.peace[b];
  return until !== undefined && until >= s.turn;
}

export const isEnemy = (s: GameState, a: number, b: number) => a !== b && !atPeace(s, a, b);

function log(s: GameState, msg: string) {
  s.log.push(`T${s.turn} · ${msg}`);
  if (s.log.length > 60) s.log.splice(0, s.log.length - 60);
}

export function isExplored(s: GameState, p: number, x: number, y: number): boolean {
  return s.players[p].explored.charCodeAt(idx(s, x, y)) === 49;
}

export function reveal(s: GameState, p: number, x: number, y: number, r: number) {
  const pl = s.players[p];
  const arr = pl.explored.split('');
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(s, nx, ny)) arr[idx(s, nx, ny)] = '1';
    }
  pl.explored = arr.join('');
}

// ===========================================================================
// Création de la partie et génération de la carte
// ===========================================================================

export const DEFAULT_SETTINGS: GameSettings = {
  mode: 'perfection',
  size: 12,
  maxTurns: 30,
  difficulty: 'normal',
};

export function mapSizeFor(players: number): number {
  if (players <= 2) return 11;
  if (players <= 4) return 14;
  if (players <= 6) return 16;
  if (players <= 9) return 18;
  return 20;
}

export function createGame(
  setups: PlayerSetup[],
  settings: Partial<GameSettings> = {},
  seed = Math.floor(Math.random() * 2 ** 31),
): GameState {
  const size = settings.size ?? mapSizeFor(setups.length);
  const full: GameSettings = { ...DEFAULT_SETTINGS, ...settings, size };
  const s: GameState = {
    version: 1,
    seed,
    rng: seed,
    size,
    settings: full,
    tiles: [],
    cities: [],
    units: [],
    players: setups.map((p) => ({
      name: p.name,
      tribe: p.tribe,
      human: p.human,
      userId: p.userId,
      stars: 5,
      techs: [TRIBES[p.tribe].startTech],
      explored: '0'.repeat(size * size),
      alive: true,
      peace: {},
      temples: 0,
    })),
    turn: 1,
    currentPlayer: 0,
    winner: null,
    nextId: 1,
    log: [],
    offers: [],
  };

  // 1. Emplacements des capitales : répartis sur un cercle autour du centre.
  const n = setups.length;
  const c = (size - 1) / 2;
  const rad = Math.max(2, size * 0.34);
  const startAngle = nextRandom(s) * Math.PI * 2;
  const capitals: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = startAngle + (i / n) * Math.PI * 2;
    const x = Math.min(size - 2, Math.max(1, Math.round(c + Math.cos(a) * rad)));
    const y = Math.min(size - 2, Math.max(1, Math.round(c + Math.sin(a) * rad)));
    capitals.push([x, y]);
  }

  // 2. Bruit de valeur grossier pour des régions cohérentes.
  const grid = Math.ceil(size / 3) + 2;
  const noiseA = Array.from({ length: grid * grid }, () => nextRandom(s));
  const noiseB = Array.from({ length: grid * grid }, () => nextRandom(s));
  const sample = (nz: number[], x: number, y: number) => {
    const gx = x / 3;
    const gy = y / 3;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const v = (i: number, j: number) => nz[j * grid + i];
    const a = v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx;
    const b = v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx;
    return a * (1 - fy) + b * fy;
  };

  const nearestTribe = (x: number, y: number) => {
    let best = 0;
    let bd = Infinity;
    capitals.forEach(([cx, cy], i) => {
      const d = dist(x, y, cx, cy);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return TRIBES[setups[best].tribe];
  };

  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const tribe = nearestTribe(x, y);
      const bias = tribe.terrainBias;
      const w: [Terrain, number][] = [
        ['field', 4 * (bias.field ?? 1) * (0.6 + sample(noiseA, x, y))],
        ['forest', 2.4 * (bias.forest ?? 1) * (0.4 + sample(noiseB, x, y) * 1.2)],
        ['mountain', 1.2 * (bias.mountain ?? 1) * (0.3 + sample(noiseA, x, y) * 1.4)],
        ['water', 2.2 * (bias.water ?? 1) * (1.4 - sample(noiseA, x, y) * 1.3)],
      ];
      const total = w.reduce((a, [, v]) => a + v, 0);
      let r = nextRandom(s) * total;
      let t: Terrain = 'field';
      for (const [k, v] of w) {
        r -= v;
        if (r <= 0) {
          t = k;
          break;
        }
      }
      s.tiles.push({ t });
    }

  // Les bords de carte sont plus souvent de l'eau (effet « planète carrée » insulaire).
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if ((x === 0 || y === 0 || x === size - 1 || y === size - 1) && nextRandom(s) < 0.35)
        tileAt(s, x, y).t = 'water';

  // 3. Capitales : case de plaine, au moins 5 cases de terre autour.
  capitals.forEach(([x, y], p) => {
    tileAt(s, x, y).t = 'field';
    const ring = shuffle(s, neighbors(s, x, y));
    let land = ring.filter(([nx, ny]) => tileAt(s, nx, ny).t !== 'water').length;
    for (const [nx, ny] of ring) {
      if (land >= 5) break;
      const t = tileAt(s, nx, ny);
      if (t.t === 'water') {
        t.t = 'field';
        land++;
      }
    }
    const city = makeCity(s, x, y, p);
    city.capital = true;
    city.name = TRIBES[setups[p].tribe].cityNames[0];
    claimTerritory(s, city);
    reveal(s, p, x, y, 2);
    spawnUnit(s, 'warrior', p, x, y, city.id, false);
  });

  // 4. Villages neutres espacés.
  const target = Math.round((size * size) / 16);
  const candidates = shuffle(
    s,
    Array.from({ length: size * size }, (_, i) => [i % size, Math.floor(i / size)] as [number, number]),
  );
  let placed = 0;
  for (const [x, y] of candidates) {
    if (placed >= target) break;
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) continue;
    const t = tileAt(s, x, y);
    if (t.t === 'water') continue;
    if (s.cities.some((cc) => dist(cc.x, cc.y, x, y) < 3)) continue;
    t.t = 'field';
    makeCity(s, x, y, -1);
    placed++;
  }

  // 5. Ressources.
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = tileAt(s, x, y);
      if (t.city !== undefined) continue;
      const near = s.cities.some((cc) => dist(cc.x, cc.y, x, y) <= 2) ? 1.6 : 0.6;
      const rb = nearestTribe(x, y).resourceBias;
      const roll = nextRandom(s);
      if (t.t === 'field') {
        if (roll < 0.18 * near * (rb.fruit ?? 1)) t.r = 'fruit';
        else if (roll < 0.18 * near * (rb.fruit ?? 1) + 0.14 * near * (rb.crop ?? 1)) t.r = 'crop';
      } else if (t.t === 'forest') {
        if (roll < 0.25 * near * (rb.animal ?? 1)) t.r = 'animal';
      } else if (t.t === 'mountain') {
        if (roll < 0.25 * near * (rb.metal ?? 1)) t.r = 'metal';
      } else if (t.t === 'water') {
        if (roll < 0.25 * near * (rb.fish ?? 1)) t.r = 'fish';
      }
    }

  // 6. Ruines.
  const ruins = Math.max(2, Math.round((size * size) / 45));
  let r = 0;
  for (const [x, y] of shuffle(s, candidates.slice())) {
    if (r >= ruins) break;
    const t = tileAt(s, x, y);
    if (t.city !== undefined || t.r || t.t === 'water') continue;
    if (capitals.some(([cx, cy]) => dist(cx, cy, x, y) <= 2)) continue;
    t.ruin = true;
    r++;
  }

  log(s, 'La partie commence.');
  startTurn(s, 0);
  return s;
}

function makeCity(s: GameState, x: number, y: number, owner: number): City {
  const city: City = {
    id: s.nextId++,
    x,
    y,
    owner,
    name: 'Village',
    level: 1,
    pop: 0,
    capital: false,
    walls: false,
    workshop: false,
    parks: 0,
    radius: 1,
    connected: false,
    pendingRewards: [],
  };
  s.cities.push(city);
  tileAt(s, x, y).city = city.id;
  return city;
}

function claimTerritory(s: GameState, city: City) {
  for (let dy = -city.radius; dy <= city.radius; dy++)
    for (let dx = -city.radius; dx <= city.radius; dx++) {
      const x = city.x + dx;
      const y = city.y + dy;
      if (!inBounds(s, x, y)) continue;
      const t = tileAt(s, x, y);
      if (t.terr === undefined) t.terr = city.id;
    }
  tileAt(s, city.x, city.y).terr = city.id;
}

function spawnUnit(
  s: GameState,
  type: UnitType,
  owner: number,
  x: number,
  y: number,
  homeCity: number,
  exhausted = true,
): Unit {
  const u: Unit = {
    id: s.nextId++,
    type,
    owner,
    x,
    y,
    hp: UNITS[type].hp,
    moved: exhausted,
    attacked: exhausted,
    fresh: false,
    homeCity,
    boat: tileAt(s, x, y).t === 'water',
  };
  s.units.push(u);
  return u;
}

// ===========================================================================
// Économie
// ===========================================================================

export function ownedCities(s: GameState, p: number) {
  return s.cities.filter((c) => c.owner === p);
}

export function cityIncome(s: GameState, c: City): number {
  let v = c.level + (c.capital ? 1 : 0) + (c.workshop ? 1 : 0) + c.parks;
  const pl = c.owner >= 0 ? s.players[c.owner] : undefined;
  const admiralty = !!pl && hasTech(pl, 'admiralty');
  if (pl && hasTech(pl, 'monarchy')) v += 1;
  for (const t of s.tiles) {
    if (t.terr !== c.id) continue;
    if (t.imp === 'market') v += 2;
    if (t.imp === 'port' && admiralty) v += 1;
  }
  return v;
}

export function income(s: GameState, p: number): number {
  let v = ownedCities(s, p).reduce((a, c) => a + cityIncome(s, c), 0);
  const pl = s.players[p];
  if (!pl.human) v += { easy: 0, normal: 1, hard: 3 }[s.settings.difficulty];
  return v;
}

export function techCost(s: GameState, p: number, tech: TechId): number {
  const pl = s.players[p];
  const cities = Math.max(1, ownedCities(s, p).length);
  const base = TECHS[tech].tier * cities + 4;
  return hasTech(pl, 'philosophy') ? Math.ceil(base * 0.67) : base;
}

export function canResearch(s: GameState, p: number, tech: TechId): boolean {
  const pl = s.players[p];
  const def = TECHS[tech];
  if (hasTech(pl, tech)) return false;
  if (def.requires && !hasTech(pl, def.requires)) return false;
  return pl.stars >= techCost(s, p, tech);
}

export const unitCap = (c: City) => c.level + 1;
export const homedUnits = (s: GameState, c: City) =>
  s.units.filter((u) => u.homeCity === c.id && u.owner === c.owner).length;

function addPop(s: GameState, c: City, n: number) {
  c.pop += n;
  while (c.pop >= c.level + 1) {
    c.pop -= c.level + 1;
    c.level++;
    c.pendingRewards.push(c.level);
    if (c.owner >= 0) log(s, `${c.name} atteint le niveau ${c.level}.`);
  }
}

function updateConnections(s: GameState, p: number) {
  const cap = ownedCities(s, p).find((c) => c.capital);
  if (!cap) return;
  const seen = new Set<number>([idx(s, cap.x, cap.y)]);
  const queue: [number, number][] = [[cap.x, cap.y]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [nx, ny] of neighbors(s, x, y)) {
      const i = idx(s, nx, ny);
      if (seen.has(i)) continue;
      const t = s.tiles[i];
      const ok = t.road || (t.city !== undefined && cityById(s, t.city)?.owner === p) || t.imp === 'port';
      if (!ok) continue;
      seen.add(i);
      queue.push([nx, ny]);
    }
  }
  for (const c of ownedCities(s, p)) {
    if (c.capital || c.connected) continue;
    if (seen.has(idx(s, c.x, c.y))) {
      c.connected = true;
      addPop(s, c, 1);
      addPop(s, cap, 1);
      log(s, `${c.name} est connectée à la capitale.`);
    }
  }
}

// ===========================================================================
// Déplacements et combat
// ===========================================================================

/** Statistiques effectives d'une unité, bonus technologiques compris. */
export function unitStats(s: GameState, u: Unit) {
  const d = UNITS[u.type];
  const pl = s.players[u.owner];
  const has = (t: TechId) => !!pl && hasTech(pl, t);
  if (u.boat) {
    const war = has('warships');
    return {
      ...d,
      attack: war ? 3 : BOAT.attack,
      defense: war ? 2 : BOAT.defense,
      move: war ? 3 : BOAT.move,
      range: has('admiralty') ? 3 : BOAT.range,
    };
  }
  const st = { ...d };
  if (u.type === 'archer' && has('longbow')) {
    st.attack += 1;
    st.defense += 1;
  }
  if (u.type === 'rider' && has('chivalry')) {
    st.attack += 1;
    st.defense += 1;
  }
  if (has('tactics')) {
    if (u.type === 'defender') st.defense += 1;
    // Tactique : toute unité terrestre défend mieux sur son propre territoire.
    if (tileOwner(s, u.x, u.y) === u.owner) st.defense += 1;
  }
  if (u.type === 'catapult' && has('engineering')) {
    st.move += 1;
    st.dash = true;
  }
  return st;
}

export const canMove = (u: Unit) => !u.moved && (!u.attacked || UNITS[u.type].escape);
export function canAttack(s: GameState, u: Unit) {
  const st = unitStats(s, u);
  return !u.attacked && (!u.moved || st.dash) && st.attack > 0;
}

function passable(s: GameState, u: Unit, x: number, y: number): boolean {
  const t = tileAt(s, x, y);
  const pl = s.players[u.owner];
  if (t.t === 'mountain' && !hasTech(pl, 'climbing')) return false;
  if (t.t === 'water') {
    if (u.type === 'giant' || u.type === 'catapult') return pl.tribe === 'givrins';
    return hasTech(pl, 'navigation') || pl.tribe === 'givrins';
  }
  return true;
}

function enemyAdjacent(s: GameState, u: Unit, x: number, y: number): boolean {
  return neighbors(s, x, y).some(([nx, ny]) => {
    const o = unitAt(s, nx, ny);
    return o !== undefined && isEnemy(s, u.owner, o.owner) && !UNITS[o.type].stealth;
  });
}

/** Cases atteignables : clé = index de case, valeur = mouvement restant. */
export function reachable(s: GameState, u: Unit): Map<number, number> {
  const res = new Map<number, number>();
  if (!canMove(u)) return res;
  const best = new Map<number, number>([[idx(s, u.x, u.y), unitStats(s, u).move]]);
  const queue: [number, number, number][] = [[u.x, u.y, unitStats(s, u).move]];
  const frozen = s.players[u.owner].tribe === 'givrins';
  while (queue.length) {
    const [x, y, rem] = queue.shift()!;
    if (rem <= 0) continue;
    const from = tileAt(s, x, y);
    for (const [nx, ny] of neighbors(s, x, y)) {
      if (!passable(s, u, nx, ny)) continue;
      if (unitAt(s, nx, ny)) continue;
      const t = tileAt(s, nx, ny);
      const roadLike = (tt: Tile) => tt.road || tt.city !== undefined;
      let left = rem - (roadLike(from) && roadLike(t) ? 0.5 : 1);
      if (left < 0) continue;
      const toWater = t.t === 'water' && !frozen;
      const fromWater = from.t === 'water' && !frozen;
      if ((t.t === 'forest' || t.t === 'mountain') && !t.road) left = 0;
      if (toWater !== fromWater) left = 0; // embarquer / débarquer termine le mouvement
      if (enemyAdjacent(s, u, nx, ny)) left = 0;
      const i = idx(s, nx, ny);
      if ((best.get(i) ?? -1) >= left) continue;
      best.set(i, left);
      res.set(i, left);
      queue.push([nx, ny, left]);
    }
  }
  return res;
}

export function visibleTo(s: GameState, target: Unit, p: number): boolean {
  if (target.owner === p) return true;
  if (!isExplored(s, p, target.x, target.y)) return false;
  if (!UNITS[target.type].stealth) return true;
  return (
    s.units.some((o) => o.owner === p && dist(o.x, o.y, target.x, target.y) <= 1) ||
    s.cities.some((c) => c.owner === p && dist(c.x, c.y, target.x, target.y) <= 1)
  );
}

export function attackTargets(s: GameState, u: Unit): Unit[] {
  if (!canAttack(s, u)) return [];
  const range = unitStats(s, u).range;
  return s.units.filter(
    (o) =>
      isEnemy(s, u.owner, o.owner) &&
      dist(u.x, u.y, o.x, o.y) <= range &&
      visibleTo(s, o, u.owner),
  );
}

export function defenseBonus(s: GameState, u: Unit): number {
  const t = tileAt(s, u.x, u.y);
  const c = t.city !== undefined ? cityById(s, t.city) : undefined;
  if (c && c.owner === u.owner) {
    const bastion = hasTech(s.players[u.owner], 'bastion');
    if (c.walls) return bastion ? 5 : 4;
    return bastion ? 2.5 : 1.5;
  }
  if (t.t === 'mountain') return s.players[u.owner].tribe === 'montagnards' ? 2 : 1.5;
  if (t.t === 'forest') return 1.5;
  return 1;
}

export function previewCombat(s: GameState, a: Unit, d: Unit) {
  const as = unitStats(s, a);
  const ds = unitStats(s, d);
  const aF = as.attack * (a.hp / UNITS[a.type].hp);
  const dF = ds.defense * defenseBonus(s, d) * (d.hp / UNITS[d.type].hp);
  const total = aF + dF;
  if (total <= 0) return { damage: 0, retaliation: 0 };
  const damage = Math.round((aF / total) * as.attack * 4.5);
  const inRange = dist(a.x, a.y, d.x, d.y) <= ds.range;
  const retaliation =
    damage >= d.hp || !inRange ? 0 : Math.round((dF / total) * ds.defense * 4.5);
  return { damage, retaliation };
}

// ===========================================================================
// Scores et état de fin de partie
// ===========================================================================

export function score(s: GameState, p: number): number {
  const pl = s.players[p];
  let v = 0;
  for (const c of ownedCities(s, p)) v += 20 + c.level * 50 + c.parks * 250;
  const myCityIds = new Set(ownedCities(s, p).map((c) => c.id));
  for (const t of s.tiles) {
    if (t.terr !== undefined && myCityIds.has(t.terr)) {
      v += 5;
      if (t.imp && t.imp !== 'harvested') {
        const b = Object.values(BUILDS).find((bd) => bd.kind === t.imp);
        if (b) v += b.score;
      }
    }
  }
  for (const tch of pl.techs) v += TECHS[tch].tier * 60;
  for (let i = 0; i < pl.explored.length; i++) if (pl.explored.charCodeAt(i) === 49) v += 2;
  for (const u of s.units) if (u.owner === p) v += UNITS[u.type].cost * 5;
  return v;
}

function checkElimination(s: GameState) {
  s.players.forEach((pl, p) => {
    if (!pl.alive) return;
    if (ownedCities(s, p).length === 0) {
      pl.alive = false;
      s.units = s.units.filter((u) => u.owner !== p);
      log(s, `La tribu ${TRIBES[pl.tribe].name} (${pl.name}) est éliminée.`);
    }
  });
  const alive = s.players.map((pl, i) => (pl.alive ? i : -1)).filter((i) => i >= 0);
  if (alive.length === 1) {
    s.winner = alive[0];
    return;
  }
  const humans = s.players.filter((pl) => pl.human);
  if (humans.length > 0 && humans.every((pl) => !pl.alive)) {
    s.winner = alive.sort((a, b) => score(s, b) - score(s, a))[0];
  }
}

export function ranking(s: GameState): { player: number; score: number }[] {
  return s.players
    .map((_, p) => ({ player: p, score: score(s, p) }))
    .sort((a, b) => b.score - a.score);
}

// ===========================================================================
// Début de tour
// ===========================================================================

function startTurn(s: GameState, p: number) {
  const pl = s.players[p];
  pl.stars += income(s, p);
  for (const u of s.units)
    if (u.owner === p) {
      u.moved = false;
      u.attacked = false;
      u.fresh = false;
    }
  for (const k of Object.keys(pl.peace)) {
    const q = Number(k);
    if (pl.peace[q] < s.turn) delete pl.peace[q];
  }
  s.offers = s.offers.filter((o) => o.from !== p);
}

// ===========================================================================
// Application des actions
// ===========================================================================

export class GameError extends Error {}

function fail(msg: string): never {
  throw new GameError(msg);
}

/**
 * Applique une action pour le joueur courant et renvoie le nouvel état.
 * L'état fourni n'est jamais modifié.
 */
export function applyAction(state: GameState, action: Action): GameState {
  if (state.winner !== null) fail('La partie est terminée.');
  const s = clone(state);
  const p = s.currentPlayer;
  const pl = s.players[p];

  const ownUnit = (id: number) => {
    const u = unitById(s, id);
    if (!u || u.owner !== p) fail('Unité invalide.');
    return u;
  };

  switch (action.type) {
    case 'move': {
      const u = ownUnit(action.unitId);
      const reach = reachable(s, u);
      if (!reach.has(idx(s, action.x, action.y))) fail('Déplacement impossible.');
      u.x = action.x;
      u.y = action.y;
      u.moved = true;
      u.fresh = true;
      const t = tileAt(s, u.x, u.y);
      if (t.t === 'water' && pl.tribe === 'givrins') {
        t.t = 'ice';
        delete t.r;
      }
      u.boat = t.t === 'water';
      reveal(s, p, u.x, u.y, t.t === 'mountain' ? 2 : 1);
      if (t.ruin) {
        delete t.ruin;
        exploreRuin(s, p, u);
      }
      break;
    }
    case 'attack': {
      const a = ownUnit(action.unitId);
      const d = unitById(s, action.targetId);
      if (!d || !attackTargets(s, a).some((o) => o.id === d.id)) fail('Attaque impossible.');
      const { damage, retaliation } = previewCombat(s, a, d);
      d.hp -= damage;
      a.attacked = true;
      if (!UNITS[a.type].escape) a.moved = true;
      if (d.hp <= 0) {
        s.units = s.units.filter((x) => x.id !== d.id);
        log(s, `${UNITS[a.type].name} de ${pl.name} détruit ${UNITS[d.type].name} de ${s.players[d.owner].name}.`);
        if (unitStats(s, a).range === 1 && !a.boat && passable(s, a, d.x, d.y)) {
          a.x = d.x;
          a.y = d.y;
          a.fresh = true;
          a.boat = tileAt(s, a.x, a.y).t === 'water';
          reveal(s, p, a.x, a.y, 1);
        }
      } else {
        a.hp -= retaliation;
        if (a.hp <= 0) s.units = s.units.filter((x) => x.id !== a.id);
      }
      break;
    }
    case 'capture': {
      const u = ownUnit(action.unitId);
      const c = cityAt(s, u.x, u.y);
      if (!c || c.owner === p) fail('Aucune ville à capturer ici.');
      if (u.fresh || u.moved || u.attacked) fail('L’unité doit tenir la position jusqu’au tour suivant.');
      if (c.owner >= 0 && atPeace(s, p, c.owner)) fail('Un traité de paix est en vigueur.');
      const prev = c.owner;
      if (prev >= 0) {
        c.capital = false;
        c.connected = false;
        for (const x of s.units) if (x.homeCity === c.id) x.homeCity = -1;
        log(s, `${pl.name} capture ${c.name} à ${s.players[prev].name}.`);
      } else {
        const names = TRIBES[pl.tribe].cityNames;
        const used = new Set(s.cities.map((x) => x.name));
        c.name = names.find((nm) => !used.has(nm)) ?? `Cité ${c.id}`;
        log(s, `${pl.name} fonde ${c.name}.`);
      }
      c.owner = p;
      claimTerritory(s, c);
      reveal(s, p, c.x, c.y, c.radius + 1);
      u.moved = true;
      u.attacked = true;
      updateConnections(s, p);
      checkElimination(s);
      break;
    }
    case 'heal': {
      const u = ownUnit(action.unitId);
      if (u.moved || u.attacked) fail('L’unité a déjà agi.');
      const gain = (tileOwner(s, u.x, u.y) === p ? 4 : 2) + (hasTech(pl, 'tactics') ? 2 : 0);
      u.hp = Math.min(UNITS[u.type].hp, u.hp + gain);
      u.moved = true;
      u.attacked = true;
      break;
    }
    case 'disband': {
      ownUnit(action.unitId);
      s.units = s.units.filter((x) => x.id !== action.unitId);
      break;
    }
    case 'infiltrate': {
      const u = ownUnit(action.unitId);
      if (u.type !== 'capucin') fail('Seul un Capucin peut infiltrer.');
      const c = cityById(s, action.cityId);
      if (!c || c.owner < 0 || c.owner === p || dist(c.x, c.y, u.x, u.y) > 1) fail('Infiltration impossible.');
      const victim = s.players[c.owner];
      const stolen = Math.min(5, victim.stars);
      victim.stars -= stolen;
      pl.stars += stolen;
      s.units = s.units.filter((x) => x.id !== u.id);
      log(s, `Un Capucin de ${pl.name} dérobe ${stolen} étoiles à ${c.name}.`);
      break;
    }
    case 'research': {
      if (!canResearch(s, p, action.tech)) fail('Recherche impossible.');
      pl.stars -= techCost(s, p, action.tech);
      pl.techs.push(action.tech);
      break;
    }
    case 'train': {
      const c = cityById(s, action.cityId);
      const def = UNITS[action.unit];
      if (!c || c.owner !== p) fail('Ville invalide.');
      if (!def.trainable) fail('Unité non recrutable.');
      if (def.tech && !hasTech(pl, def.tech)) fail('Technologie manquante.');
      if (unitAt(s, c.x, c.y)) fail('La case de la ville est occupée.');
      if (homedUnits(s, c) >= unitCap(c)) fail('Limite d’unités atteinte pour cette ville.');
      if (pl.stars < def.cost) fail('Étoiles insuffisantes.');
      pl.stars -= def.cost;
      spawnUnit(s, action.unit, p, c.x, c.y, c.id);
      break;
    }
    case 'build': {
      const opts = buildOptions(s, p, action.x, action.y);
      if (!opts.includes(action.kind)) fail('Construction impossible.');
      const def = BUILDS[action.kind];
      if (pl.stars < def.cost) fail('Étoiles insuffisantes.');
      pl.stars -= def.cost;
      const t = tileAt(s, action.x, action.y);
      const c = cityById(s, t.terr!)!;
      switch (action.kind) {
        case 'harvestFruit':
        case 'hunt':
        case 'fish':
          delete t.r;
          break;
        case 'road':
          t.road = true;
          break;
        case 'temple':
          t.imp = 'temple';
          pl.temples++;
          break;
        default:
          delete t.r;
          t.imp = action.kind;
      }
      if (def.pop) addPop(s, c, def.pop);
      if (action.kind === 'road' || action.kind === 'port') updateConnections(s, p);
      break;
    }
    case 'fortify': {
      const c = cityById(s, action.cityId);
      if (!c || c.owner !== p) fail('Ville invalide.');
      if (!hasTech(pl, 'fortification')) fail('Technologie manquante.');
      if (c.walls) fail('Cette ville a déjà des murailles.');
      if (pl.stars < FORTIFY_COST) fail('Étoiles insuffisantes.');
      pl.stars -= FORTIFY_COST;
      c.walls = true;
      log(s, `${pl.name} fortifie ${c.name}.`);
      break;
    }
    case 'reward': {
      const c = cityById(s, action.cityId);
      if (!c || c.owner !== p || c.pendingRewards.length === 0) fail('Aucune récompense en attente.');
      const lvl = c.pendingRewards[0];
      if (!rewardChoices(lvl).includes(action.choice)) fail('Choix invalide.');
      c.pendingRewards.shift();
      applyReward(s, c, action.choice);
      break;
    }
    case 'proposePeace': {
      const q = action.to;
      if (q === p || !s.players[q]?.alive) fail('Joueur invalide.');
      if (atPeace(s, p, q)) fail('Déjà en paix.');
      if (!s.players[q].human) {
        const accepts = score(s, q) <= score(s, p) * 1.15 && nextRandom(s) < 0.7;
        if (accepts) makePeace(s, p, q);
        else log(s, `${s.players[q].name} refuse la paix.`);
      } else if (!s.offers.some((o) => o.from === p && o.to === q)) {
        s.offers.push({ from: p, to: q });
        log(s, `${pl.name} propose la paix à ${s.players[q].name}.`);
      }
      break;
    }
    case 'acceptPeace': {
      const o = s.offers.find((x) => x.from === action.from && x.to === p);
      if (!o) fail('Aucune offre.');
      s.offers = s.offers.filter((x) => x !== o);
      makePeace(s, p, action.from);
      break;
    }
    case 'endTurn': {
      // Les récompenses non choisies sont attribuées automatiquement.
      for (const c of ownedCities(s, p))
        while (c.pendingRewards.length) applyReward(s, c, rewardChoices(c.pendingRewards.shift()!)[0]);
      advanceTurn(s);
      break;
    }
  }
  return s;
}

function makePeace(s: GameState, a: number, b: number) {
  const until = s.turn + 6;
  s.players[a].peace[b] = until;
  s.players[b].peace[a] = until;
  log(s, `Paix conclue entre ${s.players[a].name} et ${s.players[b].name} jusqu’au tour ${until}.`);
}

function applyReward(s: GameState, c: City, choice: LevelReward) {
  const pl = s.players[c.owner];
  switch (choice) {
    case 'workshop':
      if (c.workshop) c.parks++;
      c.workshop = true;
      break;
    case 'explorer':
      reveal(s, c.owner, c.x, c.y, 4);
      break;
    case 'walls':
      // Murailles déjà construites (Fortification) : compensation en étoiles.
      if (c.walls) pl.stars += FORTIFY_COST;
      c.walls = true;
      break;
    case 'resources':
      pl.stars += 5;
      break;
    case 'borders':
      c.radius++;
      claimTerritory(s, c);
      reveal(s, c.owner, c.x, c.y, c.radius + 1);
      break;
    case 'population':
      addPop(s, c, 3);
      break;
    case 'park':
      c.parks++;
      break;
    case 'giant': {
      const spots: [number, number][] = [[c.x, c.y], ...neighbors(s, c.x, c.y)];
      const spot = spots.find(([x, y]) => !unitAt(s, x, y) && tileAt(s, x, y).t !== 'water');
      if (spot) spawnUnit(s, 'giant', c.owner, spot[0], spot[1], c.id);
      else pl.stars += 5;
      break;
    }
  }
}

function exploreRuin(s: GameState, p: number, u: Unit) {
  const pl = s.players[p];
  const roll = randInt(s, 4);
  const available = (Object.keys(TECHS) as TechId[]).filter(
    (t) => !hasTech(pl, t) && (!TECHS[t].requires || hasTech(pl, TECHS[t].requires!)),
  );
  if (roll === 0 && available.length) {
    const t = pick(s, available);
    pl.techs.push(t);
    log(s, `${pl.name} découvre ${TECHS[t].name} dans des ruines.`);
  } else if (roll === 1) {
    reveal(s, p, u.x, u.y, 4);
    log(s, `${pl.name} trouve une carte ancienne dans des ruines.`);
  } else {
    pl.stars += 10;
    log(s, `${pl.name} trouve 10 étoiles dans des ruines.`);
  }
}

function advanceTurn(s: GameState) {
  const n = s.players.length;
  let next = s.currentPlayer;
  for (let i = 0; i < n; i++) {
    next = (next + 1) % n;
    if (next === 0) s.turn++;
    if (s.players[next].alive) break;
  }
  const timed = s.settings.mode !== 'domination';
  if (timed && s.turn > s.settings.maxTurns) {
    s.turn = s.settings.maxTurns;
    s.winner = ranking(s).find((r) => s.players[r.player].alive)!.player;
    log(s, 'Fin du temps imparti.');
    return;
  }
  s.currentPlayer = next;
  startTurn(s, next);
}

// ===========================================================================
// Requêtes pour l'interface
// ===========================================================================

export function buildOptions(s: GameState, p: number, x: number, y: number): BuildKind[] {
  const t = tileAt(s, x, y);
  const pl = s.players[p];
  if (tileOwner(s, x, y) !== p || t.city !== undefined) return [];
  const out: BuildKind[] = [];
  for (const def of Object.values(BUILDS)) {
    if (!hasTech(pl, def.tech)) continue;
    if (!def.terrain.includes(t.t)) continue;
    if (def.kind === 'road') {
      if (!t.road) out.push('road');
      continue;
    }
    if (t.imp) continue;
    if (def.resource && t.r !== def.resource) continue;
    if (def.kind === 'lumber' && t.r) continue;
    if ((def.kind === 'temple' || def.kind === 'market' || def.kind === 'port') && t.r) continue;
    if (def.kind === 'port' && !neighbors(s, x, y).some(([nx, ny]) => tileAt(s, nx, ny).t !== 'water')) continue;
    out.push(def.kind);
  }
  return out;
}

export function trainableUnits(s: GameState, p: number): UnitType[] {
  const pl = s.players[p];
  return (Object.keys(UNITS) as UnitType[]).filter((t) => {
    const d = UNITS[t];
    return d.trainable && (!d.tech || hasTech(pl, d.tech));
  });
}

export function canFortify(s: GameState, p: number, c: City): boolean {
  return c.owner === p && !c.walls && hasTech(s.players[p], 'fortification');
}

export function canCapture(s: GameState, u: Unit): boolean {
  const c = cityAt(s, u.x, u.y);
  if (!c || c.owner === u.owner) return false;
  if (c.owner >= 0 && atPeace(s, u.owner, c.owner)) return false;
  return !u.fresh && !u.moved && !u.attacked;
}

export function infiltrateTargets(s: GameState, u: Unit): City[] {
  if (u.type !== 'capucin') return [];
  return s.cities.filter((c) => c.owner >= 0 && c.owner !== u.owner && dist(c.x, c.y, u.x, u.y) <= 1);
}
