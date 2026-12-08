// Types du moteur de jeu. Le moteur est pur TypeScript (sans dépendance React/Expo)
// afin d'être partagé entre le client, les tests et un futur validateur serveur.

export type Terrain = 'field' | 'forest' | 'mountain' | 'water' | 'ice';
export type Resource = 'fruit' | 'crop' | 'animal' | 'fish' | 'metal';
export type Improvement =
  | 'farm'
  | 'lumber'
  | 'mine'
  | 'port'
  | 'temple'
  | 'market'
  | 'harvested';

export type TribeId =
  | 'montagnards'
  | 'sylvains'
  | 'nomades'
  | 'insulaires'
  | 'batisseurs'
  | 'chasseurs'
  | 'givrins';

export type TechId =
  | 'climbing'
  | 'fishing'
  | 'hunting'
  | 'organization'
  | 'riding'
  | 'archery'
  | 'mining'
  | 'navigation'
  | 'forestry'
  | 'farming'
  | 'strategy'
  | 'roads'
  | 'spirituality'
  | 'smithery'
  | 'mathematics'
  | 'philosophy'
  | 'trade'
  | 'diplomacy'
  | 'fortification'
  | 'longbow'
  | 'warships'
  | 'monarchy'
  | 'admiralty'
  | 'engineering'
  | 'tactics'
  | 'chivalry'
  | 'bastion';

export type UnitType =
  | 'warrior'
  | 'archer'
  | 'defender'
  | 'rider'
  | 'swordsman'
  | 'catapult'
  | 'giant'
  | 'capucin';

export type GameMode = 'perfection' | 'domination' | 'glory';
export type Difficulty = 'easy' | 'normal' | 'hard';

export type LevelReward =
  | 'workshop'
  | 'explorer'
  | 'walls'
  | 'resources'
  | 'borders'
  | 'population'
  | 'giant'
  | 'park';

export interface Tile {
  t: Terrain;
  r?: Resource;
  imp?: Improvement;
  /** Id de la ville présente sur la case (village neutre ou ville). */
  city?: number;
  /** Id de la ville propriétaire du territoire. */
  terr?: number;
  ruin?: boolean;
  road?: boolean;
}

export interface City {
  id: number;
  x: number;
  y: number;
  /** Index du joueur propriétaire, -1 pour un village neutre. */
  owner: number;
  name: string;
  level: number;
  pop: number;
  capital: boolean;
  walls: boolean;
  workshop: boolean;
  parks: number;
  radius: number;
  connected: boolean;
  pendingRewards: number[];
}

export interface Unit {
  id: number;
  type: UnitType;
  owner: number;
  x: number;
  y: number;
  hp: number;
  moved: boolean;
  attacked: boolean;
  /** Vrai si l'unité est arrivée sur sa case pendant ce tour (capture impossible). */
  fresh: boolean;
  homeCity: number;
  boat: boolean;
}

export interface Player {
  name: string;
  tribe: TribeId;
  human: boolean;
  userId?: string;
  stars: number;
  techs: TechId[];
  /** Cases explorées, chaîne de '0'/'1' de longueur size*size. */
  explored: string;
  alive: boolean;
  /** Paix : index du joueur -> tour d'expiration. */
  peace: Record<number, number>;
  temples: number;
}

export interface PeaceOffer {
  from: number;
  to: number;
}

export interface GameSettings {
  mode: GameMode;
  size: number;
  maxTurns: number;
  difficulty: Difficulty;
}

export interface GameState {
  version: 1;
  seed: number;
  rng: number;
  size: number;
  settings: GameSettings;
  tiles: Tile[];
  cities: City[];
  units: Unit[];
  players: Player[];
  turn: number;
  currentPlayer: number;
  winner: number | null;
  nextId: number;
  log: string[];
  offers: PeaceOffer[];
}

export type Action =
  | { type: 'move'; unitId: number; x: number; y: number }
  | { type: 'attack'; unitId: number; targetId: number }
  | { type: 'capture'; unitId: number }
  | { type: 'heal'; unitId: number }
  | { type: 'disband'; unitId: number }
  | { type: 'infiltrate'; unitId: number; cityId: number }
  | { type: 'research'; tech: TechId }
  | { type: 'train'; cityId: number; unit: UnitType }
  | { type: 'build'; x: number; y: number; kind: BuildKind }
  | { type: 'fortify'; cityId: number }
  | { type: 'reward'; cityId: number; choice: LevelReward }
  | { type: 'proposePeace'; to: number }
  | { type: 'acceptPeace'; from: number }
  | { type: 'endTurn' };

export type BuildKind =
  | 'harvestFruit'
  | 'hunt'
  | 'fish'
  | 'farm'
  | 'lumber'
  | 'mine'
  | 'port'
  | 'temple'
  | 'market'
  | 'road';

export interface PlayerSetup {
  name: string;
  tribe: TribeId;
  human: boolean;
  userId?: string;
}
